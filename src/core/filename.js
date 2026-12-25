// 文件名模板：{title} {year} {journal} {firstAuthor} {author} {citekey} {doi} {pmid} {pmcid} {date}。
// 只去掉文件系统非法字符，不把中文/重音字母换成下划线（修 arxiv-md downloadBlob 的 ASCII 化问题，见 cross-browser-plan §5 #3）。
import { buildCitekey } from './render/bibtex.js';

export const DEFAULT_FILENAME_TEMPLATE = '{title} ({year})';
export const FILENAME_TOKENS = ['title', 'year', 'journal', 'firstAuthor', 'author', 'citekey', 'doi', 'pmid', 'pmcid', 'date'];

export function sanitizeFilename(name, maxLength = 150) {
  // 零宽空格、软连字符、残缺的代理项看不见，Firefox 还会因此拒绝整个下载。组合 emoji 和波斯文要用的 U+200C/U+200D 留着，Firefox 下载时由 downloadFilename 去掉
  const visible = String(name || '').replace(/(?![\u200c\u200d])[\p{Cf}\p{Cs}\u007f-\u009f]/gu, '');
  const cleaned = Array.from(visible, (ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch)).join('')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  const chars = Array.from(cleaned);
  return (chars.length > maxLength ? chars.slice(0, maxLength).join('') : cleaned).replace(/[\s.]+$/, '');
}

function tokenValues(meta) {
  const first = (meta.authors && meta.authors[0] ? meta.authors[0].name : '') || meta.author || '';
  const dateStr = meta.date || new Date().toISOString().split('T')[0];
  return {
    title: meta.title || '',
    year: meta.year ? String(meta.year) : '',
    journal: meta.journal || '',
    firstAuthor: first,
    author: first,
    citekey: buildCitekey(meta),
    doi: (meta.doi || '').replace(/\//g, '_'),
    pmid: meta.pmid || '',
    pmcid: meta.pmcid || '',
    date: dateStr,
  };
}

/** 按模板生成 .md 文件名；空 token 连同紧挨着的空括号一起去掉 */
export function buildFilename(meta, template = DEFAULT_FILENAME_TEMPLATE, extension = 'md') {
  const values = tokenValues(meta || {});
  const tpl = String(template || '').trim() || DEFAULT_FILENAME_TEMPLATE;
  let name = tpl.replace(/\{(\w+)\}/g, (m, key) => (Object.prototype.hasOwnProperty.call(values, key) ? values[key] : m));
  name = name.replace(/\.md$/i, '');
  name = name.replace(/\(\s*\)|\[\s*\]/g, '').replace(/\s*[-_–]\s*$/g, '');
  name = sanitizeFilename(name);
  if (!name) name = sanitizeFilename(values.pmcid || values.pmid || values.doi || 'article');
  return `${name}.${extension}`;
}
