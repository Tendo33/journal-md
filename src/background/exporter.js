/**
 * 导出一篇文章：让页面里的脚本取全文和图片，再送到用户选的地方。
 *
 * 整个过程在后台跑，弹窗关掉不影响；进度和结果按页面地址登记（utils/export-jobs.js），重新打开弹窗能接着看。
 * 弹窗、悬浮按钮、快捷键和右键菜单都走这里。
 */
import { savedName } from '../utils/blob-download';
import { createZip } from '@pdf-core/output/zip.js';
import { MSG, ACTIONS } from '../utils/messages';
import { askToRead, isCanceled } from '../utils/cancel';
import { folderStatus, safeSegment, saveToFolder } from '../utils/folder-store';
import { isSavePending, wantsImages } from '../utils/save-panel';
import { estimateMarkdownStats } from '../core/export-options';
import { jobResult } from '../utils/job-result';
import { lacksFullText } from '../utils/result-text';
import { titleFromFilename } from '../utils/recent-exports';
import { base64FromBytes, bytesFromBase64 } from '../utils/base64';

const IMAGE_DIR = 'images';

/** 带着界面要用的信息失败：code 是 result-text.js 或 save-panel.js 里的错误码 */
export class ExportError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.code = code || 'unknown';
    this.details = details;
  }
}

/** 选了笔记文件夹就用它；写不进去时报错，不会悄悄改成下载 */
export async function defaultTarget() {
  const { state } = await folderStatus().catch(() => ({ state: 'none' }));
  return state === 'none' ? 'download' : 'folder';
}

/**
 * @param {object} deps
 * @param {{run:Function}} deps.jobs createJobRunner()
 * @param {(tabId:number, message:object)=>Promise<object>} deps.sendToTab
 * @param {()=>Promise<object>} deps.loadSettings
 * @param {(note:object)=>Promise<object>} deps.saveToVault
 * @param {(file:{markdown:string, filename:string})=>Promise<object>} deps.downloadMarkdown 第二个参数 onWaiting：开始等用户选保存位置时调用
 * @param {(file:{base64:string, filename:string})=>Promise<object>} deps.downloadZip
 * @param {(entry:object)=>Promise<unknown>} [deps.recordRecent]
 */
export function createExporter({ jobs, sendToTab, loadSettings, saveToVault, downloadMarkdown, downloadZip, recordRecent = async () => {} }) {
  const progressByTab = new Map();

  /**
   * @param {{markdown:string, filename:string, images?:{filename:string, base64:string}[]}} note
   * @returns {Promise<{target:string, filename:string, downloadId:number|null}>} filename：给用户看的位置
   */
  async function deliver({ markdown, filename, images = [] }, target, onWaiting) {
    const to = target || await defaultTarget();
    if (to === 'folder') {
      const { folder, paths } = await saveToFolder([{
        filename, content: markdown, imageDir: IMAGE_DIR,
        images: images.map((image) => ({ filename: image.filename, data: bytesFromBase64(image.base64) })),
      }]);
      return { target: to, filename: `${folder}/${paths[0]}`, downloadId: null };
    }
    if (to === 'mcp') {
      const saved = await saveToVault({ filename, content: markdown, images, imageDir: IMAGE_DIR, overwrite: false })
        .catch(() => { throw new ExportError('mcp_failed'); });
      return { target: to, filename: [saved.vaultDirName, saved.relativePath].filter(Boolean).join('/'), downloadId: null };
    }
    const stem = safeSegment(filename.replace(/\.md$/i, ''), 'article');
    const name = images.length ? `${stem}.zip` : filename;
    const dl = images.length
      ? await downloadZip({
        filename: name,
        base64: base64FromBytes(createZip([
          { name: `${stem}.md`, data: markdown },
          ...images.map((image) => ({ name: `${IMAGE_DIR}/${image.filename}`, data: bytesFromBase64(image.base64) })),
        ])),
      }, onWaiting)
      : await downloadMarkdown({ markdown, filename: name }, onWaiting);
    if (!dl || !dl.ok) throw new ExportError((dl && dl.code) || 'download_failed');
    return { target: 'download', filename: await savedName(dl.id, name), downloadId: dl.id ?? null };
  }

  async function run({ tabId, target, allowAbstract }, progress, { signal, commit }) {
    const to = target || await defaultTarget();
    if (to === 'folder' && (await folderStatus()).state !== 'ready') await saveToFolder([]); // 先报权限问题，不白取全文
    const { saveImages } = await loadSettings();
    let got;
    progressByTab.set(tabId, progress);
    try {
      got = await askToRead((message) => sendToTab(tabId, message), { type: MSG.EXPORT, action: ACTIONS.NONE, allowAbstract, downloadImages: wantsImages(saveImages, { kind: to }) }, signal);
    } catch (e) {
      if (isCanceled(e)) throw e;
      throw new ExportError('content_unreachable');
    } finally {
      if (progressByTab.get(tabId) === progress) progressByTab.delete(tabId);
    }
    const { markdown, images = [], ok, error, ...rest } = got || {};
    if (!ok) throw new ExportError(error, rest);
    commit(); // 取消过就到此为止；从这里起开始写，不能再取消
    const saved = await deliver({ markdown, filename: rest.filename, images }, to, () => {
      progress({ stage: 'saving' });
      // 弹窗看登记的进度，页面上的提示只能靠消息知道在等用户选位置
      Promise.resolve(sendToTab(tabId, { type: MSG.EXPORT_SAVING })).catch(() => {});
    });
    return {
      ...saved, saved: true,
      route: rest.route, notices: rest.notices, abstractOnly: rest.abstractOnly, complete: rest.complete, meta: { pmcid: rest.meta && rest.meta.pmcid },
      images: images.length, failedImages: rest.failedImages || 0, tokens: estimateMarkdownStats(markdown).estimatedTokens,
    };
  }

  /**
   * @param {{tabId:number, url:string, title?:string, target?:'folder'|'mcp'|'download', allowAbstract?:boolean}} request
   * @returns {Promise<{ok:boolean, error?:string}>} 和 content script 的导出结果同一形状，但不带正文和图片
   */
  async function exportPage(request) {
    const { url, title = '' } = request;
    const job = await jobs.run(url, { action: 'export', title }, (update, control) => run(request, (progress) => update({ progress }), control), request.tabId);
    const result = jobResult(job);
    // 没有全文是文章本身的情况，弹窗会给下一步；保存窗口还开着是没存完；用户自己取消的。都不算导出失败
    if (result.ok || (result.error !== 'canceled' && !lacksFullText(result) && !isSavePending(result.error))) recordRecent({ title: title || titleFromFilename(result.filename), ok: result.ok, downloadId: result.downloadId }).catch(() => {});
    return result;
  }

  /** 页面里的脚本报告取到第几张表、第几张图、PDF 的第几页 */
  function onPageProgress(tabId, { stage, done, total }) {
    const report = progressByTab.get(tabId);
    if (report) report({ stage: ['tables', 'pages'].includes(stage) ? stage : 'images', done, total });
  }

  return { exportPage, cancel: jobs.cancel, deliver, onPageProgress };
}
