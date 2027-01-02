// 后台：Chrome/Edge 是 service worker，Firefox 是 event page（同一份产物，见 scripts/manifest-target.js）。
// 职责：代 content script 请求 Europe PMC（跨域 + 超时）、下载 .md / ZIP、右键菜单和快捷键、安装后打开引导页、
// PDF 解析任务（L3，默认关闭）。
import { createJatsService, createDoiLookupService } from '../core/europepmc/client';
import { createOpenVersionService } from '../core/oa/open-version';
import { fetchElsevierXml, loadPublisherKeys, testElsevierKey } from '../core/elsevier/client';
import { loadSettings, SETTINGS_KEY } from '../config/settings';
import { resolveLanguage } from '../config/i18n';
import { errorText } from '../utils/result-text';
import { MSG } from '../utils/messages';
import { downloadMarkdown, downloadZip } from './download';
import { createBlobDownloader, downloadFilename } from '../utils/blob-download';
import { fetchAsset } from './fetch-asset';
import { fetchPlosXml } from './plos-xml';
import { paintBadge } from '../utils/toolbar';
import { MENU, createMenuBuilder, menuAction } from './context-menu';
import { createActionRunner } from './run-action';
import { isTrustedSender, isExtensionPageSender, isPageReader } from './message-guards';
import { createPdfRunner } from './pdf-task';
import { createPdfRegistry } from '../pdf/providers';
import { downloadPagePdf, passPdf } from '../pdf/page-pdf';
import { saveDeliverable } from '@pdf-core/output/save.js';
import { requirePaddleOriginRule, installPaddleOriginRuleListeners } from './paddle-origin-rule';
import { scheduleReloadWhenIdle } from './dnr-reinit';
import { createMcpBridge } from './mcp-bridge';
import { OPEN_AI_SITE, openAiSiteFor } from '../utils/ai-sites';
import { createOpenTabs } from './open-tab';
import { createExporter } from './exporter';
import { CANCEL_EXPORT } from '../utils/cancel';
import { createJobRunner } from '../utils/export-jobs';
import { recordRecent, titleFromFilename } from '../utils/recent-exports';
import { shareWithPages } from '../utils/unasked';
import { pdfName } from '../utils/open-pdf';
import { readMineruZip, savePdfToFolder } from '../utils/parsed-pdf';

const log = (...args) => console.warn('[journal-md]', ...args);
const blobDownloader = createBlobDownloader({ logger: { warn: log } });
const { downloadBlob } = blobDownloader;
// 取消保存不能算 PDF 解析失败：重试会再花一次解析额度
const downloadParsed = blobDownloader.canUseOffscreen()
  ? (blob, filename, fallback) => downloadBlob(blob, filename, fallback, { waitForSave: false })
  : null;

const jats = createJatsService({ fetchImpl: (...args) => fetch(...args) });
const doiLookup = createDoiLookupService({ fetchImpl: (...args) => fetch(...args) });
// 页面上只有摘要时找合法的免费全文（Unpaywall、bioRxiv / medRxiv）；PMC 版本复用上面的 JATS 服务和缓存
const openVersions = createOpenVersionService({ fetchImpl: (...args) => fetch(...args), fetchJats: (pmcid) => jats.get(pmcid) });
const openTabs = createOpenTabs({ tabs: chrome.tabs });
const getLanguage = async () => resolveLanguage((await loadSettings()).language);
const menus = createMenuBuilder({ menus: chrome.contextMenus, runtime: chrome.runtime, commands: chrome.commands, getLanguage, log });
const runner = createActionRunner({
  tabs: chrome.tabs, scripting: chrome.scripting, action: chrome.action, log,
  describeError: async (error) => errorText(await getLanguage(), error),
  exportPdf: ({ id, url, title }) => exporter.exportPage({ tabId: id, url, title: pdfName({ url, title }) }),
});
const mcpBridge = createMcpBridge({
  logger: { info: log, warn: log },
  tabs: chrome.tabs,
  scripting: chrome.scripting,
  storage: chrome.storage,
  runtime: chrome.runtime,
  lookupDoiFn: (doi) => doiLookup.get(doi),
});

/** 弹窗里的「最近导出」 */
const remember = (entry) => recordRecent(chrome.storage, entry);
const rememberSaved = (saved) => {
  remember({ title: titleFromFilename(saved.filename), ok: true, downloadId: saved.downloadId ?? saved.id }).catch(log);
  return saved;
};

const exporter = createExporter({
  jobs: createJobRunner(),
  sendToTab: runner.send,
  loadSettings,
  saveToVault: (note) => mcpBridge.saveToVault(note),
  downloadMarkdown: (file, onWaiting) => downloadMarkdown(file, { downloadBlob, onWaiting }),
  downloadZip: (file, onWaiting) => downloadZip(file, { downloadBlob, onWaiting }),
  recordRecent: remember,
});

function downloadPromise(opts) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download({ saveAs: false, conflictAction: 'uniquify', ...opts, filename: downloadFilename(opts.filename) }, (id) => {
      const err = chrome.runtime.lastError;
      if (err || id === undefined) reject(new Error((err && err.message) || 'download_failed'));
      else resolve(id);
    });
  });
}

const PDF_BADGE = { run: 'running', ok: 'success', err: 'error' };
function pdfBadge(state) {
  paintBadge(chrome.action, null, PDF_BADGE[state]);
  if (state !== 'run') setTimeout(() => paintBadge(chrome.action, null), 6000);
}

const pdf = createPdfRunner({
  registry: createPdfRegistry(),
  storage: chrome.storage.local,
  // MinerU 交付的是远端 ZIP：存文件夹时取出正文和正文用到的图片，否则原样下载
  deliverZip: async (url, filename) => rememberSaved(await savePdfToFolder(filename.replace(/\.zip$/i, ''), async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`ZIP download returned ${response.status}`);
    return readMineruZip(new Uint8Array(await response.arrayBuffer()));
  }, { warn: log }) || { id: await downloadPromise({ url, filename }), filename }),
  saveDeliverable: async (result, base) => rememberSaved(await savePdfToFolder(base, async () => ({
    markdown: result.markdown,
    images: [...new Map((result.images || []).filter((i) => i.data).map((i) => [i.to, { name: i.to, data: i.data }])).values()],
  }), { warn: log }) || saveDeliverable(result, base, { download: (opts) => downloadPromise(opts), downloadBlob: downloadParsed })),
  // PaddleOCR 网关拒绝带扩展 Origin 的请求：提交前确认 DNR 规则已装上（arxiv-md R5-01）。
  // Chromium 同一会话刚授予 DNR 权限时规则可能装不上（arxiv-md QA L-01）：等扩展页面都关掉、没有任务时重载扩展，下次就能用
  ensureRule: async (providerId) => {
    if (providerId !== 'paddleocr') return;
    try {
      await requirePaddleOriginRule(chrome);
    } catch (e) {
      if (e && e.reason === 'dnr_not_ready' && chrome.runtime.getContexts) scheduleReloadWhenIdle({ isIdle: () => !pdf.isRunning() });
      throw e;
    }
  },
  // 订阅文章：用用户自己的网络和登录状态先下载 PDF 再上传
  downloadPdf: (url) => downloadPagePdf(url),
  badge: pdfBadge,
  log,
  getFilenameTemplate: async () => (await loadSettings()).filenameTemplate,
});

export function handleMessage(message, sender) {
  // 只接受本扩展自己的页面和支持站点上的 content script（审查 N-4）
  if (!message || !(isTrustedSender(sender, chrome.runtime.id) || isPageReader(sender, chrome.runtime.id, message))) return null;
  if (message.action === 'mcpGetStatus' || message.type === MSG.MCP_GET_STATUS) {
    return isExtensionPageSender(sender, chrome.runtime.id)
      ? Promise.resolve({ ok: true, status: mcpBridge.getStatus() })
      : null;
  }
  if (message.action === 'mcpReconnect' || message.type === MSG.MCP_RECONNECT) {
    if (!isExtensionPageSender(sender, chrome.runtime.id)) return null;
    mcpBridge.connect();
    return Promise.resolve({ ok: true, status: mcpBridge.getStatus() });
  }
  if (message.action === 'mcpDecidePairing') {
    if (!isExtensionPageSender(sender, chrome.runtime.id)) return null;
    mcpBridge.decidePairing(message.ids, message.approve === true);
    return Promise.resolve({ ok: true });
  }
  switch (message.type) {
  case MSG.FETCH_JATS:
    return jats.get(message.pmcid);
  case MSG.FETCH_PLOS_XML:
    return fetchPlosXml(message.url);
  case MSG.LOOKUP_DOI:
    return doiLookup.get(message.doi);
  case MSG.FIND_OPEN_VERSION:
    return openVersions.get(message.doi);
  case MSG.FIND_OPEN_TAB:
    return isExtensionPageSender(sender, chrome.runtime.id) ? openTabs.find(message.doi, message.tabId) : null;
  case MSG.READ_OPEN_TAB:
    return sender.tab ? openTabs.read(message, sender.tab.id) : null;
  case MSG.FETCH_ELSEVIER:
    return loadPublisherKeys().then((keys) => fetchElsevierXml({ doi: message.doi, pii: message.pii }, keys.elsevier, { fetchImpl: (...args) => fetch(...args) }));
  case MSG.ELSEVIER_TEST:
    return isExtensionPageSender(sender, chrome.runtime.id) ? testElsevierKey(message.key, { fetchImpl: (...args) => fetch(...args) }) : null;
  case MSG.EXPORT_PAGE: {
    // 页面里发来的只能导出它自己；弹窗带 tabId，还能指定去处
    const page = isExtensionPageSender(sender, chrome.runtime.id)
      ? { tabId: message.tabId, url: message.url, title: message.title, target: message.target }
      : { tabId: sender.tab.id, url: sender.tab.url };
    return exporter.exportPage({ ...page, allowAbstract: message.allowAbstract === true });
  }
  case CANCEL_EXPORT:
    // 页面只能停自己的，弹窗按地址说停哪一页
    return Promise.resolve({ ok: true, canceled: exporter.cancel(isExtensionPageSender(sender, chrome.runtime.id) ? { url: message.url } : { tab: sender.tab.id }) });
  case MSG.EXPORT_PROGRESS:
    if (sender.tab) exporter.onPageProgress(sender.tab.id, message);
    return null;
  case OPEN_AI_SITE:
    return openAiSiteFor(message.site, sender.tab, message.files);
  case MSG.SAVE_NOTE:
    // 预览页可以指定去处并带上挑中的图片；页面里发来的（PDF 快速解析）用默认去处
    return exporter.deliver({ markdown: message.markdown, filename: message.filename, images: message.images || [] }, isExtensionPageSender(sender, chrome.runtime.id) ? message.target : undefined)
      .then(rememberSaved)
      .then((saved) => ({ ok: true, ...saved }), (e) => ({ ok: false, error: e.code, ...e.details }));
  case MSG.FETCH_ASSET:
    return fetchAsset(message.url);
  case MSG.FETCH_PDF:
    return passPdf(message.url);
  case MSG.PDF_READER:
    return sender.tab ? chrome.scripting.executeScript({ target: { tabId: sender.tab.id }, files: ['pdf-fast.js'] }).then(() => ({ ok: true }), () => ({ ok: false })) : null;
  // PDF 解析只能由扩展自己的页面发起（弹窗里的确认、设置页的测试连接），网页脚本没法替用户确认
  case MSG.PDF_START:
    return isExtensionPageSender(sender, chrome.runtime.id) ? pdf.start(message.request || {}) : null;
  case MSG.PDF_TEST:
    return isExtensionPageSender(sender, chrome.runtime.id) ? pdf.test(message.provider, message.token) : null;
  default:
    return null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const p = handleMessage(message, sender);
  if (!p) return false;
  Promise.resolve(p).then(sendResponse, (e) => sendResponse({ ok: false, error: 'unknown', detail: e && e.message }));
  return true;
});

chrome.runtime.onInstalled.addListener((details) => {
  menus.refresh();
  if (details && details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
  }
});

chrome.runtime.onStartup.addListener(() => menus.refresh());

// 上一次被打断的 PDF 任务标成失败；有 DNR 权限时装好 PaddleOCR 的去 Origin 规则；按需启动本地 MCP Bridge（默认关闭）
pdf.recover().catch(() => {});
mcpBridge.start().catch(() => {});
if (chrome.permissions && chrome.permissions.onAdded) installPaddleOriginRuleListeners(chrome);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes[SETTINGS_KEY]) menus.refresh();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU.ASK) { runner.askAbout(tab, info.selectionText); return; }
  const action = menuAction(info.menuItemId);
  if (action) runner.run(tab, action);
});

shareWithPages();

chrome.commands.onCommand.addListener(async (command, tab) => {
  const action = command === 'export-markdown' ? 'download' : command === 'copy-markdown' ? 'copy' : null;
  if (!action) return;
  const target = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  runner.run(target, action);
});
