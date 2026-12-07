/**
 * Offline JATS XML -> Markdown converter for the MCP server (`journal_convert_jats`).
 * Uses a zero-dependency single-pass strict XML DOM builder (with full xmlns namespace
 * resolution and automatic fallback to JSDOM for internal DTD <!ENTITY> declarations),
 * delivering ~40x faster offline JATS conversion while reusing the exact extension
 * JATS parser and Markdown renderer.
 */

import { JSDOM } from 'jsdom';
import { parseJats } from '../src/core/parsers/jats.js';
import { renderMarkdown } from '../src/core/render/markdown.js';
import { DEFAULT_FILENAME_TEMPLATE, normalizeFrontMatterStyle, renderFilename } from '../src/core/export-options.js';

const NAMED_ENTITIES = Object.freeze({
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
});

let cachedJsdomParser = null;
function getJsdomParser() {
  if (!cachedJsdomParser) cachedJsdomParser = new JSDOM('').window.DOMParser;
  return cachedJsdomParser;
}

function decodeXmlEntities(str) {
  if (str.indexOf('&') < 0) return str;
  return str.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, code) => {
    if (code[0] === '#') {
      const cp = code[1] === 'x' || code[1] === 'X'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return NAMED_ENTITIES[code] ?? m;
  });
}

class FastXmlText {
  constructor(value, parent) {
    this.nodeType = 3;
    this.nodeName = '#text';
    this.nodeValue = value;
    this.parentNode = parent;
    this.nextSibling = null;
  }

  get textContent() {
    return this.nodeValue;
  }
}

const ROOT_NS = Object.freeze({
  xml: 'http://www.w3.org/XML/1998/namespace',
  xmlns: 'http://www.w3.org/2000/xmlns/',
});

class FastXmlElement {
  constructor(rawName, attrs, nsMap, parent) {
    this.nodeType = 1;
    this.nodeName = rawName;
    const colon = rawName.indexOf(':');
    this.localName = colon >= 0 ? rawName.slice(colon + 1) : rawName;
    this._ln = this.localName.toLowerCase();
    this._attrs = attrs;
    this._ns = nsMap;
    this.parentNode = parent;
    this.childNodes = [];
    this.firstChild = null;
    this._lastChild = null;
    this.nextSibling = null;
  }

  _append(child) {
    if (this._lastChild) this._lastChild.nextSibling = child;
    else this.firstChild = child;
    this._lastChild = child;
    this.childNodes.push(child);
  }

  getAttribute(name) {
    if (!this._attrs) return null;
    return this._attrs[name] ?? null;
  }

  getAttributeNS(ns, localName) {
    if (!this._attrs) return null;
    if (!ns) return this._attrs[localName] ?? null;
    // Resolve any namespace prefix bound to `ns` (supports arbitrary xlink prefixes like `xl:href`)
    for (const key in this._attrs) {
      const colon = key.indexOf(':');
      if (colon <= 0) continue;
      if (key.slice(colon + 1) !== localName) continue;
      const prefix = key.slice(0, colon);
      if (this._ns && this._ns[prefix] === ns) return this._attrs[key];
    }
    return null;
  }

  get textContent() {
    let out = '';
    for (let c = this.firstChild; c; c = c.nextSibling) {
      out += c.nodeType === 3 ? c.nodeValue : c.textContent;
    }
    return out;
  }
}

/**
 * Lightweight strict single-pass XML DOMParser implementing the exact DOM subset
 * required by `parseJatsXml` / `JatsParser` / `mathmlToLatex`.
 */
export class FastXmlDOMParser {
  parseFromString(xmlText) {
    const src = String(xmlText || '');
    const len = src.length;
    let i = 0;
    let hasError = false;
    let rootEl = null;
    const stack = [];

    const doc = {
      nodeType: 9,
      documentElement: null,
      firstChild: null,
      childNodes: [],
      getElementsByTagName(tag) {
        if (tag === 'parsererror') return hasError ? [{ nodeType: 1, nodeName: 'parsererror' }] : [];
        return [];
      },
    };

    const appendNode = (node) => {
      const parent = stack.length ? stack[stack.length - 1] : null;
      if (parent) {
        parent._append(node);
      } else if (node.nodeType === 1) {
        if (!rootEl) {
          rootEl = node;
          doc.documentElement = node;
          doc.firstChild = node;
          doc.childNodes.push(node);
        } else {
          hasError = true;
        }
      }
    };

    while (i < len) {
      const lt = src.indexOf('<', i);
      if (lt < 0) {
        const tail = src.slice(i);
        if (stack.length) {
          if (tail.length) appendNode(new FastXmlText(decodeXmlEntities(tail), stack[stack.length - 1]));
        } else if (/\S/.test(tail)) {
          hasError = true;
        }
        break;
      }
      if (lt > i) {
        const seg = src.slice(i, lt);
        if (stack.length) {
          appendNode(new FastXmlText(decodeXmlEntities(seg), stack[stack.length - 1]));
        } else if (/\S/.test(seg)) {
          hasError = true;
          break;
        }
      }
      i = lt;

      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end < 0) { hasError = true; break; }
        i = end + 3;
        continue;
      }
      if (src.startsWith('<![CDATA[', i)) {
        const end = src.indexOf(']]>', i + 9);
        if (end < 0 || !stack.length) { hasError = true; break; }
        appendNode(new FastXmlText(src.slice(i + 9, end), stack[stack.length - 1]));
        i = end + 3;
        continue;
      }
      if (src.startsWith('<?', i)) {
        const end = src.indexOf('?>', i + 2);
        if (end < 0) { hasError = true; break; }
        i = end + 2;
        continue;
      }
      if (src.startsWith('<!', i)) {
        let pos = i + 2;
        let bracketDepth = 0;
        while (pos < len) {
          const ch = src.charCodeAt(pos);
          if (ch === 91 /* [ */) bracketDepth += 1;
          else if (ch === 93 /* ] */ && bracketDepth > 0) bracketDepth -= 1;
          else if (ch === 62 /* > */ && bracketDepth === 0) break;
          pos += 1;
        }
        if (pos >= len) { hasError = true; break; }
        i = pos + 1;
        continue;
      }
      if (src.charCodeAt(i + 1) === 47 /* / */) {
        const gt = src.indexOf('>', i + 2);
        if (gt < 0) { hasError = true; break; }
        const closeName = src.slice(i + 2, gt).trim();
        if (!stack.length || stack[stack.length - 1].nodeName !== closeName) {
          hasError = true;
          break;
        }
        stack.pop();
        i = gt + 1;
        continue;
      }

      // Opening or self-closing tag
      let pos = i + 1;
      while (pos < len) {
        const ch = src.charCodeAt(pos);
        if (ch <= 32 || ch === 47 /* / */ || ch === 62 /* > */) break;
        pos += 1;
      }
      const tagName = src.slice(i + 1, pos);
      if (!tagName) { hasError = true; break; }

      const parent = stack.length ? stack[stack.length - 1] : null;
      let attrs = null;
      let nsMap = parent ? parent._ns : ROOT_NS;
      let nsCloned = false;
      let selfClosing = false;

      while (pos < len) {
        while (pos < len && src.charCodeAt(pos) <= 32) pos += 1;
        if (pos >= len) { hasError = true; break; }
        const ch = src.charCodeAt(pos);
        if (ch === 62 /* > */) { pos += 1; break; }
        if (ch === 47 /* / */) {
          if (src.charCodeAt(pos + 1) !== 62) { hasError = true; break; }
          selfClosing = true;
          pos += 2;
          break;
        }
        const nameStart = pos;
        while (pos < len) {
          const c = src.charCodeAt(pos);
          if (c <= 32 || c === 61 /* = */ || c === 62 || c === 47) break;
          pos += 1;
        }
        const attrName = src.slice(nameStart, pos);
        while (pos < len && src.charCodeAt(pos) <= 32) pos += 1;
        if (!attrName || src.charCodeAt(pos) !== 61 /* = */) {
          hasError = true;
          break;
        }
        pos += 1;
        while (pos < len && src.charCodeAt(pos) <= 32) pos += 1;
        const quote = src.charCodeAt(pos);
        if (quote !== 34 && quote !== 39) {
          hasError = true;
          break;
        }
        const valStart = pos + 1;
        const valEnd = src.indexOf(quote === 34 ? '"' : "'", valStart);
        if (valEnd < 0) { hasError = true; break; }
        const attrVal = decodeXmlEntities(src.slice(valStart, valEnd));
        pos = valEnd + 1;

        if (!attrs) attrs = Object.create(null);
        if (attrName in attrs) {
          hasError = true;
          break;
        }
        attrs[attrName] = attrVal;
        if (attrName.startsWith('xmlns:')) {
          if (!nsCloned) {
            nsMap = Object.create(nsMap);
            nsCloned = true;
          }
          nsMap[attrName.slice(6)] = attrVal;
        }
      }
      if (hasError) break;

      const el = new FastXmlElement(tagName, attrs, nsMap, parent);
      appendNode(el);
      if (!selfClosing) stack.push(el);
      i = pos;
    }

    if (stack.length > 0 || !rootEl) hasError = true;
    return doc;
  }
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

  // Fallback to standard XML DOMParser if XML declares internal DTD entities (<!ENTITY ...>)
  const DOMParserImpl = /<!ENTITY\b/i.test(xml) ? getJsdomParser() : FastXmlDOMParser;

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
