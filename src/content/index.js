// content script：只在支持站点的文章页注入；页面加载时不发网络请求，
// 只在收到 popup / 后台的消息（或用户点页内按钮）时解析当前 DOM。
import { exportArticle, inspectPage } from '../core/export/pipeline';
import { loadSettings } from '../config/settings';
import { resolveLanguage, t } from '../config/i18n';
import { MSG, ACTIONS } from '../utils/messages';
import { CANCEL_EXPORT, STOP_READING, canceledError, isCanceled, orStopped, reading, stopReading } from '../utils/cancel';
import { copyTextLater, writeClipboard } from '../utils/clipboard';
import { bareNote, describeResult, fileOf, fixFor, freeVersionLabel, lacksFullText, lacksText, lookedText, lookupFailed, noFullTextTitle, pdfFailText, readPdfLabel, somethingMissing } from '../utils/result-text';
import { isSavePending, saveText } from '../utils/save-panel';
import { collectArticleImages } from './article-images';
import { base64FromBytes } from '../utils/base64';
import { createPageAsk } from '../utils/page-ask';
import { SELECTED } from '../utils/passage';
import { mountPageButton, pageText } from '../utils/page-ui';
import { remedies } from '../utils/remedy';
import { sentence } from '../utils/ui-dom';
import { leaveTrail, trailOf, worthOpening } from '../utils/open-pdf';
import { detectSite, noteIds } from '../core/sites/registry';
import { saveSettings, SETTINGS_KEY } from '../config/settings';

const SITE_XML_TIMEOUT_MS = 8000;

function fetchJats(pmcid) {
  return chrome.runtime.sendMessage({ type: MSG.FETCH_JATS, pmcid });
}

function lookupDoi(doi) {
  return chrome.runtime.sendMessage({ type: MSG.LOOKUP_DOI, doi });
}

function findOpenVersion(doi) {
  return chrome.runtime.sendMessage({ type: MSG.FIND_OPEN_VERSION, doi });
}

function readOpenTab(request) {
  return chrome.runtime.sendMessage({ type: MSG.READ_OPEN_TAB, ...request });
}

function fetchElsevier({ doi, pii }) {
  return chrome.runtime.sendMessage({ type: MSG.FETCH_ELSEVIER, doi, pii });
}

/** 这篇文章自己的表格页（Springer / Nature：…/tables/1） */
function fetchTablePage(url) {
  const base = `${location.pathname.replace(/\/$/, '')}/tables/`;
  return fetchPageHtml(url, (path) => path.startsWith(base) && /^\d+$/.test(path.slice(base.length)));
}

/** 这篇文章自己的附图页（eLife：…/figures） */
function fetchFiguresPage(url) {
  return fetchPageHtml(url, (path) => path === `${location.pathname.replace(/\/$/, '')}/figures`);
}

/** 出版商同站 XML（Frontiers citation_xml_url）：只取和当前页同源的地址，在页面里请求（带用户自己的 Cookie，不经过第三方） */
/** 本页的服务器 HTML（MDPI、eLife）：只取和当前页同源、同路径的地址，不跟着跳到别的站 */
async function fetchPageHtml(url, allowed = (path) => path === location.pathname) {
  let target;
  try { target = new URL(url, location.href); } catch (_) { return { ok: false, reason: 'invalid_id' }; }
  if (target.origin !== location.origin || !allowed(target.pathname)) return { ok: false, reason: 'invalid_id' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SITE_XML_TIMEOUT_MS);
  try {
    const res = await fetch(target.href, { credentials: 'same-origin', signal: controller.signal, headers: { Accept: 'text/html' } });
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !type.includes('text/html') || new URL(res.url).origin !== location.origin) return { ok: false, reason: 'http', status: res.status };
    return { ok: true, html: await res.text() };
  } catch (_) {
    return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSiteXml(url) {
  if (location.hostname === 'journals.plos.org') return chrome.runtime.sendMessage({ type: MSG.FETCH_PLOS_XML, url });
  let target;
  try { target = new URL(url, location.href); } catch (_) { return { ok: false, reason: 'invalid_id' }; }
  if (target.origin !== location.origin) return { ok: false, reason: 'invalid_id' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SITE_XML_TIMEOUT_MS);
  try {
    const res = await fetch(target.href, { credentials: 'same-origin', signal: controller.signal, headers: { Accept: 'application/xml, text/xml' } });
    if (!res.ok) return { ok: false, reason: res.status === 404 ? 'not_available' : 'http', status: res.status };
    const xml = await res.text();
    return /<article[\s>]/.test(xml) ? { ok: true, xml } : { ok: false, reason: 'not_available' };
  } catch (_) {
    return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 单页应用（MDPI 新站、Frontiers）在加载后还会重新渲染：等 DOM 安静下来（400ms 没有变化，最多 maxMs）。
 * 只在第一次没取到正文时用（QA JM-M2-02）。
 */
export function waitForDomSettled(doc, { quietMs = 400, maxMs = 3000 } = {}) {
  return new Promise((resolve) => {
    let quiet = null;
    const done = () => { observer.disconnect(); clearTimeout(quiet); clearTimeout(limit); resolve(); };
    const observer = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(done, quietMs); });
    observer.observe(doc.documentElement, { childList: true, subtree: true, characterData: true });
    quiet = setTimeout(done, quietMs);
    const limit = setTimeout(done, maxMs);
  });
}

// abstract_only 也重试：单页应用可能先渲染摘要、正文稍后才出来
const RETRY_ERRORS = ['no_content', 'page_changed', 'abstract_only'];

const report = (stage, signal) => (done, total) => { if (signal?.aborted) return; Promise.resolve(chrome.runtime.sendMessage({ type: MSG.EXPORT_PROGRESS, stage, done, total })).catch(() => {}); };

/** 用户取消以后，已经发出去的那一个请求不管它，后面的都不再发 */
const untilCanceled = (signal, services) => Object.fromEntries(Object.entries(services)
  .map(([name, get]) => [name, (...args) => (signal?.aborted ? Promise.resolve({ ok: false, reason: 'canceled' }) : get(...args))]));

async function exportOnce(settings, allowAbstract, wantImages = false, signal = undefined, planOnly = false) {
  const { fetchJats: jats, ...services } = untilCanceled(signal, { fetchJats, lookupDoi, fetchSiteXml, fetchPageHtml, fetchTablePage, fetchFiguresPage, findOpenVersion, fetchElsevier, readOpenTab: (doi) => readOpenTab({ doi, downloadImages: wantImages && !planOnly, planOnly, options: settings }) });
  return exportArticle({ doc: document, url: location.href, settings, fetchJats: jats, services: { ...services, onTables: report('tables', signal) }, format: wantImages ? 'zip' : 'md', allowAbstract });
}

async function withImages(result, signal) {
  const { markdown, collected, packed, total, failed } = await collectArticleImages(result, { onProgress: report('images', signal), signal });
  return {
    ...result,
    markdown,
    images: collected.map((item) => ({ filename: item.path.replace(/^images\//, ''), base64: base64FromBytes(item.bytes) })),
    keptImages: packed,
    failedImages: failed.length,
    totalImages: total,
  };
}

/** 读 PDF 的脚本很大，用到才装进来 */
async function pdfReader() {
  if (!globalThis.__journalMdReadPdf) await chrome.runtime.sendMessage({ type: MSG.PDF_READER });
  return globalThis.__journalMdReadPdf;
}

/** 这个标签页自己就是一份 PDF：读出它的文字，后面和文章页一样走 */
async function convertPdf(signal) {
  const read = await pdfReader();
  if (!read) return { ok: false, error: 'content_unreachable' };
  const { meta = {} } = await trailOf(location.href) || {};
  const got = await read({ pdfUrl: location.href, meta }, signal, report('pages', signal));
  if (!got.ok) return { ok: false, error: got.error, meta };
  return { ok: true, markdown: got.markdown, filename: got.filename, meta: { ...meta, title: got.title }, route: 'pdf-text', notices: [{ code: 'pdf_text', pages: got.pages }] };
}

/** 取本页的 Markdown（和图片）；保存由后台做 */
async function convertPage(settings, allowAbstract, wantImages, planOnly = false, signal = undefined) {
  if (document.contentType === 'application/pdf') return convertPdf(signal);
  let result = await exportOnce(settings, allowAbstract, wantImages || planOnly, signal, planOnly);
  if (!signal?.aborted && (result.ok ? result.abstractOnly && allowAbstract === 'last' : RETRY_ERRORS.includes(result.error))) {
    await waitForDomSettled(document);
    result = await exportOnce(settings, allowAbstract, wantImages || planOnly, signal, planOnly);
  }
  if (planOnly) return result; // 预览：正文里是本地图片路径，assets 给出原地址，先不下载
  if (result.ok && wantImages && (result.assets || []).length) result = await withImages(result, signal);
  delete result.assets;
  return result;
}

/** 正在页面上显示进度的导出；弹窗发起的不在页面上提示 */
let showSaving = null;

/** 存下或复制了，但少了东西：卡片上直接能补 */
function cardFixes(result, lang, again, copying) {
  const { again: canRead, what, urls: [pdf] } = fixFor(result);
  return [
    canRead && { label: t(lang, copying ? 'readAgain' : 'readAgainSave'), main: true, run: again },
    what === 'pdf' && pdf && { label: t(lang, 'openPdf'), run: () => { window.open(pdf, '_blank', 'noopener'); } },
  ].filter(Boolean);
}

/** 页面上的结果卡片：发生了什么是标题，怎么办、存成什么名字写在下面 */
function tellResult(ui, result, lang, action) {
  const { status, notes } = describeResult(result, lang, action, { onPage: true });
  if (result.ok) {
    const saved = result.filename && action === ACTIONS.DOWNLOAD;
    const lost = somethingMissing(result);
    ui.show({ tone: lost ? 'warn' : 'good', stay: lost, title: saved ? t(lang, 'pageSaved') : status.replace(/[。.]$/, ''), text: saved ? result.filename : '', more: notes.join(' '),
      actions: lost ? cardFixes(result, lang, () => { runExport(action, true); }, action !== ACTIONS.DOWNLOAD) : [] });
    return;
  }
  const copying = action === ACTIONS.COPY;
  tellFailure(ui, result, lang, { copying, again: ({ allowAbstract = false, pdf } = {}) => { if (pdf) takePdfText(ui, pdf, lang, copying); else runExport(action, true, allowAbstract); } });
}

/** 本页没有全文：卡片上点一下，把 PDF 里的文字存下来或复制走，并写明来自哪里 */
async function takePdfText(ui, pdf, lang, copying) {
  const again = () => { takePdfText(ui, pdf, lang, copying); };
  const stop = new AbortController();
  const tell = (title, progress) => { if (!stop.signal.aborted) ui.show({ tone: 'working', title, progress, cancel: () => stop.abort(canceledError()) }); };
  let got;
  try {
    const read = async () => { got = await orStopped(readFromPdf(pdf, { settings: await loadSettings(), lang, signal: stop.signal, tell }), stop.signal); return got.markdown; };
    if (copying) await copyTextLater(read); // 点的那一下就占住剪贴板，读完再写
    else {
      await read();
      ui.show({ tone: 'working', title: t(lang, 'statusWorking') }); // 开始写文件，不能再取消
      const saved = await chrome.runtime.sendMessage({ type: MSG.SAVE_NOTE, markdown: got.markdown, filename: got.filename });
      if (!saved?.ok) throw Object.assign(new Error(), { result: { ok: false, error: saved?.error || 'download_failed', folder: saved?.folder } });
      got.filename = saved.filename;
    }
  } catch (e) {
    if (isCanceled(e)) { ui.show({ tone: 'info', title: saveText(lang)(copying ? 'canceledCopy' : 'canceled') }); return; }
    if (!e.result) console.error('[journal-md] pdf text failed', e);
    const result = e.result || { ok: false, error: copying && got ? 'clipboard_failed' : 'unknown' };
    if (result.pdfError) tellResult(ui, result, lang, copying ? ACTIONS.COPY : ACTIONS.DOWNLOAD);
    else tellFailure(ui, result, lang, { again });
    return;
  }
  ui.show({ tone: 'good', title: t(lang, copying ? 'pdfTextCopied' : 'pdfTextSaved'), text: copying ? '' : got.filename, more: [pdf.from, ...got.notes.map((note) => `${note}${lang === 'zh' ? '。' : '.'}`), pdf.differs].filter(Boolean).join(lang === 'zh' ? '' : ' ') });
}

function tellFailure(ui, result, lang, { again, asking = null, copying = false }) {
  const { status, notes } = describeResult(result, lang, ACTIONS.NONE, { onPage: true });
  const { title, hint } = sentence(status);
  const waiting = isSavePending(result.error);
  const nowhere = lacksFullText(result);
  const abstract = result.error === 'abstract_only';
  const free = (result.openVersions || [])[0];
  // 免费版本或本页的 PDF 能在这里读出文字：不用下载，也不用拖文件
  const locked = nowhere && !free && result.locked; // 要登录才给全文：PDF 也打不开，不走那条路
  const pdf = nowhere && !locked && !result.pdfError ? free?.textUrl || (free?.kind !== 'pmc' && result.pdfUrl) || '' : ''; // 免费版本读不到时，先试本页的 PDF：点一下就行
  const fromFree = Boolean(free?.textUrl);
  // 提问时：问题和摘要一起复制，再把 AI 和免费全文（或本页的 PDF）一起打开
  const flaky = ['pdf_network', 'pdf_timeout'].includes(result.pdfError); // 断线、超时：再读一次多半就好；登录页、人机验证要先打开看看
  // 扩展拿不到的 PDF，用户打开后点图标就读得到：问题和题录都在那边等着
  const visit = nowhere && !locked && !pdf && ((free && !free.textUrl) || worthOpening(result.pdfError)) && free?.kind !== 'pmc' ? (free ? (free.pdfUrl || free.kind === 'arxiv') && fileOf(free) : result.pdfError && !flaky && result.pdfUrl) || '' : '';
  if (visit) leaveTrail([visit], { meta: result.meta, ids: noteIds({ ...detectSite(location.href).ids, ...result.meta }), from: location.href });
  const visitText = visit ? t(lang, asking ? 'askVisit' : copying ? 'copyVisit' : 'saveVisit') + (lang === 'zh' ? '。' : '.') : '';
  const own = asking && nowhere && !locked && !free && result.pdfUrl;
  const { steps, actions } = remedies(asking && free && free.kind !== 'pmc' ? { what: 'fulltext', urls: [fileOf(free)], enough: Boolean(pdf) } : own ? { what: 'pdf', urls: [own], enough: Boolean(pdf) } : null, { lang, text: '', site: asking?.site, open: (files) => again({ allowAbstract: true, files }) });
  const give = actions.find((x) => x.id === 'open-files');
  const end = lang === 'zh' ? '。' : '.';
  const from = free ? `${freeVersionLabel(lang, free)}${end}` : '';
  const differs = ['submittedVersion', 'acceptedVersion'].includes(free?.version) ? t(lang, 'askManyDiffers') : '';
  const retryPdf = !asking && (flaky || ['pdf_not_pdf', 'pdf_http'].includes(result.pdfError)) && (free?.textUrl || result.pdfUrl);
  const gap = lang === 'zh' ? '' : ' ';
  const reread = { label: pageText(lang).retry, main: flaky, run: () => { again({ pdf: { url: retryPdf, result: { ...result, pdfError: undefined }, from, differs } }); } };
  ui.show({
    tone: waiting ? 'info' : nowhere ? 'warn' : 'bad', title: nowhere ? noFullTextTitle(lang, result) : title,
    steps: visit ? null : steps, text: visit ? [result.pdfError ? pdfFailText(lang, result.pdfError, { asking: !!asking }) : from, visitText].filter(Boolean).join(gap) : result.pdfError ? pdfFailText(lang, result.pdfError, { asking: !!asking }) : pdf && !asking ? [fromFree && from, t(lang, fromFree ? 'paywallDescFreePdf' : 'cardPdfDesc')].filter(Boolean).join(gap) : pdf ? `${fromFree ? t(lang, 'askReadFreeDesc', { where: freeVersionLabel(lang, free) }) : t(lang, 'askReadPdfDesc')}${lang === 'zh' ? '。' : '.'}` : nowhere && free ? `${freeVersionLabel(lang, free)}${end}` : [!nowhere && hint, ...notes, nowhere && lookedText(lang, result), locked && t(lang, asking && locked.signIn ? 'cardAfterSignIn' : 'paywallDescLocked'), nowhere && !locked && result.looked !== 'yes' && t(lang, 'abstractOnlyToastHint')].filter(Boolean).join(' '), stay: true,
    actions: nowhere ? [
      locked?.signIn && { label: t(lang, 'stepSignIn'), main: true, run: () => { window.open(locked.signIn, '_blank', 'noopener'); } },
      pdf && { label: asking ? readPdfLabel(lang, asking.site, fromFree) : t(lang, `card${copying ? 'Copy' : 'Save'}${fromFree ? 'Free' : 'Pdf'}`), main: true, run: () => { again({ pdf: { url: pdf, result, ...(fromFree && { from, differs }) } }); } },
      retryPdf && flaky && reread,
      visit && { label: t(lang, free ? 'stepOpenFreePdf' : 'openPdf'), main: !(retryPdf && flaky), run: () => { window.open(visit, '_blank', 'noopener'); } },
      give && { label: give.label, main: !pdf && !visit, run: give.run },
      free && !give && !visit && { label: t(lang, free.kind === 'arxiv' ? 'stepOpenArxiv' : 'cardOpenFree'), main: !pdf && !(retryPdf && flaky), run: () => { window.open(free.url, '_blank', 'noopener'); } },
      !asking && !visit && result.pdfError && !flaky && !free && result.pdfUrl && { label: t(lang, 'openPdf'), main: true, run: () => { window.open(result.pdfUrl, '_blank', 'noopener'); } },
      retryPdf && !flaky && reread,
      nowhere && !free && lookupFailed(result) && { label: t(lang, 'lookAgain'), main: !pdf && !give && !locked?.signIn, run: () => { again(); } },
      abstract && { label: t(lang, asking ? 'askAbstract' : copying ? 'cardCopyAbstract' : 'pageAbstract'), run: () => { again({ allowAbstract: true, ...(asking ? { files: [] } : {}) }); } },
    ].filter(Boolean)
      : waiting ? [] : [{ label: pageText(lang).retry, run: () => { again(); } }],
  });
}

async function runExport(action, onPage, allowAbstract = false, { downloadImages = false, planOnly = false, options = null, signal = undefined } = {}) {
  let lang = 'en';
  let ui;
  let result;
  const stop = new AbortController(); // 页面上的复制，由卡片上的「取消」停
  const cancel = () => {
    if (action === ACTIONS.DOWNLOAD) chrome.runtime.sendMessage({ type: CANCEL_EXPORT }).catch(() => {});
    else stop.abort(canceledError());
  };
  // 任何一步出错都要落到最后的提示上，不能静默失败
  try {
    const stored = await loadSettings();
    const settings = options && typeof options === 'object' ? { ...stored, ...options } : stored;
    lang = resolveLanguage(settings.language);
    if (onPage) {
      ui = pageUi(stored);
      ui.show({ tone: 'working', title: t(lang, 'statusWorking'), cancel });
    }
    if (action === ACTIONS.DOWNLOAD) {
      // 页面按钮、快捷键、右键菜单：后台决定存到哪里，再回来要正文
      if (onPage) showSaving = () => ui.show({ tone: 'working', title: saveText(lang)('saving_progress') });
      result = await chrome.runtime.sendMessage({ type: MSG.EXPORT_PAGE, allowAbstract }) || { ok: false, error: 'unknown' };
    } else {
      const over = signal || stop.signal;
      result = await orStopped(convertPage(settings, allowAbstract, downloadImages, planOnly, over), over);
      if (result.ok && action === ACTIONS.COPY) {
        result = await writeClipboard(result.markdown) ? { ...result, copied: true } : { ...result, ok: false, error: 'clipboard_failed' };
      }
    }
  } catch (e) {
    if (!isCanceled(e)) console.error('[journal-md] export failed', e);
    result = { ok: false, error: isCanceled(e) ? 'canceled' : 'unknown' };
  } finally {
    showSaving = null;
  }
  if (ui && result.error === 'canceled') ui.show({ tone: 'info', title: saveText(lang)(action === ACTIONS.COPY ? 'canceledCopy' : 'canceled') });
  else if (ui) tellResult(ui, result, lang, action);
  return result;
}

function onMessage(message, _sender, sendResponse) {
  if (!message || typeof message.type !== 'string') return false;
  if (message.type === MSG.PING) {
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === MSG.ASK_SELECTION) {
    loadSettings().then((settings) => sendResponse({ ok: pageUi(settings).askAbout(message.text) })).catch(() => sendResponse(null));
    return true;
  }
  if (message.type === SELECTED) { // 弹窗问：页面上选中了什么
    loadSettings().then((settings) => pageUi(settings).hear(message, sendResponse)).catch(() => sendResponse(null));
    return true;
  }
  if (message.type === MSG.EXPORT_SAVING) {
    if (showSaving) showSaving();
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === MSG.INSPECT) {
    loadSettings().then((s) => sendResponse(inspectPage(document, location.href, s)))
      .catch(() => sendResponse({ ok: false, error: 'unknown' }));
    return true;
  }
  if (message.type === MSG.EXPORT) {
    const action = Object.values(ACTIONS).includes(message.action) ? message.action : ACTIONS.NONE;
    reading(message.read, (signal) => runExport(action, !!message.toast, message.allowAbstract === 'last' ? 'last' : message.allowAbstract === true, {
      signal: message.read ? signal : undefined,
      downloadImages: !!message.downloadImages,
      planOnly: !!message.planOnly,
      options: message.options || null,
    })).then(sendResponse);
    return true;
  }
  if (message.type === STOP_READING) {
    stopReading(message.read);
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === MSG.COLLECT_IMAGES) {
    withImages({ markdown: message.markdown, assets: message.assets }).then(sendResponse, () => sendResponse(null));
    return true;
  }
  return false;
}

// ---- 页面右下角的按钮 ----
let button = null;
const PLACE_KEY = 'pageButtonPlace';

function buttonWanted(settings) {
  const det = detectSite(location.href);
  return !!(settings.showFab && det.supported && det.isArticle && settings.sites[det.site.id] !== false);
}

/** 提问时本页没有全文：在这里读出 PDF 的文字 */
async function readFromPdf({ url, result }, { settings, lang, signal, tell }) {
  tell(t(lang, 'pdfFastWorking'), null);
  const read = await pdfReader();
  const { meta } = inspectPage(document, location.href, settings);
  const got = read ? await read({ pdfUrl: url, meta }, signal, (done, total) => tell(t(lang, 'pdfFastPage', { done, total }), done / total)) : { ok: false, error: 'content_unreachable' };
  if (!got.ok) throw Object.assign(new Error(), { result: { ...result, pdfError: got.error } });
  return { markdown: got.markdown, filename: got.filename, notes: [t(lang, 'pdfFastPages', { pages: got.pages })] };
}

/** 按钮旁边的「问 AI」：问题和正文一起复制，再打开选好的 AI 网站 */
const doiTag = () => document.querySelector('meta[name="citation_doi" i]')?.content.replace(/^(?:doi:|https?:\/\/(?:dx\.)?doi\.org\/)/i, '').trim();

function asker() {
  let lang = 'en';
  return createPageAsk({
    kind: () => 'article',
    ids: () => noteIds({ ...detectSite(location.href).ids, ...(doiTag() && { doi: doiTag() }) }),
    busy: () => button.busy,
    async read({ allowAbstract = false, files, pdf, signal, tell }) {
      const settings = await loadSettings();
      lang = resolveLanguage(settings.language);
      if (pdf && !allowAbstract) return readFromPdf(pdf, { settings, lang, signal, tell });
      const result = await convertPage(settings, allowAbstract, false, false, signal);
      if (files?.length && lacksFullText(result)) return { markdown: bareNote(result.meta) }; // 全文由用户拖进去
      if (!result.ok) throw Object.assign(new Error(), { result });
      const { notes } = describeResult(result, lang, ACTIONS.NONE, { onPage: true });
      return { markdown: result.markdown, ...(lacksText(result) ? { lacking: notes, fix: fixFor(result) } : { notes }) };
    },
    show: (state) => button.show(state),
    fail(error, again, asking) {
      if (!error.result) console.error('[journal-md] ask failed', error);
      tellFailure(button, error.result || { ok: false, error: 'clipboard_failed' }, lang, { again, asking });
    },
  });
}

/** 关掉按钮以后只剩结果卡片：快捷键和右键菜单仍然有反馈 */
function pageUi(settings) {
  const lang = resolveLanguage(settings.language);
  if (!button) {
    button = mountPageButton({
      id: 'journal-md-page-button',
      brand: 'journal',
      lang,
      onSave: () => runExport(ACTIONS.DOWNLOAD, true),
      onCopy: () => runExport(ACTIONS.COPY, true),
      ask: asker(),
      onHide: () => saveSettings({ showFab: false }),
      onShow: () => saveSettings({ showFab: true }),
      place: {
        load: async () => (await chrome.storage.local.get(PLACE_KEY))[PLACE_KEY],
        save: (at) => chrome.storage.local.set({ [PLACE_KEY]: at }),
      },
    });
  }
  button.setLang(lang);
  button.setHidden(!buttonWanted(settings));
  return button;
}

async function syncButton() {
  const settings = await loadSettings();
  if (button || buttonWanted(settings)) pageUi(settings);
}

// popup 可能用 scripting 再注入一次：只挂一个监听器
if (!globalThis.__journalMdContentLoaded) {
  globalThis.__journalMdContentLoaded = true;
  chrome.runtime.onMessage.addListener(onMessage);
  syncButton();
  // 设置页里开关按钮、切换语言、关闭站点时立即生效
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes[SETTINGS_KEY]) return;
    syncButton();
  });
  // 单页应用（Europe PMC、Frontiers）换文章时地址变了但不重新加载：按地址决定按钮是否显示
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    if (button) button.leavePage();
    syncButton();
  }, 1500);
}
