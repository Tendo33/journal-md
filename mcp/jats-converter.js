/**
 * Offline JATS XML -> Markdown converter for the MCP server (`journal_convert_jats`).
 * Reuses the exact same JATS parser, Markdown renderer, and export-options modules
 * as the browser extension.
 */

import { JSDOM } from 'jsdom';
import { parseJats } from '../src/core/parsers/jats.js';
import { renderMarkdown } from '../src/core/render/markdown.js';
import { DEFAULT_FILENAME_TEMPLATE, normalizeFrontMatterStyle, renderFilename } from '../src/core/export-options.js';

let cachedDomParser = null;

function getDomParser() {
  if (typeof globalThis.DOMParser === 'function') return globalThis.DOMParser;
  if (!cachedDomParser) {
    cachedDomParser = new JSDOM('').window.DOMParser;
  }
  return cachedDomParser;
}

/**
 * Convert JATS XML string into structured Markdown with YAML Front Matter.
 * @param {{
 *   xml: string,
 *   pmcid?: string,
 *   url?: string,
 *   includeImages?: boolean,
 *   frontMatterStyle?: 'standard'|'obsidian',
 *   customTags?: string,
 *   filenameTemplate?: string
 * }} input
 */
export function convertJatsXml({
  xml,
  pmcid = '',
  url = '',
  includeImages = true,
  frontMatterStyle = 'standard',
  customTags = '',
  filenameTemplate = DEFAULT_FILENAME_TEMPLATE,
}) {
  if (!xml || typeof xml !== 'string') {
    throw new Error('xml must be a non-empty JATS XML string');
  }

  const DOMParserImpl = getDomParser();
  const ir = parseJats(xml, {
    pmcid,
    url,
    DOMParser: DOMParserImpl,
  });

  const style = normalizeFrontMatterStyle(frontMatterStyle);
  const content = renderMarkdown(ir, {
    includeImages: includeImages !== false,
    frontMatterStyle: style,
    customTags,
  });
  const filename = renderFilename(filenameTemplate, ir.meta);

  return {
    title: ir.meta.title || '',
    authors: (ir.meta.authors || []).map((a) => a.name).filter(Boolean),
    journal: ir.meta.journal || '',
    year: ir.meta.year || null,
    doi: ir.meta.doi || '',
    pmid: ir.meta.pmid || '',
    pmcid: ir.meta.pmcid || '',
    filename,
    content,
  };
}
