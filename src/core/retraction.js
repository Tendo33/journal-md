/**
 * 已撤稿的文章：从页面、JATS 和 Europe PMC 的记录认出来，笔记开头写明，附上期刊的撤稿声明。
 * 各家写法不同：标题加「RETRACTED:」、标题下的提示条、正文前的撤稿声明（PLOS）、出版物类型（PubMed）。
 */
import { attr } from './parsers/dom-utils';

const TITLE = /^\W*(?:retracted|withdrawn)(?:\s+(?:article|paper|chapter|publication))?\s*[:：\]]/i;
const SENTENCE = /^\W*(?:this|the) (?:article|paper|publication) (?:has been|was|is) (?:retracted|withdrawn)\b/i;
const NOTICE = /(?:has been|was|is) (?:retracted|withdrawn)|retraction (?:notice|note|statement)|(?:view|read|see|full) (?:the )?retraction|retraction(?: in)?\s*:|^\W*retract(?:ed|ion)\W*$/i;
const REFS = '[class*="reference" i], [id*="reference" i], [class*="bibliograph" i]:not([class*="bibliographic-info" i]), .ref-list, #refList';
const MAX_REASON = 600;

const textOf = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const inRefs = (el) => Boolean(el.closest && el.closest(REFS));
const doiOf = (href) => /\b10\.\d{4,9}\/[^\s?#"<>]+/.exec(decodeURIComponent(href))?.[0].toLowerCase().replace(/\/(?:full|abstract|pdf)$/, '') || '';
function safeDoi(href) { try { return doiOf(href); } catch (_) { return ''; } }

/** 撤稿声明的地址：写着「撤稿」的那句话里的链接，DOI 优先；指回本文、页内跳转和参考文献里的不算 */
function noticeUrl(doc, url, doi) {
  let fallback = '';
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const around = [a, a.parentElement].map(textOf);
    if (!around.some((x) => x.length < 700 && NOTICE.test(x)) || inRefs(a)) continue;
    let target;
    try { target = new URL(a.getAttribute('href'), url); } catch (_) { continue; }
    const found = safeDoi(target.href);
    if (target.protocol !== 'https:' || target.href.split('#')[0] === url.split('#')[0] || !found || found === String(doi || '').toLowerCase()) continue;
    if (target.host === 'doi.org') return target.href;
    fallback ||= `https://doi.org/${found}`;
  }
  return fallback;
}

/** @returns {{ notice: string, reason: string }|null} */
export function findRetraction(doc, url, meta = {}) {
  const body = doc.querySelector('.amendment-retraction .amendment-body'); // PLOS 把声明全文放在正文前
  const said = TITLE.test(meta.title || '') || Boolean(body)
    || Array.from(doc.querySelectorAll('#publication-types, .publication-types')).some((el) => /retracted publication/i.test(el.textContent))
    || Array.from(doc.querySelectorAll('p, a, span, strong, [role="alert"]')).some((el) => { const x = textOf(el); return x.length < 300 && SENTENCE.test(x) && !inRefs(el); });
  if (!said) return null;
  const reason = body ? textOf(body.querySelector('p') || body) : '';
  return { notice: noticeUrl(doc, url, meta.doi), reason: reason.length > MAX_REASON ? `${reason.slice(0, MAX_REASON - 1)}…` : reason };
}

/** JATS：标题、文章类型，或指向撤稿声明的 related-article（related：调用方找出来的，离线转换用的 XML 解析器没有 getElementsByTagName） */
export function jatsRetraction(article, title = '', related = []) {
  const back = related.find((x) => /^retraction(?:-forward)?$/i.test(attr(x, 'related-article-type')));
  if (!back && !TITLE.test(title) && !/^retracted/i.test(attr(article, 'article-type'))) return null;
  const doi = back ? safeDoi(attr(back, 'href')) : '';
  return { notice: doi ? `https://doi.org/${doi}` : '', reason: '' };
}

/** 页面和全文各说了一部分：合在一起 */
export const mergeRetraction = (a, b) => (a || b ? { notice: a?.notice || b?.notice || '', reason: a?.reason || b?.reason || '' } : null);

/** 写在标题下面的那一行 */
export function retractionLine({ notice = '', reason = '' } = {}) {
  const why = reason.replace(/[\\`*_[\]<>$]/g, '\\$&');
  return `> **Retracted / 已撤稿** — the journal has retracted this article, so its findings should not be relied on.${why ? ` From the notice: “${why}”` : ''}${notice ? ` Retraction notice: <${notice}>` : ''}`;
}
