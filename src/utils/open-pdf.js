// 打开着的 PDF：点图标时有权读当前标签页，不管它在哪个网站上，所以学校仓库里的、登录后才看得到的 PDF 都读得到。
// 从文章页过去的，把题录和文章的编号留在浏览器内存里（不写硬盘）：到了 PDF 那边，标题、作者和没问出去的问题都接得上。
import { pageKey } from './export-jobs';

export const TRAIL_KEY = 'pdfTrail';
const MOST = 20;
const SAME_TAB_MS = 30 * 60 * 1000; // 再久，那个标签页多半已经在看别的了
const PDF_PATH = /pdf/i;

const area = () => chrome.storage.session; // 有的浏览器没有：那就只用 PDF 里自己写的
async function trails() {
  try {
    const { [TRAIL_KEY]: list } = await area().get(TRAIL_KEY);
    return Array.isArray(list) ? list : [];
  } catch (_) { return []; }
}

/** 要去看这些 PDF 了：记下它们是哪篇文章的
 * @param {string[]} urls @param {{ meta?: object, ids?: string[], from: string, tab?: number }} what from：文章页的地址；tab：为它打开的标签页 */
export async function leaveTrail(urls, { meta = {}, ids = [], from, tab = null }) {
  const keys = urls.map(pageKey);
  const { title = '', authors = [], journal = '', year = null, doi = '', pmid = '', pmcid = '' } = meta || {};
  const entry = { urls: keys, from: pageKey(from), tab, at: Date.now(), ids: [...new Set([...ids, pageKey(from)])], meta: { title, authors: authors.slice(0, 50).map((a) => ({ name: String(a.name || a) })), journal, year, doi, pmid, pmcid, url: pageKey(from) } };
  try { await area().set({ [TRAIL_KEY]: [entry, ...(await trails()).filter((x) => !x.urls.some((u) => keys.includes(u)))].slice(0, MOST) }); } catch (_) { /* 没有也能读 */ }
}

/** 这份 PDF 是从哪篇文章过去的 */
export async function trailOf(url) {
  const key = pageKey(url);
  return (await trails()).find((x) => x.urls.includes(key)) || null;
}

/** 登录以后 PDF 常换了地址：再按为它打开的那个标签页认，认出来就记在新地址下 */
export async function trailOfTab(tab) {
  const known = await trailOf(tab.url);
  if (known) return known;
  const from = (await trails()).find((x) => x.tab === tab.id && Date.now() - x.at < SAME_TAB_MS);
  if (!from) return null;
  await leaveTrail([...from.urls, tab.url], from);
  return from;
}

/** 去看这份 PDF。弹窗在新标签页到前面来时就没了，所以先记好再切过去 */
export async function visitPdf(url, what, tab) {
  const made = await chrome.tabs.create({ url, active: false, ...(tab?.id != null && { openerTabId: tab.id, ...(tab.index >= 0 && { index: tab.index + 1 }) }) });
  await leaveTrail([url], { ...what, tab: made?.id });
  if (made?.id != null) await chrome.tabs.update(made.id, { active: true });
}

/** 扩展自己拿不到、但用户打开后多半看得到的：登录页、人机验证、没有权限的网站、断线。扫描版打开了也没有文字 */
export const worthOpening = (error) => !error || ['pdf_not_pdf', 'pdf_http', 'pdf_network', 'pdf_timeout', 'pdf_not_https'].includes(error);

/** 地址里的 DOI，例如 /doi/pdf/10.1002/abc.123 */
export function doiInUrl(url) {
  try {
    const { pathname } = new URL(url);
    const m = /10\.\d{4,9}\/[^?#]+/.exec(decodeURIComponent(pathname));
    return m ? m[0].replace(/(?:\/(?:pdf|epdf|full))?\/?$/i, '').replace(/\.pdf$/i, '').toLowerCase() : '';
  } catch (_) { return ''; }
}

/** 第一页上只写着一个 DOI 时才算这篇的；写着几个的分不清 */
export function doiInText(text) {
  const all = new Set((String(text).match(/\b10\.\d{4,9}\/[^\s"'<>]+/g) || []).map((x) => x.replace(/[).,;\]]+$/, '').toLowerCase()));
  return all.size === 1 ? [...all][0] : '';
}

/** 没有题录时给人看的名字：浏览器标签上的，没有就用文件名 */
export function pdfName({ url = '', title = '' } = {}) {
  let file = '';
  try { file = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || ''); } catch (_) { /* 用标题 */ }
  const said = title.replace(/^Microsoft Word - /i, '').trim();
  return (said && !/^(?:untitled|https?:)/i.test(said) ? said : file).replace(/\.(?:pdf|docx?|dvi|tex)$/i, '') || 'PDF';
}

/** 网址像文章页的也可能是 PDF，例如 /articles/….pdf；其余地址都值得问一下 */
export const mayBePdf = (url, known) => /^https?:/i.test(url || '') && (!known || PDF_PATH.test(new URL(url).pathname));

/** 问这个标签页自己：它是不是一份 PDF。浏览器自己的页面、没有授权的页面都算不是 */
export async function showsPdf(tabId, scripting = chrome.scripting) {
  try {
    const [{ result } = {}] = await scripting.executeScript({ target: { tabId }, func: () => document.contentType });
    return result === 'application/pdf';
  } catch (_) { return false; }
}
