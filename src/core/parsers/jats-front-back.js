// JATS 元数据（front / abstract / front-back）与文末（back / ref-list / floats-group）提取。
// 由 JatsParser 委托调用，保持 jats.js 聚焦于正文块/行内/图表树转换。
import { jatsRetraction } from '../retraction.js';
import { normalizeInlines, trimInlines, inlinesToPlain, blocksToPlain, sectionHasContent } from '../article-ir.js';
import { normalizeDoi, normalizePmcid, normalizePmid, extractYear } from '../ids.js';
import { normalizeLicense } from '../license.js';
import { classifyBackSection, classifySection, isCodeSection } from './back-matter.js';
import { ln, kids, child, find, findAll, attr, textOf } from './dom-utils.js';

const CITATION_TAGS = ['element-citation', 'mixed-citation', 'citation', 'nlm-citation'];
const SKIP_ABSTRACT_TYPES = new Set(['graphical', 'teaser', 'precis', 'editor-summary', 'web-summary', 'toc']);

function affText(aff) {
  let raw = '';
  for (let n = aff.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1) {
      if (ln(n) === 'label') continue;
      raw += n.textContent || '';
    } else if (n.nodeType === 3 || n.nodeType === 4) {
      raw += n.nodeValue || '';
    }
  }
  return raw.replace(/\s+/g, ' ').trim().replace(/^[,;\s]+/, '');
}

export function flattenSectionIr(x) {
  const out = [];
  if (x.title && x.title.length) out.push({ type: 'paragraph', inlines: [{ t: 'strong', c: x.title }] });
  out.push(...x.blocks);
  x.children.forEach((c) => out.push(...flattenSectionIr(c)));
  return out;
}

/** 把正文（含子节）里的数据可用性 / 基金 / 利益冲突 / 致谢节移到文末，并去掉空节（QA JM-06） */
export function pruneSection(ir, s) {
  const children = [];
  for (const c of s.children) {
    const key = classifySection(inlinesToPlain(c.title || []), c.type);
    if (key) ir.back[key].push(...c.blocks, ...c.children.flatMap((x) => flattenSectionIr(x)));
    else {
      const pruned = pruneSection(ir, c);
      if (sectionHasContent(pruned)) children.push(pruned);
    }
  }
  return { ...s, children };
}

function extractAbstract(parser, am) {
  const abs = kids(am, 'abstract');
  const main = abs.find((a) => !attr(a, 'abstract-type')) || abs.find((a) => ![...SKIP_ABSTRACT_TYPES, 'author-highlights'].includes(attr(a, 'abstract-type'))) || null;
  if (!main) return;
  const secs = kids(main, 'sec');
  if (secs.length) {
    for (const s of secs) {
      const sec = parser.section(s);
      parser.ir.abstract.push({ title: sec.title, blocks: [...sec.blocks, ...sec.children.flatMap((c) => parser.flattenSection(c))], children: [] });
    }
  }
  const loose = parser.blocks(kids(main).filter((k) => !['sec', 'title'].includes(ln(k))));
  if (loose.length) parser.ir.abstract.unshift({ title: null, blocks: loose, children: [] });
  // 作者写的通俗摘要（PLOS 的 Author summary、eLife 的 digest）：有自己的标题，接在摘要后面
  for (const a of abs) {
    const title = kids(a, 'title')[0];
    if (a === main || !title || SKIP_ABSTRACT_TYPES.has(attr(a, 'abstract-type')) || attr(a, 'xml:lang') !== attr(main, 'xml:lang')) continue;
    const sec = parser.section(a);
    const blocks = [...sec.blocks, ...sec.children.flatMap((c) => parser.flattenSection(c))];
    if (blocks.length) parser.ir.abstract.push({ title: sec.title, blocks, children: [] });
  }
}

const personName = (name) => [child(name, 'given-names'), child(name, 'surname')].map((n) => (n ? textOf(n) : '')).filter(Boolean).join(' ') || textOf(name);

/** 一笔资助：「资助方: 编号, 编号 (获得者)」。原文里这几样紧挨着，同一个编号还会按获得者人数重复 */
function award(parser, group) {
  const unique = (list) => [...new Set(list.filter(Boolean))].join(', ');
  const parts = kids(group);
  const of = (...tags) => parts.filter((p) => tags.includes(ln(p)));
  const people = unique(of('principal-award-recipient', 'principal-investigator').flatMap((p) => { const names = findAll(p, 'name'); return names.length ? names.map(personName) : [textOf(p)]; }));
  const known = ['funding-source', 'principal-award-recipient', 'principal-investigator'];
  const numbers = unique(parts.filter((p) => !known.includes(ln(p))).map(textOf));
  const from = of('funding-source').map((p) => trimInlines(parser.inlineNode(p))).filter((c) => inlinesToPlain(c));
  const after = [numbers && `${from.length ? ': ' : ''}${numbers}`, people && ` (${people})`].filter(Boolean).join('');
  return normalizeInlines([...from.flatMap((c, i) => (i ? [{ t: 'text', v: ', ' }, ...c] : c)), { t: 'text', v: after }]);
}

/** article-meta 里的基金、利益冲突、数据可用性 */
function extractFrontBack(parser, am) {
  const back = parser.ir.back;
  for (const fg of kids(am, 'funding-group')) {
    const stmt = findAll(fg, 'funding-statement');
    if (stmt.length) stmt.forEach((s) => back.funding.push(...parser.paragraphBlocks(s)));
    else {
      const items = kids(fg, 'award-group').map((a) => award(parser, a)).filter((a) => inlinesToPlain(a).trim()).map((inlines) => [{ type: 'paragraph', inlines }]);
      const last = back.funding.at(-1);
      if (items.length && last?.type === 'list') last.items.push(...items); // 一笔一个 funding-group：接成一个列表
      else if (items.length) back.funding.push({ type: 'list', ordered: false, items });
    }
  }
  const notes = child(am, 'author-notes');
  if (notes) {
    for (const fn of findAll(notes, 'fn')) sortFootnote(parser, fn);
  }
  for (const cm of findAll(am, 'custom-meta')) {
    const name = textOf(child(cm, 'meta-name'));
    const value = child(cm, 'meta-value');
    const key = classifyBackSection(name, '');
    if (key && value && textOf(value)) back[key].push(...parser.paragraphBlocks(value));
  }
}

export function extractMeta(parser) {
  const front = child(parser.article, 'front') || parser.article;
  const am = find(front, 'article-meta');
  const jm = find(front, 'journal-meta');
  const meta = parser.ir.meta;
  if (!am) return;

  for (const id of kids(am, 'article-id')) {
    const type = attr(id, 'pub-id-type');
    const v = textOf(id);
    if (type === 'doi') meta.doi = normalizeDoi(v);
    else if (type === 'pmid') meta.pmid = normalizePmid(v);
    else if ((type === 'pmcid' || type === 'pmc') && !meta.pmcid) meta.pmcid = normalizePmcid(v);
    else if (type === 'pmcid-ver') parser.pmcVersion = Number(/\.(\d+)$/.exec(v)?.[1]) || 1;
  }
  // 不再用请求时的 PMCID 回填：身份校验只能看 XML 自己带的 ID（审查 N-B），回填由导出流程在校验通过后做

  const titleGroup = child(am, 'title-group');
  const title = titleGroup && child(titleGroup, 'article-title');
  meta.title = title ? inlinesToPlain(parser.inlines(title)).replace(/\s+/g, ' ').trim() : '';
  const retracted = jatsRetraction(parser.article, meta.title, findAll(front, 'related-article'));
  if (retracted) meta.retracted = retracted;
  const subtitle = titleGroup && child(titleGroup, 'subtitle');
  if (subtitle && textOf(subtitle)) meta.title = `${meta.title}: ${textOf(subtitle)}`;

  const affs = new Map(findAll(front, 'aff').map((a) => [attr(a, 'id'), affText(a)]));
  for (const group of kids(am, 'contrib-group')) {
    // 编辑和审稿人另成一组，有的期刊（PeerJ）只在组上写明身份
    const helpers = /editor|review|translat/i.test(attr(group, 'content-type'));
    for (const c of kids(group, 'contrib')) {
      if (attr(c, 'contrib-type') ? attr(c, 'contrib-type') !== 'author' : helpers) continue;
      const name = child(c, 'name') || find(c, 'name');
      const collab = child(c, 'collab');
      let display = '';
      if (name) display = [textOf(child(name, 'given-names')), textOf(child(name, 'surname')), textOf(child(name, 'suffix'))].filter(Boolean).join(' ');
      else if (collab) display = textOf(collab);
      else display = textOf(find(c, 'string-name'));
      if (!display) continue;
      const affiliations = kids(c, 'xref').filter((x) => attr(x, 'ref-type') === 'aff')
        .flatMap((x) => attr(x, 'rid').split(/\s+/)).map((rid) => affs.get(rid)).filter(Boolean);
      kids(c, 'aff').forEach((a) => affiliations.push(affText(a)));
      meta.authors.push({ name: display, affiliations });
    }
  }

  if (jm) {
    const jt = find(jm, 'journal-title') || find(jm, 'abbrev-journal-title');
    meta.journal = textOf(jt);
  }

  const dates = kids(am, 'pub-date');
  const rank = (d) => {
    const t = attr(d, 'pub-type') || attr(d, 'date-type');
    return ({ epub: 0, pub: 0, ppub: 1, 'epub-ppub': 1, collection: 2 }[t] ?? 3);
  };
  const best = dates.filter((d) => child(d, 'year')).sort((a, b) => rank(a) - rank(b))[0];
  meta.year = best ? extractYear(textOf(child(best, 'year'))) : null;

  const perms = child(am, 'permissions');
  if (perms) {
    const lic = find(perms, 'license');
    const ref = find(perms, 'license_ref');
    meta.license = normalizeLicense((ref && textOf(ref)) || (lic && attr(lic, 'href')) || (lic && textOf(lic)) || '');
  }

  for (const g of kids(am, 'kwd-group')) {
    if (/abbrev/i.test(attr(g, 'kwd-group-type'))) continue;
    for (const k of kids(g, 'kwd')) {
      const v = textOf(k);
      if (v && !meta.keywords.includes(v)) meta.keywords.push(v);
    }
  }

  extractAbstract(parser, am);
  extractFrontBack(parser, am);
}

const MAX_AUTHORS = 20; // 大合作组的论文有上千个作者

/** 「Julia J」→ JJ；已经写成缩写的「DS」「J-MJ」原样留着，不能只取第一个字母 */
const initialsOf = (given) => given.split(/[\s.-]+/).filter(Boolean).map((g) => (/^\p{Lu}{2,3}$/u.test(g) ? g : [...g][0])).join('');

function elementCitation(parser, cit) {
  const names = findAll(cit, 'name', 'collab', 'string-name').filter((n) => ln(n.parentNode) !== 'name');
  const people = names.map((n) => {
    if (ln(n) === 'name') {
      return [textOf(child(n, 'surname')), initialsOf(textOf(child(n, 'given-names')))].filter(Boolean).join(' ');
    }
    return textOf(n);
  }).filter(Boolean);
  const etal = find(cit, 'etal') || people.length > MAX_AUTHORS;
  const authors = people.slice(0, MAX_AUTHORS).join(', ') + (etal ? ', et al' : '');
  const title = child(cit, 'article-title') || child(cit, 'chapter-title') || child(cit, 'part-title') || child(cit, 'data-title'); // part-title：Elsevier 的书
  const source = child(cit, 'source');
  const year = textOf(child(cit, 'year'));
  const volume = textOf(child(cit, 'volume'));
  const issue = textOf(child(cit, 'issue'));
  const fpage = textOf(child(cit, 'fpage'));
  const lpage = textOf(child(cit, 'lpage'));
  const elocation = textOf(child(cit, 'elocation-id'));
  const out = [];
  const add = (inl, sep = ' ') => { if (inl.length) { if (out.length) out.push({ t: 'text', v: sep }); out.push(...inl); } };
  if (authors) add([{ t: 'text', v: `${authors}.` }]);
  // 已经以句号结尾的（如 N. Engl. J. Med.）不再补句号
  const withStop = (inl) => (/[.?!]$/.test(inlinesToPlain(inl).trim()) ? inl : [...inl, { t: 'text', v: '.' }]);
  if (title) add(withStop(trimInlines(parser.inlines(title))));
  if (source) add(withStop(trimInlines(parser.inlines(source))));
  // 书的出版社、会议的名字
  for (const extra of [child(cit, 'conf-name'), child(cit, 'publisher-name')]) {
    if (extra && textOf(extra) && !inlinesToPlain(out).includes(textOf(extra))) add(withStop(trimInlines(parser.inlines(extra))));
  }
  let tail = year;
  if (volume) tail += `${tail ? ';' : ''}${volume}${issue ? `(${issue})` : ''}`;
  if (fpage) tail += `:${fpage}${lpage ? `-${lpage}` : ''}`;
  else if (elocation) tail += `:${elocation}`;
  if (tail) add([{ t: 'text', v: `${tail}.` }]);
  return normalizeInlines(out.map((n) => (n.t === 'text' ? { ...n, v: n.v.replace(/\.\.$/, '.') } : n)));
}

function mixedCitation(parser, cit) {
  // 有的出版商（如 Springer Nature）在 mixed-citation 里只放结构化元素、没有标点；按 element-citation 拼（QA JM-03）
  const looseText = Array.from(cit.childNodes).some((n) => n.nodeType === 3 && /[^\s]/.test(n.nodeValue));
  if (!looseText && kids(cit, 'person-group', 'article-title', 'source', 'year').length >= 2) return elementCitation(parser, cit);
  const prevSkip = parser.skipCitationMeta;
  parser.skipCitationMeta = true;
  let inl;
  try {
    inl = trimInlines(parser.inlines(cit));
  } finally {
    parser.skipCitationMeta = prevSkip;
  }
  const last = inl[inl.length - 1];
  // 去掉 pub-id 删除后留下的「doi: .」之类尾巴，但保留引文自己的句号
  if (last && last.t === 'text') last.v = last.v.replace(/[\s;,]*\b(doi:?|pmid:?|\[pubmed\]|pubmed)[\s.;,:]*$/i, '').replace(/[\s;,]+$/, '');
  // Springer Nature 的刊名和卷号之间没有空格：<italic>Science</italic><bold>181</bold>
  return trimInlines(inl).flatMap((n, i, all) => (n.t === 'strong' && all[i - 1]?.t === 'em' ? [{ t: 'text', v: ' ' }, n] : [n]));
}

export function extractRefList(parser, list) {
  for (const k of kids(list)) {
    if (ln(k) === 'ref-list') extractRefList(parser, k);
    if (ln(k) !== 'ref') continue;
    const cit = find(k, ...CITATION_TAGS);
    const ref = { id: attr(k, 'id'), label: textOf(child(k, 'label')), text: [], doi: '', pmid: '', url: '' };
    if (cit) {
      for (const pid of findAll(cit, 'pub-id')) {
        const type = attr(pid, 'pub-id-type');
        if (type === 'doi' && !ref.doi) ref.doi = normalizeDoi(textOf(pid));
        if (type === 'pmid' && !ref.pmid) ref.pmid = normalizePmid(textOf(pid));
      }
      for (const link of findAll(cit, 'ext-link', 'uri')) {
        const href = attr(link, 'href') || textOf(link);
        if (!ref.doi && (/doi\.org\//i.test(href) || attr(link, 'ext-link-type') === 'doi')) ref.doi = normalizeDoi(href);
        else if (!ref.url && /^https?:\/\//i.test(href)) ref.url = href;
      }
      ref.text = ln(cit) === 'element-citation' ? elementCitation(parser, cit) : mixedCitation(parser, cit);
    } else {
      ref.text = trimInlines(parser.inlines(k).filter((n) => n.t !== 'text' || n.v.trim() !== ref.label));
    }
    parser.ir.refs.push(ref);
  }
}

function extractBackSec(parser, node) {
  let s = parser.section(node);
  const key = classifySection(inlinesToPlain(s.title || []), attr(node, 'sec-type') || attr(node, 'notes-type'));
  if (key) {
    parser.ir.back[key].push(...s.blocks, ...s.children.flatMap((c) => flattenSectionIr(c)));
    return;
  }
  const pruned = pruneSection(parser.ir, s);
  if (sectionHasContent(pruned)) {
    s = pruned;
    if (!s.title) s.title = [{ t: 'text', v: 'Notes' }];
    parser.ir.back.other.push(s);
  }
}

/** 一条脚注：能认出是基金、利益冲突等就归到文末对应的标题下（同一段话只放一次），认不出的返回内容 */
function sortFootnote(parser, fn) {
  const key = classifyBackSection(textOf(child(fn, 'title')) || textOf(find(fn, 'bold')), attr(fn, 'fn-type'));
  const blocks = parser.blocks(kids(fn).filter((k) => !['label', 'title'].includes(ln(k))));
  if (!key) return blocks;
  // 第一段只有加粗的小标题：和归类后的标题重复，不要
  const lead = blocks.length > 1 && blocks[0].type === 'paragraph' ? blocks[0].inlines : [];
  if (lead.length === 1 && lead[0].t === 'strong' && classifyBackSection(inlinesToPlain(lead), '') === key) blocks.shift();
  if (!blocksToPlain(parser.ir.back[key]).includes(blocksToPlain(blocks))) parser.ir.back[key].push(...blocks);
  return [];
}

export const sortFootnotes = (parser, group, keep = () => true) => kids(group, 'fn').filter(keep).flatMap((fn) => sortFootnote(parser, fn));

function extractFnGroup(parser, group) {
  const misc = sortFootnotes(parser, group);
  if (misc.length) parser.ir.back.other.push({ title: [{ t: 'text', v: 'Notes' }], blocks: misc, children: [] });
}

export function extractBack(parser) {
  const back = child(parser.article, 'back');
  if (!back) return;
  for (const k of kids(back)) {
    const tag = ln(k);
    if (tag === 'ref-list') extractRefList(parser, k);
    else if (tag === 'ack') {
      const s = parser.section(k);
      parser.ir.back.acknowledgements.push(...s.blocks, ...s.children.flatMap((c) => parser.flattenSection(c)));
    }
    else if (tag === 'fn-group') extractFnGroup(parser, k);
    else if (tag === 'sec' || tag === 'notes' || tag === 'app' || tag === 'glossary') extractBackSec(parser, k);
    else if (tag === 'app-group') kids(k, 'app').forEach((a) => extractBackSec(parser, a));
    else if (tag === 'supplementary-material') parser.supp(k);
  }
}

export function extractFloatsGroup(parser) {
  const fg = child(parser.article, 'floats-group');
  if (!fg) return;
  for (const k of kids(fg)) {
    if (ln(k) === 'fig') parser.figures(k);
    else if (ln(k) === 'table-wrap') parser.table(k);
    else if (ln(k) === 'fig-group') kids(k, 'fig').forEach((f) => parser.figures(f));
    else if (ln(k) === 'supplementary-material') parser.supp(k);
  }
  // 没被正文引用到的 box：作为独立小节放在正文末尾
  for (const [rid, box] of parser.floatBoxes) {
    if (parser.placedBoxes.has(rid)) continue;
    parser.placedBoxes.add(rid);
    const label = textOf(child(box, 'label')).replace(/[.:]\s*$/, '') || 'Box';
    parser.ir.sections.push({ title: [{ t: 'text', v: label }], blocks: parser.blockNode(box), children: [] });
  }
}

const plainKey = (block) => blocksToPlain([block]).replace(/\s+/g, ' ').trim().toLowerCase();

/** 自己留着标题的「Code availability」各段：PMC 会把它们在 Data Availability Statement 里再抄一遍 */
function codeSectionKeys(sections) {
  return sections.flatMap((s) => [
    ...(isCodeSection(inlinesToPlain(s.title || [])) ? flattenSectionIr(s).map(plainKey) : []),
    ...codeSectionKeys(s.children || []),
  ]);
}

export function dedupeBack(ir) {
  for (const key of ['acknowledgements', 'dataAvailability', 'funding', 'competingInterests']) {
    const seen = new Set(key === 'dataAvailability' ? codeSectionKeys([...ir.sections, ...ir.back.other]) : []);
    ir.back[key] = ir.back[key].filter((b) => {
      const k = plainKey(b);
      if (!k) return true;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
}
