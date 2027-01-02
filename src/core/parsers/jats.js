// JATS（Europe PMC fullTextXML）→ ArticleIR。转换规则参考 litdown 的 JATS 处理思路（PRD §2.4），代码为新写。
import { createArticle, SOURCE_ROUTES, normalizeInlines, trimInlines, inlinesToPlain, sectionHasContent } from '../article-ir.js';
import { mathmlToLatex } from '../math/mathml-to-latex.js';
import { stripTexDocument } from '../math/clean-latex.js';
import { normalizeDoi } from '../ids.js';
import { classifySection } from './back-matter.js';
import { pmcAssetUrl } from '../assets.js';
import { ln, kids, child, find, findAll, attr, textOf } from './dom-utils.js';
import { completeDanglingSentence } from './dangling.js';
import { extractMeta, extractBack, extractRefList, extractFloatsGroup, sortFootnotes, dedupeBack, pruneSection, flattenSectionIr } from './jats-front-back.js';

/**
 * 图 / 表自己的图片：先找直接子元素 <graphic>，再找不在图注、公式里的 <graphic>。
 * 图注里的行内公式也带 <graphic>（PLOS 的 e018.jpg），而且排在图片前面，不能拿它当图（QA JM-M2-04）
 */
export function floatGraphic(node) {
  const direct = child(node, 'graphic');
  if (direct) return direct;
  const inAlt = kids(node, 'alternatives').map((a) => child(a, 'graphic')).find(Boolean);
  if (inAlt) return inAlt;
  return findAll(node, 'graphic').find((g) => {
    for (let p = g.parentNode; p && p !== node; p = p.parentNode) {
      if (FLOAT_GRAPHIC_SKIP.has(ln(p))) return false;
    }
    return true;
  }) || null;
}

const isOrdered = (list) => /order|alpha|roman|arabic/.test(attr(list, 'list-type'));
const BLOCK_IN_P_TAGS = new Set(['disp-formula', 'fig', 'fig-group', 'table-wrap', 'table-wrap-group', 'list', 'disp-quote', 'preformat', 'boxed-text', 'def-list', 'supplementary-material', 'statement', 'array']);
const FLOAT_GRAPHIC_SKIP = new Set(['caption', 'inline-formula', 'disp-formula', 'table-wrap-foot', 'fn', 'table', 'fig']);

/** 解析 XML 文本；格式错误时抛出 code=jats_parse 的错误 */
export function parseJatsXml(xmlText, DOMParserImpl = globalThis.DOMParser) {
  const doc = new DOMParserImpl().parseFromString(String(xmlText || ''), 'application/xml');
  const article = doc.documentElement && ln(doc.documentElement) === 'article' ? doc.documentElement : find(doc, 'article');
  if (!article || doc.getElementsByTagName('parsererror').length) {
    const e = new Error('Invalid JATS XML');
    e.code = 'jats_parse';
    throw e;
  }
  return article;
}

class JatsParser {
  constructor(article, { pmcid, url, sourceRoute, assetUrl } = {}) {
    this.article = article;
    this.ir = createArticle({ sourceRoute: sourceRoute || SOURCE_ROUTES.JATS_EUROPEPMC });
    this.ir.meta.url = url || '';
    this.pmcidHint = pmcid || '';
    // 出版商自己的 XML（Frontiers）里图片是相对文件名，交给调用方按页面上的图片解析；默认走 PMC instance 地址
    this.assetUrl = typeof assetUrl === 'function' ? assetUrl : null;
    this.figIds = new Set();
    this.tableIds = new Set();
    this.suppIds = new Set();
    this.suppHrefs = new Set();
    // 没有 id 的 fig / table-wrap / supplementary-material 会被正文和兜底扫描各遇到一次，按节点去重（QA JM-06）
    this.nodeIds = new Map();
    this.floatBoxes = new Map();
    this.placedBoxes = new Set();
    this.counter = 0;
    this.skipCitationMeta = false;
  }

  uid(prefix) {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }

  // ---------- inline ----------
  inlines(el) {
    const out = [];
    for (const node of Array.from(el.childNodes || [])) out.push(...this.inlineNode(node));
    return normalizeInlines(out);
  }

  inlineNode(node) {
    if (node.nodeType === 3) return [{ t: 'text', v: node.nodeValue }];
    if (node.nodeType !== 1) return [];
    const tag = ln(node);
    if (this.skipCitationMeta && (tag === 'pub-id' || tag === 'comment')) return [];
    switch (tag) {
    case 'italic': case 'i': case 'em':
      return [{ t: 'em', c: this.inlines(node) }];
    case 'bold': case 'b': case 'strong':
      return [{ t: 'strong', c: this.inlines(node) }];
    case 'sup':
      return [{ t: 'sup', c: this.inlines(node) }];
    case 'sub':
      return [{ t: 'sub', c: this.inlines(node) }];
    case 'underline':
      return [{ t: 'underline', c: this.inlines(node) }];
    case 'monospace': case 'code':
      return [{ t: 'code', v: node.textContent }];
    case 'break':
      return [{ t: 'br' }];
    case 'xref':
      return this.xref(node);
    case 'ext-link': case 'uri': {
      const href = attr(node, 'href') || textOf(node);
      const type = attr(node, 'ext-link-type');
      const url = type === 'doi' && !/^https?:/i.test(href) ? `https://doi.org/${normalizeDoi(href)}` : href;
      return [{ t: 'link', href: url, c: this.inlines(node) }];
    }
    case 'email':
      return [{ t: 'link', href: `mailto:${textOf(node)}`, c: [{ t: 'text', v: textOf(node) }] }];
    case 'inline-formula': case 'disp-formula':
      return [this.formula(node, false)].filter(Boolean);
    case 'math':
      return [{ t: 'math', tex: mathmlToLatex(node) }];
    case 'tex-math':
      return [{ t: 'math', tex: stripTexDocument(node.textContent) }];
    case 'inline-graphic':
      return [{ t: 'mathImage', src: this.asset(attr(node, 'href'), 'image') }];
    case 'name': case 'string-name':
      return this.nameInlines(node);
    case 'institution-wrap': case 'funding-source':
      return this.institution(node);
    case 'person-group':
      return this.personGroupInlines(node);
    case 'label':
      // <p> 里直接出现的 label 是正文的一部分，不能丢（QA JM-06 残句）；其他位置的 label 由各自的处理函数负责
      return ln(node.parentNode) === 'p' ? this.inlines(node) : [];
    case 'fn': case 'object-id': case 'alt-text': case 'target': case 'fig': case 'table-wrap':
    case 'supplementary-material': case 'boxed-text':
      return [];
    default:
      return this.inlines(node);
    }
  }

  /** 机构名和它的编号（ROR、资助方 DOI）之间没有空白：编号做成名字上的链接，「https://ror.org/021nxhr62National …」没法读 */
  institution(node) {
    const isId = (n) => ln(n) === 'institution-id' || (ln(n) === 'named-content' && attr(n, 'content-type') === 'funder-id');
    const ids = kids(node).filter(isId).map(textOf).filter(Boolean);
    const name = normalizeInlines(Array.from(node.childNodes).filter((n) => !isId(n)).flatMap((n) => this.inlineNode(n)));
    if (!ids.length) return name;
    const urls = ids.map((id) => (normalizeDoi(id) ? `https://doi.org/${normalizeDoi(id)}` : id)).filter((id) => /^https?:/i.test(id));
    if (!inlinesToPlain(name).trim()) return [{ t: 'text', v: urls[0] || ids[0] }];
    const plain = name.every((n) => n.t === 'text');
    return urls.length && plain ? [{ t: 'link', href: urls[0], c: trimInlines(name) }] : [...name, { t: 'text', v: ` ${ids.join(' ')}` }];
  }

  /** <surname>Roche</surname><given-names>D. G.</given-names> 之间常常没有空白（QA JM-05） */
  nameInlines(node) {
    const out = [];
    let prevEl = false;
    for (const n of Array.from(node.childNodes || [])) {
      if (n.nodeType === 1) {
        if (prevEl) out.push({ t: 'text', v: ' ' });
        out.push(...this.inlineNode(n));
        prevEl = true;
      } else {
        out.push(...this.inlineNode(n));
        prevEl = n.nodeType === 3 && !n.nodeValue.trim() ? prevEl : false;
      }
    }
    return out;
  }

  /** person-group 里相邻的 name 之间没有分隔符时补「, 」 */
  personGroupInlines(node) {
    const out = [];
    let prevName = false;
    let blank = null; // 两个名字之间的空白：补了逗号就不要了，不然成了「Goldway N. , Jalon I.」
    for (const n of Array.from(node.childNodes || [])) {
      if (prevName && n.nodeType === 3 && !n.nodeValue.trim()) { blank = n; continue; }
      const isName = n.nodeType === 1 && ['name', 'string-name', 'collab'].includes(ln(n));
      if (blank && !isName && !(n.nodeType === 1 && ln(n) === 'etal')) out.push(...this.inlineNode(blank));
      blank = null;
      if (isName && prevName) out.push({ t: 'text', v: ', ' });
      if (n.nodeType === 1 && ln(n) === 'etal') {
        out.push({ t: 'text', v: prevName ? ', et al.' : 'et al.' });
        prevName = false;
        continue;
      }
      out.push(...this.inlineNode(n));
      prevName = isName;
    }
    return out;
  }

  xref(node) {
    const type = attr(node, 'ref-type');
    const label = this.inlines(node);
    if (type !== 'bibr') return label;
    const rids = attr(node, 'rid').split(/\s+/).filter(Boolean);
    if (!rids.length) return label;
    return rids.map((rid, i) => ({ t: 'cite', rid, c: i === 0 ? label : [] }));
  }

  /** 公式：TeX 源码 > MathML > 图片（PRD §2.3） */
  formula(node, display) {
    const alts = child(node, 'alternatives') || node;
    const tex = child(alts, 'tex-math');
    const math = child(alts, 'math');
    const graphic = child(alts, 'graphic', 'inline-graphic');
    let latex = '';
    if (tex && tex.textContent.trim()) latex = stripTexDocument(tex.textContent);
    if (!latex && math) latex = mathmlToLatex(math);
    if (!latex && !graphic) {
      const nested = find(node, 'math');
      if (nested) latex = mathmlToLatex(nested);
    }
    if (latex) return display ? { type: 'math', tex: latex } : { t: 'math', tex: latex };
    if (graphic) {
      const src = this.asset(attr(graphic, 'href'), 'image');
      this.ir.notices.push('equation_image');
      return display ? { type: 'mathImage', src } : { t: 'mathImage', src };
    }
    return null;
  }

  asset(href, kind) {
    if (this.assetUrl) return this.assetUrl(href, kind) || '';
    return pmcAssetUrl(this.ir.meta.pmcid || this.pmcidHint, href, kind, this.pmcVersion);
  }

  // ---------- blocks ----------
  /** <p> 里可能嵌着独立公式、图、表、列表：拆成多个块 */
  paragraphBlocks(p) {
    const blocks = [];
    let buf = [];
    const flush = () => {
      const inl = trimInlines(buf);
      if (inl.length) blocks.push({ type: 'paragraph', inlines: inl });
      buf = [];
    };
    for (const node of Array.from(p.childNodes || [])) {
      const tag = node.nodeType === 1 ? ln(node) : '';
      if (BLOCK_IN_P_TAGS.has(tag)) {
        flush();
        blocks.push(...this.blockNode(node));
      } else {
        buf.push(...this.inlineNode(node));
      }
    }
    flush();
    // floats-group 里的 boxed-text 放到第一次引用它的段落后面（QA JM-06）
    if (this.floatBoxes.size > 0) {
      for (const x of findAll(p, 'xref')) {
        for (const rid of attr(x, 'rid').split(/\s+/)) {
          const box = this.floatBoxes.get(rid);
          if (box && !this.placedBoxes.has(rid)) {
            this.placedBoxes.add(rid);
            blocks.push(...this.blockNode(box));
          }
        }
      }
    }
    return blocks;
  }

  blocks(nodes) {
    const out = [];
    for (const n of nodes) out.push(...this.blockNode(n));
    return out;
  }

  blockNode(node) {
    if (node.nodeType === 3) {
      return node.nodeValue.trim() ? [{ type: 'paragraph', inlines: [{ t: 'text', v: node.nodeValue.trim() }] }] : [];
    }
    if (node.nodeType !== 1) return [];
    const tag = ln(node);
    if (this.skipCitationMeta && (tag === 'pub-id' || tag === 'comment')) return [];
    switch (tag) {
    case 'p': case 'statement-p':
      return this.paragraphBlocks(node);
    case 'list':
      return [this.list(node)];
    case 'def-list':
      return [{
        type: 'list', ordered: false,
        items: kids(node, 'def-item').map((di) => {
          const term = child(di, 'term');
          const def = child(di, 'def');
          return [{ type: 'paragraph', inlines: trimInlines([{ t: 'strong', c: term ? this.inlines(term) : [] }, { t: 'text', v: ': ' }, ...(def ? this.inlines(def) : [])]) }];
        }),
      }];
    case 'array':
      return this.array(node);
    case 'disp-formula':
      return [this.formula(node, true)].filter(Boolean);
    case 'disp-formula-group':
      return this.blocks(kids(node, 'disp-formula'));
    case 'fig':
      return this.figures(node).map((id) => ({ type: 'figure', id }));
    case 'fig-group':
      return kids(node, 'fig').flatMap((f) => this.figures(f)).map((id) => ({ type: 'figure', id }));
    case 'table-wrap':
      return [{ type: 'table', id: this.table(node) }];
    case 'table-wrap-group':
      return kids(node, 'table-wrap').map((t) => ({ type: 'table', id: this.table(t) }));
    case 'disp-quote':
      return [{ type: 'quote', blocks: this.blocks(kids(node).filter((k) => ln(k) !== 'label')) }];
    case 'statement':
      return [{ type: 'quote', blocks: this.statement(node) }];
    case 'boxed-text': {
      const inner = [];
      const cap = child(node, 'caption');
      const title = cap && child(cap, 'title');
      const label = textOf(child(node, 'label')).replace(/[.:]\s*$/, '');
      const head = trimInlines([
        ...(label ? [{ t: 'text', v: title ? `${label}. ` : label }] : []),
        ...(title ? this.inlines(title) : []),
      ]);
      if (head.length) inner.push({ type: 'paragraph', inlines: [{ t: 'strong', c: head }] });
      if (cap) for (const k of kids(cap)) if (ln(k) !== 'title') inner.push(...this.blockNode(k));
      for (const k of kids(node)) {
        if (['caption', 'label', 'object-id'].includes(ln(k))) continue;
        if (ln(k) === 'sec') inner.push(...this.flattenSection(k));
        else inner.push(...this.blockNode(k));
      }
      return [{ type: 'quote', blocks: inner }];
    }
    case 'preformat': case 'code':
      return [{ type: 'code', text: node.textContent }];
    case 'supplementary-material':
      this.supp(node);
      return [];
    case 'fn-group':
      // PubMed 把文末脚注放在正文末尾的一节里：基金、利益冲突归到各自的标题下，其余留在原处
      // eLife 在这里只列分工、不写是谁（id="con1"），没有用，不要
      return sortFootnotes(this, node, (fn) => !/^con\d+$/.test(attr(fn, 'id')));
    case 'ref-list':
      // 有的文章把参考文献放在 back 的 <sec> 里；当成文本会挤成一段、正文引用也对不上（QA JM-03）
      extractRefList(this, node);
      return [];
    case 'graphic': {
      const src = this.asset(attr(node, 'href'), 'image');
      return src ? [{ type: 'paragraph', inlines: [{ t: 'mathImage', src }] }] : [];
    }
    case 'title': case 'label': case 'sec-meta': case 'object-id': case 'alt-text':
      return [];
    case 'sec': case 'notes':
      return this.flattenSection(node);
    default: {
      const inl = trimInlines(this.inlines(node));
      return inl.length ? [{ type: 'paragraph', inlines: inl }] : [];
    }
    }
  }

  /** 段落里没有标题的小表格，多半是缩写表（MDPI）：一行一条，第一格加粗 */
  array(node) {
    const items = findAll(node, 'tr').map((tr) => {
      const [term, ...rest] = kids(tr, 'th', 'td').map((c) => trimInlines(this.cellInlines(c))).filter((c) => c.length);
      if (!term) return null;
      const tail = rest.flatMap((c, i) => [{ t: 'text', v: i ? ' · ' : ': ' }, ...c]);
      return [{ type: 'paragraph', inlines: tail.length ? [{ t: 'strong', c: term }, ...tail] : term }];
    }).filter(Boolean);
    if (items.length) return [{ type: 'list', ordered: false, items }];
    const inl = trimInlines(this.inlines(node));
    return inl.length ? [{ type: 'paragraph', inlines: inl }] : [];
  }

  /** 定理、引理、证明：「Theorem 1 (名字).」加粗，接在第一段前面 */
  statement(node) {
    const blocks = this.blocks(kids(node).filter((k) => !['label', 'title'].includes(ln(k))));
    const label = child(node, 'label');
    const title = child(node, 'title');
    const name = trimInlines([
      ...(label ? this.inlines(label) : []),
      ...(title ? [...(label ? [{ t: 'text', v: ' (' }] : []), ...this.inlines(title), ...(label ? [{ t: 'text', v: ')' }] : [])] : []),
    ]);
    const plain = inlinesToPlain(name);
    if (!plain) return blocks;
    const head = { t: 'strong', c: /[.:]$/.test(plain) ? name : [...name, { t: 'text', v: '.' }] };
    if (blocks[0] && blocks[0].type === 'paragraph') return [{ ...blocks[0], inlines: [head, { t: 'text', v: ' ' }, ...blocks[0].inlines] }, ...blocks.slice(1)];
    return [{ type: 'paragraph', inlines: [head] }, ...blocks];
  }

  /** 块级容器里出现 sec 时（如 boxed-text）把小节压平成加粗标题段 */
  flattenSection(sec) {
    return flattenSectionIr(this.section(sec));
  }

  list(node) {
    const ordered = isOrdered(node);
    const items = kids(node, 'list-item').map((li) => {
      const blocks = this.blocks(kids(li).filter((k) => ln(k) !== 'label'));
      return blocks.length ? blocks : [{ type: 'paragraph', inlines: [] }];
    });
    return { type: 'list', ordered, items };
  }

  sectionTitle(sec) {
    const title = child(sec, 'title');
    const label = child(sec, 'label');
    const inl = [];
    if (label && textOf(label)) inl.push({ t: 'text', v: `${textOf(label).replace(/\.$/, '')} ` });
    if (title) inl.push(...this.inlines(title));
    const t = trimInlines(inl);
    return t.length ? t : null;
  }

  section(sec) {
    const blocks = [];
    const children = [];
    for (const k of kids(sec)) {
      const tag = ln(k);
      // Springer 的「Declarations」里每条声明是一个 <notes>，不是 <sec>
      if (tag === 'sec' || tag === 'notes') children.push(this.section(k));
      else blocks.push(...this.blockNode(k));
    }
    const title = this.sectionTitle(sec);
    completeDanglingSentence(title, blocks);
    return { title, blocks, children, type: attr(sec, 'sec-type') };
  }

  // ---------- floats ----------
  caption(node) {
    const cap = child(node, 'caption');
    if (!cap) return [];
    const out = [];
    for (const k of kids(cap)) {
      if (ln(k) === 'title') {
        const inl = trimInlines(this.inlines(k));
        if (inl.length) out.push({ type: 'paragraph', inlines: [{ t: 'strong', c: inl }] });
      } else {
        out.push(...this.blockNode(k));
      }
    }
    // caption 里的标题和第一段合并成一段，读起来更像原文
    if (out.length > 1 && out[0].inlines && out[0].inlines.length === 1 && out[0].inlines[0].t === 'strong' && out[1].type === 'paragraph') {
      out.splice(0, 2, { type: 'paragraph', inlines: [...out[0].inlines, { t: 'text', v: ' ' }, ...out[1].inlines] });
    }
    return out;
  }

  nodeId(node, prefix) {
    if (!this.nodeIds.has(node)) this.nodeIds.set(node, attr(node, 'id') || this.uid(prefix));
    return this.nodeIds.get(node);
  }

  /** 图和它里面的附图（eLife 的 Figure 2—figure supplement 1 写在 Figure 2 的 <fig> 里面） */
  figures(node) {
    return [node, ...findAll(node, 'fig')].map((f) => this.figure(f));
  }

  figure(node) {
    const id = this.nodeId(node, 'fig');
    if (this.figIds.has(id)) return id;
    this.figIds.add(id);
    const graphic = floatGraphic(node);
    this.ir.figures.push({
      id,
      label: textOf(child(node, 'label')),
      caption: this.caption(node),
      src: graphic ? this.asset(attr(graphic, 'href'), 'image') : '',
      alt: textOf(child(node, 'alt-text')),
    });
    return id;
  }

  table(node) {
    const id = this.nodeId(node, 'table');
    if (this.tableIds.has(id)) return id;
    this.tableIds.add(id);
    // 一张表可能拆成上下几块，各有各的表头（Springer 的 CIMO 表）；套在单元格里的表不算
    const first = find(node, 'table');
    const tableEls = !first ? [] : ln(first.parentNode) === 'alternatives' ? [first] : kids(first.parentNode, 'table');
    const rows = [];
    for (const tableEl of tableEls) {
      const from = rows.length;
      for (const tr of findAll(tableEl, 'tr')) {
        const inHead = ln(tr.parentNode) === 'thead';
        rows.push({
          ...(from && rows.length === from ? { start: true } : {}),
          cells: kids(tr, 'th', 'td').map((c) => ({
            header: inHead || ln(c) === 'th',
            colspan: parseInt(attr(c, 'colspan'), 10) || 1,
            rowspan: parseInt(attr(c, 'rowspan'), 10) || 1,
            inlines: trimInlines(this.cellInlines(c)),
          })),
        });
      }
    }
    const graphic = !tableEls.length ? floatGraphic(node) : null;
    const foot = child(node, 'table-wrap-foot');
    this.ir.tables.push({
      id,
      label: textOf(child(node, 'label')),
      caption: this.caption(node),
      rows,
      foot: foot ? this.footBlocks(foot) : [],
      src: graphic ? this.asset(attr(graphic, 'href'), 'image') : '',
    });
    return id;
  }

  cellInlines(cell) {
    const out = [];
    for (const n of Array.from(cell.childNodes || [])) {
      if (n.nodeType === 1 && ln(n) === 'disp-formula') out.push(this.formula(n, false));
      else if (n.nodeType === 1 && ln(n) === 'p') {
        if (out.length) out.push({ t: 'br' });
        out.push(...this.inlines(n));
      } else if (n.nodeType === 1 && ln(n) === 'list') {
        out.push(...this.cellList(n, out.some((o) => o && (o.t !== 'text' || o.v.trim()))));
      } else out.push(...this.inlineNode(n));
    }
    return out.filter(Boolean);
  }

  /** 单元格里放不下真正的列表：一条一行，前面带「•」或序号，不然几条会连成一句 */
  cellList(list, after) {
    const ordered = isOrdered(list);
    const items = kids(list, 'list-item').map((li) => {
      const own = textOf(child(li, 'label'));
      return { own, body: trimInlines(this.cellInlines({ childNodes: kids(li).filter((k) => ln(k) !== 'label') })) };
    }).filter((it) => it.body.length);
    const plain = items.length === 1 || attr(list, 'list-type') === 'simple';
    return items.flatMap(({ own, body }, i) => {
      const mark = own || (plain ? '' : ordered ? `${i + 1}.` : '•');
      return [...(i || after ? [{ t: 'br' }] : []), ...(mark ? [{ t: 'text', v: `${mark} ` }] : []), ...body];
    });
  }

  footBlocks(foot) {
    const out = [];
    for (const k of kids(foot)) {
      if (ln(k) === 'fn-group') {
        for (const fn of kids(k, 'fn')) out.push(...this.fnBlocks(fn));
      } else if (ln(k) === 'fn') {
        out.push(...this.fnBlocks(k));
      } else {
        out.push(...this.blockNode(k));
      }
    }
    return out;
  }

  fnBlocks(fn) {
    const label = textOf(child(fn, 'label'));
    const blocks = this.blocks(kids(fn).filter((k) => ln(k) !== 'label'));
    if (label && blocks[0] && blocks[0].type === 'paragraph') {
      blocks[0] = { type: 'paragraph', inlines: [{ t: 'sup', c: [{ t: 'text', v: label }] }, { t: 'text', v: ' ' }, ...blocks[0].inlines] };
    }
    return blocks;
  }

  supp(node) {
    const id = this.nodeId(node, 'supp');
    if (this.suppIds.has(id)) return;
    this.suppIds.add(id);
    const media = find(node, 'media');
    const href = attr(node, 'href') || (media ? attr(media, 'href') : '');
    // Europe PMC 的「Associated Data」节会把同一个文件再列一次（id 不同、文件相同，QA JM-09 的 MOESM1）
    if (href) {
      if (this.suppHrefs.has(href)) return;
      this.suppHrefs.add(href);
    }
    let caption = this.caption(node);
    if (!caption.length && media) caption = this.caption(media);
    let label = textOf(child(node, 'label'));
    if (!label && caption[0] && caption[0].inlines && caption[0].inlines[0] && caption[0].inlines[0].t === 'strong') {
      label = inlinesToPlain(caption[0].inlines[0].c);
      caption = [{ ...caption[0], inlines: trimInlines(caption[0].inlines.slice(1)) }, ...caption.slice(1)].filter((b) => !b.inlines || b.inlines.length);
    }
    this.ir.supp.push({ id, label: label.replace(/[.:]\s*$/, '') || href.split('/').pop() || 'Supplementary file', caption, href: this.asset(href, 'file') });
  }

  body() {
    const body = child(this.article, 'body');
    if (!body) return;
    const loose = [];
    for (const k of kids(body)) {
      if (ln(k) === 'sec') {
        const s = this.section(k);
        const key = classifySection(inlinesToPlain(s.title || []), s.type);
        if (key) this.ir.back[key].push(...s.blocks, ...s.children.flatMap((x) => flattenSectionIr(x)));
        else {
          const pruned = pruneSection(this.ir, s);
          if (sectionHasContent(pruned)) this.ir.sections.push(pruned);
        }
      } else {
        loose.push(...this.blockNode(k));
      }
    }
    if (loose.length) this.ir.sections.unshift({ title: null, blocks: loose, children: [] });
  }

  parse() {
    const fg = child(this.article, 'floats-group');
    if (fg) for (const b of findAll(fg, 'boxed-text')) this.floatBoxes.set(attr(b, 'id') || this.uid('box'), b);
    extractMeta(this);
    this.body();
    extractBack(this);
    extractFloatsGroup(this);
    // body 里没被放进块的附件（例如 sec 内的 supplementary-material 已注册）在这里补全
    findAll(this.article, 'supplementary-material').forEach((s) => this.supp(s));
    dedupeBack(this.ir);
    this.ir.notices = [...new Set(this.ir.notices)];
    return this.ir;
  }
}

/**
 * @param {string|Element} xml fullTextXML 文本或已解析的 <article>
 * @param {{ pmcid?:string, url?:string, DOMParser?:any, sourceRoute?:string, assetUrl?:(href:string, kind:string)=>string }} [options]
 */
export function parseJats(xml, options = {}) {
  const article = typeof xml === 'string' ? parseJatsXml(xml, options.DOMParser) : xml;
  return new JatsParser(article, options).parse();
}
