/**
 * Output customization helpers shared by extension exporters, options UI, and MCP server.
 * Pure ESM (no chrome.* dependency) so Node tests and MCP tools can import directly.
 */

import { DEFAULT_FILENAME_TEMPLATE, buildFilename } from './filename.js';
import { renderFrontMatter, formatExported } from './render/frontmatter.js';

export { DEFAULT_FILENAME_TEMPLATE };
export const DEFAULT_FRONT_MATTER_STYLE = 'standard'; // 'standard' | 'obsidian'
export const DEFAULT_CUSTOM_TAGS = '';

export const DEFAULT_EXPORT_OPTIONS = Object.freeze({
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
  frontMatterStyle: DEFAULT_FRONT_MATTER_STYLE,
  customTags: DEFAULT_CUSTOM_TAGS,
});

const FILENAME_TEMPLATE_MAX_LEN = 120;

/**
 * Clean a single filename segment so illegal filesystem characters cannot slip in.
 * @param {string} value
 * @param {number} [maxLen=100]
 * @returns {string}
 */
export function sanitizeFilenameSegment(value, maxLen = 100) {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex -- Strip ASCII control characters from filenames
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
}

/**
 * Normalize a user-supplied filename template.
 * @param {string} raw
 * @returns {{ template: string, error: string }}
 */
export function normalizeFilenameTemplate(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { template: DEFAULT_FILENAME_TEMPLATE, error: '' };
  if (trimmed.length > FILENAME_TEMPLATE_MAX_LEN) {
    return { template: DEFAULT_FILENAME_TEMPLATE, error: 'too_long' };
  }
  if (/[/\\]/.test(trimmed)) {
    return { template: DEFAULT_FILENAME_TEMPLATE, error: 'slash' };
  }
  return { template: trimmed, error: '' };
}

/**
 * Render an output `.md` filename from a template and article metadata.
 * Supported placeholders: {title}, {doi}, {author}, {firstAuthor}, {journal}, {year}, {date}, {pmid}, {pmcid}.
 * @param {string} template
 * @param {object} [meta]
 * @returns {string}
 */
export function renderFilename(template, meta = {}) {
  const { template: safeTemplate } = normalizeFilenameTemplate(template);
  return buildFilename(meta, safeTemplate, 'md');
}

/**
 * Normalize Front Matter style.
 * @param {string} value
 * @returns {'standard'|'obsidian'}
 */
export function normalizeFrontMatterStyle(value) {
  return value === 'obsidian' ? 'obsidian' : 'standard';
}

/**
 * Parse comma-separated custom tags into a clean deduplicated string array.
 * @param {string|string[]} raw
 * @returns {string[]}
 */
export function parseCustomTags(raw) {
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
 * Build YAML Front Matter block supporting both Standard (100% backward-compatible)
 * and Obsidian presets (with source: "journal", saved_at, tags, aliases).
 * @param {object} meta ArticleIR.meta
 * @param {object} [options]
 * @param {'standard'|'obsidian'} [options.frontMatterStyle='standard']
 * @param {string|string[]} [options.customTags='']
 * @param {string} [options.sourceRoute='jats-europepmc']
 * @param {string} [options.exported]
 * @param {string} [options.savedAt]
 * @param {string[]} [options.tags]
 * @returns {string}
 */
export function buildFrontMatter(meta = {}, options = {}) {
  const style = normalizeFrontMatterStyle(options.frontMatterStyle);
  const exported = options.exported || formatExported(options.now || new Date());
  const sourceRoute = options.sourceRoute || 'jats-europepmc';
  return renderFrontMatter(meta, {
    sourceRoute,
    exported,
    tags: options.tags,
    frontMatterStyle: style,
    customTags: options.customTags,
    savedAt: options.savedAt,
  });
}
