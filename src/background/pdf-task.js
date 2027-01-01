// L3 PDF 解析（PRD §2.2 / §2.11）：把当前文章的 PDF 地址交给用户自选的后端（PaddleOCR 默认，MinerU 可选），
// 轮询到完成后下载结果。一次只跑一个任务；进度写在 chrome.storage.local 的 pdfTask 里，弹窗关掉也会继续。
// 不申请 alarms：轮询期间用内核的 withKeepAlive 保活 service worker（每 20 秒一次扩展 API 调用）。
// 规则（Simon 2026-10-30 18:06 起）：
// - 不再弹确认、也不在使用时申请权限：后端域名和 DNR 都在安装时授予，点了「解析 PDF」就直接发送（开放获取判断只用于显示）；
// - 只能由扩展自己的页面（弹窗）发起；用户没填所选后端的 Token 时不发任何请求（AUTH_INVALID / key_not_on_device）；
// - 失败不自动换后端；Token 只从 chrome.storage.local 读，只发给该后端。
// - 后端能收文件（provider.acceptsFile，目前只有 PaddleOCR）时，先由后台用用户自己的登录状态下载 PDF 再上传：
//   订阅文章的 PDF 解析服务自己下载不到。下载失败（登录页、超时……）就退回只发链接，和以前一样。
import { retractionLine } from '../core/retraction';
import { ParseError, isParseError, ERROR_REASONS } from '@pdf-core/errors.js';
import { buildMineruLayout } from '@pdf-core/output/mineru-layout.js';
import { assertSavableMarkdown } from '@pdf-core/output/pre-save.js';
import { withKeepAlive } from '@pdf-core/keepalive.js';
import { renderFrontMatter, formatExported } from '../core/render/frontmatter';
import { buildFilename } from '../core/filename';
import { loadPdfSettings, PDF_TASK_KEY } from '../pdf/settings';

export const PDF_SOURCE_ROUTE = { paddleocr: 'pdf-paddleocr', mineru: 'pdf-mineru' };
const sleepReal = (ms) => new Promise((r) => setTimeout(r, ms));

function httpsUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && !x.username && !x.password ? x.href : '';
  } catch (_) {
    return '';
  }
}

/**
 * @param {object} deps
 * @param {{get:(id:string)=>object|null}} deps.registry
 * @param {object} deps.storage chrome.storage.local
 * @param {(url:string, filename:string)=>Promise<{filename:string}>} deps.deliverZip MinerU 原始 ZIP；返回实际保存的位置
 * @param {(result:object, baseName:string)=>Promise<{id:number, filename:string}>} deps.saveDeliverable PaddleOCR 整理后的 ZIP
 * @param {(providerId:string)=>Promise<void>} [deps.ensureRule] PaddleOCR 提交前确认 DNR 规则（去 Origin 头）
 * @param {(state:'run'|'ok'|'err')=>void} [deps.badge]
 * @param {(url:string)=>Promise<{ok:boolean, blob?:Blob, reason?:string}>} [deps.downloadPdf] 用用户的网络和 Cookie 下载 PDF
 */
export function createPdfRunner(deps) {
  const { registry, storage, deliverZip, saveDeliverable, ensureRule = async () => {}, downloadPdf = null, badge = () => {}, now = () => Date.now(), sleep = sleepReal, keepAlive = withKeepAlive, log = () => {}, getFilenameTemplate = async () => undefined } = deps;
  let running = null;

  async function write(patch) {
    const got = await storage.get(PDF_TASK_KEY);
    const cur = (got && got[PDF_TASK_KEY]) || {};
    const next = { ...cur, ...patch, updatedAt: now() };
    await storage.set({ [PDF_TASK_KEY]: next });
    return next;
  }

  function failure(err, provider) {
    const e = isParseError(err) ? err : (provider && provider.mapError ? provider.mapError(err) : new ParseError('PROVIDER_FAILED', { raw: String(err) }));
    return { state: 'failed', errorCode: e.code, errorReason: e.reason || null, errorHost: e.host || null, progress: null };
  }

  async function deliver(task, provider, fetched, settings) {
    const base = buildFilename(task.meta || {}, settings.filenameTemplate || '{title} ({year})').replace(/\.md$/, '');
    if (fetched.zipUrl) {
      // MinerU：下载时交付服务端原始 ZIP（full.md + images/），和 arxiv-md 一致
      const url = httpsUrl(fetched.zipUrl);
      if (!url) throw new ParseError('PROVIDER_FAILED', { provider: provider.id, reason: 'bad result url' });
      const filename = `${base} (PDF).zip`;
      return (await deliverZip(url, filename)).filename;
    }
    // PaddleOCR：没有正文就失败，不写空文件（pdf-parse-core AR-02）
    assertSavableMarkdown(fetched.markdown, { provider: provider.id });
    const layout = await buildMineruLayout(fetched, { meta: null });
    const fm = renderFrontMatter({ ...(task.meta || {}), url: task.pageUrl }, { sourceRoute: PDF_SOURCE_ROUTE[provider.id], exported: formatExported(new Date(now())) });
    const saved = await saveDeliverable({ ...layout, markdown: `${fm}\n\n${task.meta?.retracted ? `${retractionLine(task.meta.retracted)}\n\n` : ''}${layout.markdown}` }, `${base} (PDF)`);
    return saved.filename;
  }

  async function run(task, provider, token, settings) {
    const creds = { token };
    let file = null;
    if (provider.acceptsFile && downloadPdf) {
      await write({ state: 'downloading', progress: 2 });
      const d = await downloadPdf(task.pdfUrl);
      if (d && d.ok && d.blob) file = d.blob;
      else log(`PDF download in browser failed (${(d && d.reason) || 'unknown'}), sending the link instead`);
    }
    const submitAt = now();
    await write({ state: 'submitting', progress: 5, startedAt: submitAt, uploaded: !!file });
    const r = await provider.submit(file ? { url: task.pdfUrl, file } : { url: task.pdfUrl }, creds, {});
    await write({ state: 'running', progress: 10, jobId: r.jobId || null });
    let fetched = r.result || null;
    if (!fetched) {
      const deadline = submitAt + (provider.timeoutMs || 10 * 60 * 1000);
      for (;;) {
        const s = await provider.poll(r.jobId, creds, {});
        if (s.state === 'done') { fetched = await provider.fetchResult(s.result, creds, {}); break; }
        if (s.state === 'failed') throw new ParseError('PROVIDER_FAILED', { provider: provider.id, reason: s.error });
        if (s.progress && s.progress.total) await write({ progress: Math.round(10 + (s.progress.done / s.progress.total) * 80) });
        if (now() >= deadline) throw new ParseError('TIMEOUT', { provider: provider.id });
        await sleep(provider.pollIntervalMs || 3000);
      }
    }
    await write({ progress: 95 });
    return deliver(task, provider, fetched, settings);
  }

  /**
   * @param {{pdfUrl:string, pageUrl:string, meta:object, license?:string}} req
   * @returns {Promise<{ok:boolean, code?:string, state?:string}>}
   */
  async function start(req) {
    if (running) return { ok: false, code: 'BUSY' };
    const pdfUrl = httpsUrl(req && req.pdfUrl);
    const pageUrl = httpsUrl(req && req.pageUrl);
    if (!pdfUrl || !pageUrl) return { ok: false, code: 'FILE_UNSUPPORTED' };
    const settings = await loadPdfSettings(storage);
    const provider = registry.get(settings.provider);
    if (!provider) return { ok: false, code: 'PROVIDER_FAILED' };
    const meta = req.meta && typeof req.meta === 'object' ? req.meta : {};
    const task = { id: `pdf-${now()}`, provider: provider.id, pdfUrl, pageUrl, meta: { title: String(meta.title || ''), year: meta.year || null, doi: String(meta.doi || ''), pmid: String(meta.pmid || ''), pmcid: String(meta.pmcid || ''), journal: String(meta.journal || ''), authors: Array.isArray(meta.authors) ? meta.authors.slice(0, 50).map((a) => ({ name: String((a && a.name) || a || '') })) : [], license: String(req.license || ''), ...(meta.retracted ? { retracted: { notice: String(meta.retracted.notice || ''), reason: String(meta.retracted.reason || '') } } : {}) } };
    await storage.set({ [PDF_TASK_KEY]: { id: task.id, provider: provider.id, title: task.meta.title, pageUrl, state: 'checking', progress: 0, errorCode: null, errorReason: null, filename: null, updatedAt: now() } });
    running = task;
    badge('run');
    try {
      const token = settings.tokens[provider.id];
      if (!token) throw new ParseError('AUTH_INVALID', { provider: provider.id, reason: ERROR_REASONS.KEY_NOT_ON_DEVICE });
      await ensureRule(provider.id);
      const filenameTemplate = await getFilenameTemplate();
      const filename = await keepAlive(() => run(task, provider, token, { filenameTemplate }));
      await write({ state: 'done', progress: 100, filename });
      badge('ok');
      return { ok: true, state: 'done' };
    } catch (e) {
      const f = failure(e, provider);
      log(`PDF task failed: ${f.errorCode}${f.errorReason ? ` (${f.errorReason})` : ''}`);
      await write(f);
      badge('err');
      return { ok: false, code: f.errorCode };
    } finally {
      running = null;
    }
  }

  /** service worker 重启后发现还停在进行中的任务：上一次被打断了，标成失败（不自动重新提交，避免重复扣额度） */
  async function recover() {
    if (running) return;
    const got = await storage.get(PDF_TASK_KEY);
    const t = got && got[PDF_TASK_KEY];
    if (t && ['checking', 'downloading', 'submitting', 'running'].includes(t.state)) {
      await write({ state: 'failed', errorCode: 'PROVIDER_FAILED', errorReason: ERROR_REASONS.INTERRUPTED_SUBMIT, progress: null });
    }
  }

  async function test(providerId, token) {
    const provider = registry.get(providerId);
    if (!provider || !provider.testConnection) return { ok: false, code: 'PROVIDER_FAILED' };
    try {
      if (provider.id === 'paddleocr') await ensureRule(provider.id);
    } catch (e) {
      return { ok: false, ...failure(e, provider) };
    }
    const r = await provider.testConnection({ token: String(token || '').trim() }, {});
    return r.ok ? { ok: true } : { ok: false, ...failure(r.error, provider) };
  }

  return { start, recover, test, isRunning: () => !!running };
}
