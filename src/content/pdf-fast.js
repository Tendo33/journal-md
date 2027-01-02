// PDF 快速解析（文字层）：弹窗点「快速解析 PDF」时才注入到文章页（pdf.js 约 1 MB，不随 content script 加载）。
// 在页面里下载 PDF（和用户点开 PDF 一样，带用户自己的登录状态），用 pdf.js 读文字层，不发给任何第三方服务。
// legacy：普通版要用 Chrome 145 前后才有的函数，更早的浏览器里每一份 PDF 都会解析失败
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { breathe, extractPages } from '@pdf-core/text/extract';
import { layoutPdfText } from '@pdf-core/text/layout';
import { renderFrontMatter, formatExported } from '../core/render/frontmatter';
import { retractionLine } from '../core/retraction';
import { buildFilename } from '../core/filename';
import { loadSettings } from '../config/settings';
import { isSupportedHost } from '../core/sites/registry';
import { MSG } from '../utils/messages';
import { bytesFromBase64 } from '../utils/base64';
import { doiInText, pdfName } from '../utils/open-pdf';
import { STOP_READING, canceledError, isCanceled, orStopped, reading, stopIfCanceled, stopReading } from '../utils/cancel';

// 不另开 worker（content script 不能从扩展地址创建 worker）：pdf.js 发现 globalThis.pdfjsWorker 就在当前线程里运行
globalThis.pdfjsWorker = pdfjsWorker;

export const PDF_FAST_MAX_BYTES = 80 * 1000 * 1000;
export const PDF_FAST_TIMEOUT_MS = 120000;
export const PDF_TEXT_ROUTE = 'pdf-text';

async function downloadPdf(url, signal) {
  const target = new URL(url, location.href);
  const open = target.href === location.href; // 用户正看着的那一份：浏览器里已经有了
  if (!open && target.protocol !== 'https:') return { ok: false, error: 'pdf_not_https' };
  // 免费版本常在另一家受支持的出版商那里：页面读不到，由已有权限的后台取
  if (target.origin !== location.origin && isSupportedHost(target.hostname)) {
    const got = await orStopped(chrome.runtime.sendMessage({ type: MSG.FETCH_PDF, url: target.href }), signal);
    return got?.ok ? { ok: true, data: bytesFromBase64(got.base64) } : { ok: false, error: got?.error || 'pdf_network' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PDF_FAST_TIMEOUT_MS);
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    // 同站的 PDF 带 Cookie（和用户点开 PDF 一样）；别的站点的 PDF 要对方允许跨站读取
    const res = await fetch(target.href, { credentials: target.origin === location.origin ? 'include' : 'omit', ...(open && { cache: 'force-cache' }), signal: controller.signal });
    if (!res.ok) return { ok: false, error: 'pdf_http', status: res.status };
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > PDF_FAST_MAX_BYTES) return { ok: false, error: 'pdf_too_large' };
    if (!(buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) return { ok: false, error: 'pdf_not_pdf' };
    return { ok: true, data: buf };
  } catch (_) {
    if (signal?.aborted) throw canceledError();
    return { ok: false, error: controller.signal.aborted ? 'pdf_timeout' : 'pdf_network' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

const report = (done, total) => { Promise.resolve(chrome.runtime.sendMessage({ type: MSG.EXPORT_PROGRESS, stage: 'pages', done, total })).catch(() => {}); };

/**
 * 读出文字，排成 Markdown，不保存
 * @param {{pdfUrl:string, meta:object}} req
 * @param {AbortSignal} [signal] 取消以后不再下载、不再读下一页
 * @param {(done:number, total:number)=>void} [onPage]
 */
export async function readPdf(req, signal, onPage = report) {
  const got = await downloadPdf(req.pdfUrl, signal);
  if (!got.ok) return got;
  let pages;
  try {
    // 不执行 PDF 里的脚本、不用 eval 编译字体；要字体真名（fontExtraProperties）才认得出粗体小标题
    const task = pdfjs.getDocument({ data: got.data, isEvalSupported: false, enableScripting: false, disableFontFace: true, fontExtraProperties: true, verbosity: 0 });
    try {
      pages = await extractPages(await task.promise, { signal, onPage });
    } finally {
      task.destroy();
    }
  } catch (e) {
    if (isCanceled(e)) throw e;
    // detail 只给调试用（界面按 error 显示文案）
    return { ok: false, error: 'pdf_parse', detail: String((e && e.message) || e).slice(0, 200) };
  }
  const r = layoutPdfText(pages);
  // 扫描版 PDF 没有文字层：每页不到 100 个字就当没有
  if (r.chars < Math.max(200, r.pages * 100)) return { ok: false, error: 'pdf_no_text', pages: r.pages };
  const target = new URL(req.pdfUrl, location.href);
  const open = target.href === location.href; // 直接在 PDF 上点的：没有文章页可看，题录可能也没有
  const meta = { ...(req.meta && typeof req.meta === 'object' ? req.meta : {}) };
  const known = Boolean(meta.title);
  if (open && !known) {
    meta.title = r.title || pdfName({ url: location.href, title: document.title });
    meta.doi ||= doiInText((pages[0]?.items || []).map((x) => x.str).join(' '));
  }
  const settings = await loadSettings();
  const fm = renderFrontMatter({ ...meta, url: (open && meta.url) || location.href }, { sourceRoute: PDF_TEXT_ROUTE, exported: formatExported(new Date()), frontMatterStyle: settings.frontMatterStyle, customTags: settings.customTags });
  const head = [`# ${meta.title || document.title}`];
  if (meta.retracted) head.push(retractionLine(meta.retracted));
  if (meta.authors && meta.authors.length) head.push(`**Authors:** ${meta.authors.map((a) => a.name || a).join(', ')}`);
  else if (open && !known && r.byline.length) head.push(r.byline.join('  \n')); // 没有题录，就留着 PDF 上印的作者和单位
  head.push('> **PDF text layer / PDF 文字层** — converted from the PDF\'s text layer without OCR: formulas, tables and figures may be incomplete. Tables are rebuilt from where the words stand; a formula is put together from where its symbols stand, marked [Formula, PDF p. N]. Check both on that page. Of a figure only the caption and the words in it are here, without the numbers along its axes; the page next to its name shows the picture.');
  // 地址里带个人凭证的不写进笔记；直接在 PDF 上点的，题录里已经有它的地址
  if (open ? meta.url : target.origin !== location.origin || !/[?&](?:token|signature|sig|expires|x-amz-[a-z]+|x-goog-[a-z]+)=/i.test(target.search)) head.push(`**PDF:** <${target.href}>`); // 免费版本可能和正式发表的不同
  const markdown = `${fm}\n\n${head.join('\n\n')}\n\n${r.markdown}\n`;
  const filename = buildFilename(meta, settings.filenameTemplate).replace(/\.md$/, ' (PDF).md');
  await breathe(); // 排版是一口气做完的，期间点的「取消」到这里才收得到
  stopIfCanceled(signal);
  return { ok: true, markdown, filename, title: meta.title || '', pages: r.pages, headings: r.headings, refs: r.refs, twoColumn: r.twoColumn };
}

/** 弹窗点「快速解析 PDF」：读完存下来；req.keep 时只把文字交回去 */
export async function runFastPdf(req, signal) {
  const read = await readPdf(req, signal);
  if (!read.ok || req.keep) return read;
  const { markdown, filename, ...facts } = read;
  const saved = await chrome.runtime.sendMessage({ type: MSG.SAVE_NOTE, markdown, filename });
  if (!saved || !saved.ok) return { ok: false, error: (saved && saved.error) || 'download_failed', folder: saved && saved.folder };
  // downloadId 一路带回弹窗，快速解析保存后也能给「在文件夹中显示」
  return { ...facts, filename: saved.filename, downloadId: saved.downloadId ?? null };
}

if (!globalThis.__journalMdPdfFastLoaded) {
  globalThis.__journalMdPdfFastLoaded = true;
  globalThis.__journalMdReadPdf = readPdf; // 正文脚本在同一个环境里，网页上提问时直接用
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    // 正文脚本也听 STOP_READING 并负责回话；名字是各记各的
    if (message?.type === STOP_READING) stopReading(message.read);
    if (!message || message.type !== MSG.PDF_FAST) return false;
    reading(message.read, (signal) => runFastPdf(message, signal)).then(sendResponse, (e) => sendResponse({ ok: false, error: isCanceled(e) ? e.code : 'pdf_parse' }));
    return true;
  });
}
