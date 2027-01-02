// ArticleIR → Markdown（PRD §2.3）。JATS 和 DOM 两条路共用这一个渲染器。
import { inlinesToPlain, blocksToPlain } from '../article-ir.js';
import { renderFrontMatter, formatExported } from './frontmatter.js';
import { renderBibtex } from './bibtex.js';
import { renderInlines, escapeLineStart, texForMarkdown, unwrapFootnoteGroups, encodeLinkTarget, safeUrl } from './inline.js';
import { renderTableBody } from './table.js';
import { retractionLine } from '../retraction.js';

export const ABSTRACT_ONLY_MARKER = 'Abstract only / 仅摘要';
export const OTHER_VERSION_MARKER = 'Full text from another version / 全文来自其他版本';
const VERSION_TEXT = { submittedVersion: 'preprint', acceptedVersion: 'accepted manuscript', publishedVersion: 'published version' };

const HEADINGS = {
  abstract: 'Abstract',
  keywords: 'Keywords',
  mesh: 'MeSH terms',
  floats: 'Figures and tables',
  acknowledgements: 'Acknowledgements',
  dataAvailability: 'Data availability',
  funding: 'Funding',
  competingInterests: 'Competing interests',
  supp: 'Supplementary material',
  refs: 'References',
};

const SUPP_TITLE = /^(supplementary|supporting) (material|materials|information|data)s?$/i;

function heading(level, textMd) {
  return `${'#'.repeat(Math.min(6, Math.max(1, level)))} ${textMd}`;
}

function oneLine(md) {
  return md.replace(/\s*\n+\s*/g, ' ').trim();
}

function prefixLines(md, prefix) {
  return md.split('\n').map((l) => (l ? `${prefix}${l}` : prefix.trimEnd())).join('\n');
}

function shortCaption(label, caption) {
  const plain = blocksToPlain(caption).replace(/\s+/g, ' ').trim();
  const first = plain.split(/(?<=\.)\s/)[0] || '';
  const alt = [label, first].filter(Boolean).join(' ').replace(/[[\]]/g, '').trim();
  return alt.length > 120 ? `${alt.slice(0, 117)}…` : alt;
}

/** PLOS 把终端命令和代码排成一行一段、每段只有等宽字：连续两段以上合成一个代码块 */
function mergeCodeLines(blocks) {
  const codeLine = (b) => {
    if (b.type !== 'paragraph') return null;
    const inlines = b.inlines.filter((n) => n.t !== 'text' || n.v.trim());
    return inlines.length === 1 && inlines[0].t === 'code' ? inlines[0].v : null;
  };
  const out = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const lines = [];
    while (i + lines.length < blocks.length && codeLine(blocks[i + lines.length]) !== null) lines.push(codeLine(blocks[i + lines.length]));
    if (lines.length < 2) { out.push(blocks[i]); continue; }
    out.push({ type: 'code', text: lines.join('\n') });
    i += lines.length - 1;
  }
  return out;
}

class Renderer {
  constructor(ir, opts) {
    this.ir = ir;
    this.opts = opts;
    this.figures = new Map(ir.figures.map((f) => [f.id, f]));
    this.tables = new Map(ir.tables.map((t) => [t.id, t]));
    this.placed = new Set();
    this.refIndex = new Map();
    this.refByLabel = new Map();
    ir.refs.forEach((r, i) => {
      if (r.id) this.refIndex.set(r.id, i + 1);
      const lab = String(r.label || '').replace(/[.\s[\]]/g, '');
      if (lab && !this.refByLabel.has(lab)) this.refByLabel.set(lab, i + 1);
    });
    this.cited = new Set();
    this.ctx = {
      citeNumber: (rid) => this.refIndex.get(rid) || null,
      citeNumberByLabel: (label) => this.refByLabel.get(label) || null,
      cited: this.cited,
      asset: (src) => this.asset(src),
    };
  }

  /** 图片地址：打包 ZIP 时换成包内路径（opts.rewriteAsset），再编码括号和空白（审查 N-C） */
  asset(src) {
    const u = this.opts.rewriteAsset ? this.opts.rewriteAsset(src) || src : src;
    return safeUrl(u);
  }

  inl(inlines) {
    return renderInlines(inlines, this.ctx);
  }

  blocks(blocks) {
    return mergeCodeLines(blocks || []).map((b) => this.block(b)).filter((s) => s && s.trim()).join('\n\n');
  }

  block(b) {
    switch (b.type) {
    case 'paragraph': {
      const md = unwrapFootnoteGroups(this.inl(b.inlines).trim());
      return md.split('\n').map(escapeLineStart).join('\n');
    }
    case 'list':
      return b.items.map((item, i) => {
        const marker = b.ordered ? `${i + 1}. ` : '- ';
        const body = this.blocks(item) || '';
        const indent = ' '.repeat(marker.length);
        return marker + body.split('\n').map((l, j) => (j === 0 || !l ? l : indent + l)).join('\n');
      }).join('\n');
    case 'math': {
      const tex = texForMarkdown(b.tex);
      return tex ? `$$\n${tex}\n$$` : '';
    }
    case 'mathImage':
      return this.asset(b.src) ? `![equation](${this.asset(b.src)})\n\n*Equation shown as image (no TeX source available).*` : '';
    case 'figure':
      return this.figure(this.figures.get(b.id));
    case 'table':
      return this.table(this.tables.get(b.id));
    case 'quote':
      return prefixLines(this.blocks(b.blocks), '> ');
    case 'code':
      return `\`\`\`\n${b.text.replace(/\n+$/, '')}\n\`\`\``;
    default:
      return '';
    }
  }

  figure(f) {
    if (!f || this.placed.has(`f:${f.id}`)) return '';
    this.placed.add(`f:${f.id}`);
    const parts = [];
    if (this.opts.includeImages && this.asset(f.src)) parts.push(`![${shortCaption(f.label, f.caption) || 'Figure'}](${this.asset(f.src)})`);
    const caption = this.blocks(f.caption);
    const label = f.label ? `**${this.inl([{ t: 'text', v: f.label }])}**` : '';
    const quote = [label, caption].filter(Boolean).join(' ');
    if (quote) parts.push(prefixLines(quote, '> '));
    if (!this.opts.includeImages && f.src) parts.push('*(Figure image omitted.)*');
    return parts.join('\n\n');
  }

  table(t) {
    if (!t || this.placed.has(`t:${t.id}`)) return '';
    this.placed.add(`t:${t.id}`);
    const parts = [];
    const label = t.label ? `**${this.inl([{ t: 'text', v: t.label }])}**` : '';
    const caption = this.blocks(t.caption);
    const head = [label, caption].filter(Boolean).join(' ');
    if (head) parts.push(head);
    const body = renderTableBody(t, this.ctx);
    if (body) parts.push(body);
    else if (this.asset(t.src)) parts.push(`![${shortCaption(t.label, t.caption) || 'Table'}](${this.asset(t.src)})`);
    else if (safeUrl(t.href)) parts.push(`*Table content is on a separate page: [full table](${safeUrl(t.href)})*`);
    const foot = this.blocks(t.foot);
    if (foot) parts.push(prefixLines(foot, '> '));
    return parts.join('\n\n');
  }

  section(s, level) {
    const parts = [];
    const title = s.title && s.title.length ? this.inl(s.title).trim() : '';
    if (title) parts.push(heading(level, oneLine(title)));
    const body = this.blocks(s.blocks);
    if (body) parts.push(body);
    let hasChild = false;
    for (const c of s.children || []) {
      const child = this.section(c, title ? level + 1 : level);
      if (child) { parts.push(child); hasChild = true; }
    }
    // 只有标题、没有内容的节不输出（QA JM-06：空的「Supplementary information」）
    if (!body && !hasChild) return '';
    return parts.join('\n\n');
  }

  header() {
    const m = this.ir.meta;
    const parts = [];
    if (m.abstractOnly) {
      const link = m.fullTextUrl ? `Full text: <${m.fullTextUrl}>` : 'No full-text link was found on this page.';
      parts.push(`> **${ABSTRACT_ONLY_MARKER}** — ${link}`);
    }
    const src = m.fullTextSource;
    if (src && src.url) {
      // 全文不是本页的版本：预印本、作者接收稿可能和正式发表版本不同
      const what = src.kind === 'preprint'
        ? `${src.server === 'medrxiv' ? 'medRxiv' : 'bioRxiv'} preprint${src.version ? ` v${src.version}` : ''}${src.date ? ` (${src.date})` : ''}`
        : `PubMed Central${VERSION_TEXT[src.version] ? ` (${VERSION_TEXT[src.version]})` : ''}`;
      parts.push(`> **${OTHER_VERSION_MARKER}** — ${what}: <${src.url}>. It may differ from the published article.`);
    }
    parts.push(heading(1, oneLine(this.inl([{ t: 'text', v: m.title || 'Untitled' }]))));
    if (m.retracted) parts.push(retractionLine(m.retracted));
    if (m.authors.length) parts.push(`**Authors:** ${this.inl([{ t: 'text', v: m.authors.map((a) => a.name).join(', ') }])}`);
    const cite = [];
    if (m.journal) cite.push(`*${this.inl([{ t: 'text', v: m.journal }])}*`);
    if (m.year) cite.push(String(m.year));
    if (m.doi) cite.push(`DOI: [${this.inl([{ t: 'text', v: m.doi }])}](https://doi.org/${m.doi})`);
    if (m.pmid) cite.push(`PMID: [${m.pmid}](https://pubmed.ncbi.nlm.nih.gov/${m.pmid}/)`);
    if (m.pmcid) cite.push(`PMCID: [${m.pmcid}](https://pmc.ncbi.nlm.nih.gov/articles/${m.pmcid}/)`);
    if (cite.length) parts.push(cite.join(' · '));
    return parts.join('\n\n');
  }

  abstract() {
    const secs = this.ir.abstract || [];
    const parts = [];
    if (secs.length) {
      parts.push(heading(2, HEADINGS.abstract));
      for (const s of secs) {
        const title = s.title && s.title.length ? oneLine(this.inl(s.title)).replace(/:$/, '') : '';
        if (title) parts.push(heading(3, title));
        const body = this.blocks(s.blocks);
        if (body) parts.push(body);
      }
    }
    const m = this.ir.meta;
    if (m.keywords.length) parts.push(`**${HEADINGS.keywords}:** ${this.inl([{ t: 'text', v: m.keywords.join('; ') }])}`);
    if (m.mesh.length) parts.push(`**${HEADINGS.mesh}:** ${this.inl([{ t: 'text', v: m.mesh.join('; ') }])}`);
    return parts.join('\n\n');
  }

  backSection(key, blocksOrSections) {
    if (!blocksOrSections || !blocksOrSections.length) return '';
    const body = this.blocks(blocksOrSections);
    return body ? `${heading(2, HEADINGS[key])}\n\n${body}` : '';
  }

  supp() {
    const items = this.ir.supp;
    // 文末「Supplementary material」说明节（只有一句「见网站」）和附件列表合成一节，不出现两个同名标题
    const notes = (this.ir.back.other || []).filter((x) => SUPP_TITLE.test(inlinesToPlain(x.title || []).trim()));
    const intro = notes.map((x) => this.blocks([...x.blocks, ...(x.children || []).flatMap((c) => c.blocks)])).filter(Boolean).join('\n\n');
    if (!items.length) return intro ? `${heading(2, HEADINGS.supp)}\n\n${intro}` : '';
    const lines = items.map((s) => {
      const label = s.label || 'Supplementary file';
      const name = s.href ? `[${this.inl([{ t: 'text', v: label }])}](${encodeLinkTarget(s.href)})` : `**${this.inl([{ t: 'text', v: label }])}**`;
      const caption = oneLine(this.blocks(s.caption));
      return `- ${name}${caption ? ` — ${caption}` : ''}`;
    });
    return `${heading(2, HEADINGS.supp)}\n\n${intro ? `${intro}\n\n` : ''}${lines.join('\n')}`;
  }

  refText(r) {
    let md = oneLine(this.inl(r.text));
    // 「doi: 10.1093/x.<https://doi.org/10.1093/x>」：JATS 里同一个 DOI 写了两遍，只留链接
    if (r.doi) md = md.replace(/\bdoi:\s*([^\s<]+?)\.?\s*<(https?:\/\/doi\.org\/([^>\s]+))>/gi, (all, plain, href, doi) => (plain.replace(/\\/g, '').toLowerCase() === decodeURIComponent(doi).toLowerCase() ? href : all));
    // 文本里裸写的 DOI（Springer：「… 2881-2887. 10.1093/bioinformatics/btm453.」）换成链接，不再在末尾重复一遍
    if (r.doi && !md.toLowerCase().includes(`doi.org/${r.doi.toLowerCase()}`)) {
      const escaped = this.inl([{ t: 'text', v: r.doi }]);
      const lower = md.toLowerCase();
      let at = lower.lastIndexOf(escaped.toLowerCase());
      // 网址里的那一段（link.springer.com/articles/10.1186/…）不能动，换了网址就坏了
      while (at >= 0 && /:\/\/[^\s<>]*$/.test(md.slice(0, at))) at = at ? lower.lastIndexOf(escaped.toLowerCase(), at - 1) : -1;
      if (at >= 0) md = `${md.slice(0, at)}https://doi.org/${r.doi}${md.slice(at + escaped.length)}`;
    }
    if (r.doi && !md.toLowerCase().includes(`doi.org/${r.doi.toLowerCase()}`)) {
      md = `${md.replace(/\s*\.?$/, '.')} https://doi.org/${r.doi}`;
    } else if (!r.doi && r.pmid && !md.includes('pubmed.ncbi.nlm.nih.gov')) {
      md = `${md.replace(/\s*\.?$/, '.')} https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`;
    } else if (!r.doi && !r.pmid && r.url && !md.includes(r.url)) {
      md = `${md.replace(/\s*\.?$/, '.')} <${r.url}>`;
    }
    return md;
  }

  references() {
    const refs = this.ir.refs;
    if (!refs.length) return '';
    // 正文里没有任何引用（例如 DOM 没链上）时脚注会被大多数渲染器丢掉，改成有序列表
    if (!this.cited.size) {
      return `${heading(2, HEADINGS.refs)}\n\n${refs.map((r, i) => `${i + 1}. ${this.refText(r)}`).join('\n')}`;
    }
    return `${heading(2, HEADINGS.refs)}\n\n${refs.map((r, i) => `[^${i + 1}]: ${this.refText(r)}`).join('\n')}`;
  }

  render() {
    const ir = this.ir;
    const out = [];
    out.push(renderFrontMatter(ir.meta, {
      sourceRoute: ir.sourceRoute,
      exported: this.opts.exported,
      tags: this.opts.tags,
      frontMatterStyle: this.opts.frontMatterStyle,
      customTags: this.opts.customTags,
      savedAt: this.opts.savedAt,
    }));
    out.push(this.header());
    const abs = this.abstract();
    if (abs) out.push(abs);
    for (const s of ir.sections) {
      const md = this.section(s, 2);
      if (md) out.push(md);
    }
    // 正文里没放到位置上的图表（例如 JATS floats-group）
    const floats = [
      ...ir.figures.map((f) => this.figure(f)),
      ...ir.tables.map((t) => this.table(t)),
    ].filter(Boolean);
    if (floats.length) out.push(`${heading(2, HEADINGS.floats)}\n\n${floats.join('\n\n')}`);
    const back = ir.back;
    for (const key of ['acknowledgements', 'dataAvailability', 'funding', 'competingInterests']) {
      const md = this.backSection(key, back[key]);
      if (md) out.push(md);
    }
    for (const s of back.other || []) {
      if (SUPP_TITLE.test(inlinesToPlain(s.title || []).trim())) continue; // 并进附件一节
      const md = this.section(s, 2);
      if (md) out.push(md);
    }
    const supp = this.supp();
    if (supp) out.push(supp);
    const refs = this.references();
    if (refs) out.push(refs);
    if (this.opts.appendBibtex) {
      out.push(`${heading(2, 'BibTeX')}\n\n\`\`\`bibtex\n${renderBibtex(ir.meta)}\n\`\`\``);
    }
    return `${out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
  }
}

/**
 * @param {object} ir ArticleIR
 * @param {{ includeImages?:boolean, now?:Date, exported?:string, tags?:string[], frontMatterStyle?:'standard'|'obsidian', customTags?:string|string[], savedAt?:string }} [options]
 * @returns {string}
 */
export function renderMarkdown(ir, options = {}) {
  const opts = {
    includeImages: options.includeImages !== false,
    exported: options.exported || formatExported(options.now || new Date()),
    tags: options.tags || ['paper'],
    frontMatterStyle: options.frontMatterStyle || 'standard',
    customTags: options.customTags || '',
    appendBibtex: Boolean(options.appendBibtex),
    savedAt: options.savedAt,
    rewriteAsset: options.rewriteAsset || null,
  };
  return new Renderer(ir, opts).render();
}

export { inlinesToPlain };
