/**
 * Output customization helpers shared by extension exporters, options UI, and MCP server.
 * Pure ESM (no chrome.* dependency) so Node tests and MCP tools can import directly.
 */

import { DEFAULT_FILENAME_TEMPLATE, buildFilename } from './filename.js';
import { renderFrontMatter, formatExported } from './render/frontmatter.js';
import { SUPPORTED_SITE_IDS } from './sites/registry.js';

export { DEFAULT_FILENAME_TEMPLATE };
export const DEFAULT_FRONT_MATTER_STYLE = 'standard'; // 'standard' | 'obsidian'
export const DEFAULT_CUSTOM_TAGS = '';

export const DEFAULT_EXPORT_OPTIONS = Object.freeze({
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
  frontMatterStyle: DEFAULT_FRONT_MATTER_STYLE,
  customTags: DEFAULT_CUSTOM_TAGS,
});

export const DEFAULT_EXPORT_SETTINGS = Object.freeze({
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
  frontMatterStyle: DEFAULT_FRONT_MATTER_STYLE,
  customTags: DEFAULT_CUSTOM_TAGS,
  appendBibtex: false,
  includeImages: true,
  // 图片存到本地：null 是没选过，由保存去处决定（save-panel.js wantsImages）
  saveImages: null,
  preferJats: true,
  findOpenVersions: true,
  sites: Object.freeze(Object.fromEntries(SUPPORTED_SITE_IDS.map((id) => [id, true]))),
});

export function normalizeExportSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const sites = { ...DEFAULT_EXPORT_SETTINGS.sites };
  if (r.sites && typeof r.sites === 'object') {
    for (const id of SUPPORTED_SITE_IDS) if (typeof r.sites[id] === 'boolean') sites[id] = r.sites[id];
  }
  const tpl = typeof r.filenameTemplate === 'string' ? r.filenameTemplate.trim().slice(0, 200) : '';
  const fmStyle = r.frontMatterStyle === 'obsidian' ? 'obsidian' : DEFAULT_EXPORT_SETTINGS.frontMatterStyle;
  const customTags = typeof r.customTags === 'string' ? r.customTags.trim().slice(0, 200) : DEFAULT_EXPORT_SETTINGS.customTags;
  // 以前关过「包含图片」的人不想要图片，新开关保持关着；打开它会同时恢复 includeImages
  const saveImages = typeof r.saveImages === 'boolean' ? r.saveImages : r.includeImages === false ? false : null;
  return {
    filenameTemplate: tpl || DEFAULT_EXPORT_SETTINGS.filenameTemplate,
    frontMatterStyle: fmStyle,
    customTags,
    appendBibtex: typeof r.appendBibtex === 'boolean' ? r.appendBibtex : DEFAULT_EXPORT_SETTINGS.appendBibtex,
    includeImages: saveImages === true || r.includeImages !== false,
    saveImages,
    preferJats: typeof r.preferJats === 'boolean' ? r.preferJats : DEFAULT_EXPORT_SETTINGS.preferJats,
    findOpenVersions: typeof r.findOpenVersions === 'boolean' ? r.findOpenVersions : DEFAULT_EXPORT_SETTINGS.findOpenVersions,
    sites,
  };
}

/**
 * Estimate word count, LLM token count (~1.5 tokens/CJK char, ~1 token/4 Latin chars),
 * and reading time for a Markdown document in a single O(N) pass.
 * @param {string} markdown
 * @returns {{ chars: number, words: number, estimatedTokens: number, readingMinutes: number }}
 */
export function estimateMarkdownStats(markdown) {
  const text = String(markdown || '');
  const chars = text.length;
  if (!chars) return { chars: 0, words: 0, estimatedTokens: 0, readingMinutes: 0 };
  let cjk = 0;
  let nonCjkNonSpace = 0;
  let latinWords = 0;
  let inWord = false;
  for (let i = 0; i < chars; i += 1) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff)
      || (code >= 0x3400 && code <= 0x4dbf)
      || (code >= 0x3040 && code <= 0x30ff)
      || (code >= 0xac00 && code <= 0xd7af)
    ) {
      cjk += 1;
      inWord = false;
    } else if (code <= 32) {
      inWord = false;
    } else {
      nonCjkNonSpace += 1;
      const isAlphaNum = (code >= 48 && code <= 57)
        || (code >= 65 && code <= 90)
        || (code >= 97 && code <= 122)
        || code >= 0x00c0;
      if (isAlphaNum) {
        if (!inWord) {
          latinWords += 1;
          inWord = true;
        }
      } else {
        inWord = false;
      }
    }
  }
  const words = cjk + latinWords;
  const estimatedTokens = Math.max(1, Math.round(cjk * 1.5 + nonCjkNonSpace / 4));
  const readingMinutes = Math.max(1, Math.ceil(cjk / 400 + latinWords / 220));
  return { chars, words, estimatedTokens, readingMinutes };
}

/**
 * Format an estimated token count into a compact label (e.g. "~4.2k tokens").
 * @param {number} tokens
 * @returns {string}
 */
export function formatTokenCount(tokens) {
  const n = Number(tokens) || 0;
  if (n >= 10000) return `~${Math.round(n / 1000)}k tokens`;
  if (n >= 1000) return `~${(n / 1000).toFixed(1).replace(/\.0$/, '')}k tokens`;
  return `~${n} tokens`;
}

const FILENAME_TEMPLATE_MAX_LEN = 120;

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
