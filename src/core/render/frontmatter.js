// YAML front matter（PRD §2.3）。字段顺序固定；空的可选字段不输出。

const PLAIN_SAFE = /^[\p{L}\p{N}][\p{L}\p{N} .'()\-–/]*$/u;
const RESERVED = /^(true|false|yes|no|on|off|null|~|y|n)$/i;

/** YAML 标量：安全的纯文本原样输出，其余用 JSON 双引号（JSON 字符串是合法 YAML） */
export function yamlScalar(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  const s = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '""';
  if (PLAIN_SAFE.test(s) && !RESERVED.test(s) && !/^[\d.+-]/.test(s) && !/[:#]/.test(s)) return s;
  return JSON.stringify(s);
}

export function yamlList(values) {
  return `[${(values || []).map(yamlScalar).join(', ')}]`;
}

const pad = (n) => String(n).padStart(2, '0');

/** 本地时间 + 时区偏移，精确到分：2026-10-28T21:40+08:00 */
export function formatExported(date = new Date(), offsetMinutes = -date.getTimezoneOffset()) {
  const shifted = new Date(date.getTime() + offsetMinutes * 60000);
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
    + `T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

function parseTagList(raw) {
  const list = Array.isArray(raw) ? raw : String(raw ?? '').split(/[,，\n]/);
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const tag = String(item ?? '').trim().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 20) break;
  }
  return out;
}

/**
 * @param {object} meta ArticleIR.meta
 * @param {{sourceRoute:string, exported:string, tags?:string[], frontMatterStyle?:'standard'|'obsidian', customTags?:string|string[], savedAt?:string}} extra
 */
export function renderFrontMatter(meta, {
  sourceRoute,
  exported,
  tags = ['paper'],
  frontMatterStyle = 'standard',
  customTags = '',
  savedAt,
}) {
  const lines = ['---'];
  const add = (key, val) => { lines.push(`${key}: ${val}`); };
  add('title', yamlScalar(meta.title));
  if (meta.authors && meta.authors.length) add('authors', yamlList(meta.authors.map((a) => a.name)));
  if (meta.journal) add('journal', yamlScalar(meta.journal));
  if (meta.year) add('year', yamlScalar(Number(meta.year)));
  if (meta.doi) add('doi', yamlScalar(meta.doi));
  if (meta.pmid) add('pmid', JSON.stringify(String(meta.pmid)));
  if (meta.pmcid) add('pmcid', yamlScalar(meta.pmcid));
  if (meta.license) add('license', yamlScalar(meta.license));
  if (meta.url) add('url', yamlScalar(meta.url));
  add('source_route', yamlScalar(sourceRoute));
  if (meta.fullTextSource && meta.fullTextSource.url) {
    add('fulltext_source', yamlScalar(meta.fullTextSource.url));
    if (meta.fullTextSource.version) add('fulltext_version', yamlScalar(meta.fullTextSource.version));
  }
  if (meta.retracted) add('status', 'retracted');
  if (meta.abstractOnly) add('abstract_only', 'true');
  add('exported', exported);

  const extraTags = parseTagList(customTags);
  if (frontMatterStyle === 'obsidian') {
    const mergedTags = parseTagList([...(tags || ['paper']), 'journal', ...extraTags]);
    add('source', '"journal"');
    add('saved_at', JSON.stringify(savedAt || new Date().toISOString()));
    if (mergedTags.length) {
      lines.push('tags:');
      for (const tag of mergedTags) lines.push(`  - ${JSON.stringify(tag)}`);
    }
    if (meta.title) {
      lines.push('aliases:');
      lines.push(`  - ${JSON.stringify(String(meta.title).replace(/\s+/g, ' ').trim())}`);
    }
  } else {
    const mergedTags = extraTags.length ? parseTagList([...(tags || ['paper']), ...extraTags]) : tags;
    add('tags', yamlList(mergedTags));
  }

  lines.push('---');
  return lines.join('\n');
}
