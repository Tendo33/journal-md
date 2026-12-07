// Standard BibTeX generator & Zotero-style citekey builder for Journal to Markdown.
// Pure ESM module (no chrome.* / DOM dependency) shared by Popup, Markdown renderer, and filename templates.

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'on', 'in', 'for', 'to', 'and', 'or', 'by', 'with', 'from', 'at', 'as', 'into', 'via', 'using', 'towards', 'toward',
]);

function asciiSlug(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function firstAuthorLastName(meta) {
  const first = (meta && meta.authors && meta.authors[0] && meta.authors[0].name) || (meta && meta.author) || '';
  const raw = String(first).trim();
  if (!raw) return '';
  // Handle "Surname, Given" vs "Given Surname"
  const part = raw.includes(',') ? raw.split(',')[0] : raw.split(/\s+/).pop();
  return asciiSlug(part).replace(/\s+/g, '');
}

function firstTitleKeyword(title) {
  const words = asciiSlug(title).split(/\s+/).filter(Boolean);
  const meaningful = words.find((w) => w.length >= 3 && /[a-z]/.test(w) && !STOP_WORDS.has(w));
  return meaningful || words.find((w) => /[a-z]/.test(w)) || words[0] || '';
}

/**
 * Build a Zotero / Better-BibTeX-style citekey like `li2025genomic`.
 * @param {object} meta
 * @returns {string}
 */
export function buildCitekey(meta = {}) {
  const author = firstAuthorLastName(meta);
  const year = meta && meta.year ? String(meta.year).replace(/[^0-9]/g, '').slice(0, 4) : '';
  const word = firstTitleKeyword(meta && meta.title);
  const key = `${author}${year}${word}`.slice(0, 48);
  if (key) return key;
  const fallback = asciiSlug((meta && (meta.pmcid || meta.pmid || meta.doi)) || '').replace(/\s+/g, '');
  return fallback || 'paper';
}

function bibEscape(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([{}%#&_])/g, '\\$1');
}

function formatBibAuthors(authors) {
  if (!Array.isArray(authors) || authors.length === 0) return '';
  return authors
    .map((a) => (typeof a === 'string' ? a : (a && a.name) || ''))
    .map((s) => s.trim())
    .filter(Boolean)
    .map(bibEscape)
    .join(' and ');
}

/**
 * Render a standard `@article{...}` BibTeX entry from article metadata.
 * @param {object} meta
 * @returns {string}
 */
export function renderBibtex(meta = {}) {
  const m = meta || {};
  const key = buildCitekey(m);
  const fields = [];
  if (m.title) fields.push(['title', bibEscape(m.title)]);
  const authorStr = formatBibAuthors(m.authors);
  if (authorStr) fields.push(['author', authorStr]);
  if (m.journal) fields.push(['journal', bibEscape(m.journal)]);
  if (m.year) fields.push(['year', String(m.year).trim()]);
  if (m.volume) fields.push(['volume', bibEscape(m.volume)]);
  if (m.issue) fields.push(['number', bibEscape(m.issue)]);
  if (m.pages) fields.push(['pages', bibEscape(m.pages)]);
  if (m.doi) fields.push(['doi', String(m.doi).trim()]);
  if (m.pmid) fields.push(['pmid', String(m.pmid).trim()]);
  if (m.pmcid) fields.push(['pmcid', String(m.pmcid).trim()]);
  const url = m.url || (m.doi ? `https://doi.org/${m.doi}` : '');
  if (url) fields.push(['url', String(url).trim()]);

  const body = fields.map(([k, v]) => `  ${k} = {${v}}`).join(',\n');
  return `@article{${key},\n${body}\n}`;
}
