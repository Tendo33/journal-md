// 导出结果 → 用户可读的状态和提示（popup 和页内 toast 共用，保证说法一致，R19）。
import { t } from '../config/i18n';
import { saveErrorText, saveText } from './save-panel';

export function errorText(lang, error, extra = {}, { onPage = false } = {}) {
  const saving = saveErrorText(lang, error, extra.folder, { onPage });
  if (saving) return `${saving[0]}${lang === 'zh' ? '。' : '. '}${saving[1]}`;
  if (/^pdf_/.test(error || '')) return pdfFailText(lang, error);
  const key = `err_${error || 'unknown'}`;
  const text = t(lang, key, { site: extra.siteName || '' });
  return text === key ? t(lang, 'err_unknown') : text;
}

/** 全文来自别处的免费版本：哪个版本、可能和正式发表版本不同 */
export function openVersionText(lang, n) {
  if (n.kind === 'preprint') {
    return t(lang, 'noticeOpenPreprint', { server: n.server === 'medrxiv' ? 'medRxiv' : 'bioRxiv', version: n.version ? ` v${n.version}` : '' });
  }
  return t(lang, n.version === 'acceptedVersion' ? 'noticeOpenPmcAccepted' : 'noticeOpenPmc');
}

/** 全文来自同一篇开着的另一个标签页 */
export const openTabText = (lang, { where }) => t(lang, 'noticeOpenTab', { where });

/** 只带了摘要：别处有没有全文，找过才说 */
function abstractText(lang, { looked, locked, openVersions: [free] = [] }) {
  if (free) return t(lang, 'noticeAbstractFree', { where: freeVersionLabel(lang, free) });
  if (locked) return t(lang, 'noticeAbstractLocked');
  return t(lang, looked === 'yes' ? 'noticeAbstractOnly' : looked === 'network' ? 'noticeAbstractOffline' : 'noticeAbstractAsked');
}

/** 免费版本的来源和版本，例如「Zenodo · 作者接收稿」 */
export function freeVersionLabel(lang, l) {
  const where = l.repository || (l.kind === 'preprint' ? 'bioRxiv' : hostOf(l.url));
  const version = t(lang, `openVersion_${l.version || 'unknown'}`);
  return [where, version.startsWith('openVersion_') ? '' : version].filter(Boolean).join(' · ');
}

function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
}

/** 存下来了，但少了公式、表格、图片或图注：结果用提醒的颜色，不能看着和存全了一样 */
export const somethingMissing = (result) => !!result.failedImages || (result.notices || []).some((n) => ['formula_missing', 'table_missing', 'figure_cut'].includes(n.code));

/** 复制出去的文字里少了东西：上面那些、只有摘要，或者公式、表格只是图片（笔记里看得到，粘给 AI 就读不到）。换了来源不算 */
export const lacksText = (result) => somethingMissing(result) || !!result.abstractOnly || (result.notices || []).some((n) => ['equation_image', 'table_image'].includes(n.code));

/**
 * 少了的部分怎么补（remedy.js）：没取到的可以重新取一遍；只有图片的表格把图片给 AI；公式、图注少了就给 PDF，里面都有
 * @param {string} [pdfUrl] 结果里没有 PDF 地址时用本页的
 */
export function fixFor(result, pdfUrl = '') {
  const codes = (result.notices || []).map((n) => n.code);
  const has = (...list) => list.some((code) => codes.includes(code));
  const { looked, openVersions: [free] = [] } = (result.notices || []).find((n) => n.code === 'abstract_only') || {};
  if (free) return { again: false, what: free.pdfUrl ? 'pdf' : 'fulltext', urls: [free.pdfUrl || free.url] };
  if (looked === 'network') return { again: true };
  const pdf = (result.meta && result.meta.pdfUrl) || pdfUrl;
  const again = has('formula_missing', 'table_missing', 'figure_cut');
  const pictures = (result.notices || []).filter((n) => n.code === 'table_image').flatMap((n) => n.urls || []);
  if (pdf && (again || has('equation_image'))) return { again, what: 'pdf', urls: [pdf] };
  return { again, what: 'pictures', urls: pictures, only: !again && !result.abstractOnly && !has('equation_image') && pictures.every((url) => (result.markdown || '').includes(url)) };
}

/** 认出了文章，但全文取不到：只有摘要，或者连摘要也没有（meta 只在这时带回来）。有下一步可走 */
export const lacksFullText = (result) => result.error === 'abstract_only' || (result.error === 'no_content' && !!result.meta);

/** 查免费版本或全文时断了网：再找一次可能就有 */
export const lookupFailed = (result) => result.looked === 'network' || (result.notices || []).some((n) => ['network', 'timeout'].includes(n.reason));

/** 没有免费版本时，说清找过没有 */
export function lookedText(lang, { looked }) {
  const key = { yes: 'lookedNone', network: 'lookedOffline', no_doi: 'lackNoWay', off: 'lackOff' }[looked];
  return key ? t(lang, key) : '';
}

/** 和问题一起交给 AI 的文件：能直接下载的 PDF 优先，没有就是免费版本的网页 */
export const fileOf = (l) => (l.kind === 'arxiv' ? l.url.replace('/abs/', '/pdf/') : l.pdfUrl || l.url);

/** 提问时读 PDF 的那个按钮：写明会打开哪个 AI；只复制时不写 */
export const readPdfLabel = (lang, site, free) => (site ? t(lang, free ? 'askReadFree' : 'askReadPdf', { site }) : t(lang, 'askReadCopy'));

/** PDF 没读出来的原因 */
export function pdfFailText(lang, error, { asking = false } = {}) {
  if (asking && error === 'pdf_no_text') return t(lang, 'askScanned');
  const key = `pdfFastErr_${error}`;
  const text = t(lang, key);
  return text === key ? t(lang, 'pdfFastErr_pdf_parse') : text;
}

/** 连摘要也没有、全文另附时，和问题一起复制的内容 */
export function bareNote({ title = '', doi = '' } = {}) {
  return `# ${title}\n${doi ? `\nhttps://doi.org/${doi}\n` : ''}`;
}

/** 上面那种情况的标题；别处有免费版本就先说这个 */
export const noFullTextTitle = (lang, result) => t(lang, result.pdfError ? 'pdfReadFailed' : (result.openVersions || []).length ? 'paywallTitleFree' : result.locked ? 'paywallTitleLocked' : result.error === 'no_content' ? 'paywallTitleNone' : 'paywallTitle');

const SAYS_SOURCE = new Set(['pdf_text', 'open_tab', 'open_version', 'pubmed_fulltext', 'elsevier_fulltext']);

/** @returns {{status:string, notes:string[], route?:string}} */
export function describeResult(result, lang, action, { onPage = false } = {}) {
  if (!result || !result.ok) return { status: errorText(lang, result && result.error, result || {}, { onPage }), notes: [] };
  let status = '';
  if (action === 'download' || result.saved) status = t(lang, 'statusSaved', { filename: result.filename });
  else if (action === 'copy' || result.copied) status = t(lang, 'statusCopied', { count: result.markdown.length.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en') });
  const notes = [];
  let sourceSaid = false; // 说明里已经写了内容来自哪里
  const lost = []; // 缺了什么、怎么补，放在最前面
  if (result.failedImages) notes.push(saveText(lang)('imagesFailed', { failed: result.failedImages }));
  for (const n of result.notices || []) {
    if (n.code === 'jats_fallback') {
      if (result.complete) continue; // 本页的正文、公式、表格都齐了：换了来源，用户什么也没少
      const reason = t(lang, `noticeJats_${n.reason}`);
      const fromPage = !result.abstractOnly && /^dom-/.test(result.route || '');
      notes.push(fromPage ? `${reason}${lang === 'zh' ? '' : ' '}${t(lang, 'noticeFallbackDom')}` : reason);
      sourceSaid ||= fromPage;
    } else if (n.code === 'retracted') {
      notes.unshift(t(lang, 'noticeRetracted'));
    } else if (n.code === 'pubmed_fulltext') {
      notes.push(t(lang, 'noticePubmedFulltext', { pmcid: (result.meta && result.meta.pmcid) || '' }));
    } else if (n.code === 'equation_image') {
      lost.push(t(lang, 'noticeEquationImage'));
    } else if (n.code === 'table_image') {
      lost.push(t(lang, 'noticeTableImage', { count: n.count }));
    } else if (n.code === 'formula_missing') {
      lost.push(t(lang, 'noticeFormulaMissing', { count: n.count }));
    } else if (n.code === 'table_missing') {
      lost.push(t(lang, 'noticeTableMissing', { count: n.count }));
    } else if (n.code === 'figure_cut') {
      lost.push(t(lang, 'noticeFigureCut'));
    } else if (n.code === 'elsevier_fulltext') {
      notes.push(t(lang, 'noticeElsevierFulltext'));
    } else if (n.code === 'elsevier_fallback') {
      notes.push(t(lang, ['not_entitled', 'auth', 'quota', 'unavailable'].includes(n.reason) ? `noticeElsevier_${n.reason}` : 'noticeElsevier_other'));
    } else if (n.code === 'open_tab') {
      notes.push(openTabText(lang, n));
    } else if (n.code === 'open_version') {
      notes.push(openVersionText(lang, n));
    } else if (n.code === 'pdf_text') {
      notes.push(t(lang, 'pdfFastPages', { pages: n.pages }));
    } else if (n.code === 'abstract_only') {
      notes.push(abstractText(lang, n));
    }
  }
  const passed = result.complete && (result.notices || []).some((n) => n.code === 'jats_fallback'); // 先说过会去找免费公开版
  let route = t(lang, passed ? 'routeUsedDomWhole' : 'routeUsedDom');
  if (sourceSaid || (result.notices || []).some((n) => SAYS_SOURCE.has(n.code))) route = '';
  else if (result.route === 'jats-preprint') route = t(lang, 'routeUsedPreprint');
  else if (result.route === 'xml-elsevier') route = t(lang, 'routeUsedElsevier');
  else if (result.route === 'jats-europepmc') route = t(lang, 'routeUsedJats');
  else if (/^jats-/.test(result.route || '')) route = t(lang, 'routeUsedSiteXml');
  return { status, notes: [...lost, ...notes], route };
}
