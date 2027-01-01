/**
 * @jest-environment jsdom
 */
// 一张表拆成上下几块、文末脚注、要点、表格里的引用：内容都要在，且只出现一次
import { parseJats } from '@core/parsers/jats';
import { parseElsevier } from '@core/parsers/elsevier';
import { HtmlConverter } from '@core/parsers/html-blocks';
import { createArticle } from '@core/article-ir';
import { renderMarkdown } from '@core/render/markdown';
import { renderTableBody } from '@core/render/table';

const article = ({ meta = '', body = '', back = '' }) => `<article><front><article-meta><title-group><article-title>Widgets</article-title></title-group>${meta}</article-meta></front><body><sec><title>Results</title><p>Text.</p></sec>${body}</body><back>${back}<ref-list><ref id="r1"><label>1</label><mixed-citation>One.</mixed-citation></ref><ref id="r2"><label>2</label><mixed-citation>Two.</mixed-citation></ref></ref-list></back></article>`;
const md = (parts) => renderMarkdown(parseJats(article(parts)), { exported: '2027-01-01T10:00+08:00' });
const table = (head, cell) => `<table><thead><tr><th>${head}</th><th>N</th></tr></thead><tbody><tr><td>${cell}</td><td>1</td></tr></tbody></table>`;
const count = (text, part) => text.split(part).length - 1;

describe('a table made of several blocks', () => {
  test('publisher XML: every block is kept, each with its own header', () => {
    const out = md({ body: `<sec><title>T</title><table-wrap id="t1"><label>Table 1</label>${table('Context', 'a')}${table('Mechanism', 'b')}</table-wrap></sec>` });
    expect(out).toContain('| Context | N |\n| --- | --- |\n| a | 1 |\n\n| Mechanism | N |\n| --- | --- |\n| b | 1 |');
  });

  test('publisher XML: two versions of one table count once', () => {
    const out = md({ body: `<sec><title>T</title><table-wrap id="t1"><alternatives>${table('A', 'a')}${table('A', 'a')}</alternatives></table-wrap></sec>` });
    expect(count(out, '| A | N |')).toBe(1);
  });

  test('web page: blocks are kept; nested and repeated tables are not parts', () => {
    const ir = createArticle();
    document.body.innerHTML = `<div id="w">${table('A', 'a')}${table('B', table('inner', 'x'))}${table('A', 'a')}</div>`;
    const conv = new HtmlConverter(ir, { baseUrl: 'https://example.org/', refIds: new Set() });
    conv.table(document.getElementById('w'));
    expect(ir.tables[0].rows.filter((r) => r.start)).toHaveLength(1);
    expect(ir.tables[0].rows).toHaveLength(4);
  });

  test('Elsevier XML: a second tgroup starts a new block', () => {
    const group = (h, c) => `<tgroup cols="1"><thead><row><entry>${h}</entry></row></thead><tbody><row><entry>${c}</entry></row></tbody></tgroup>`;
    const ir = parseElsevier(`<full-text-retrieval-response xmlns:ce="c" xmlns:ja="j"><coredata/><originalText><ja:article><ce:floats><ce:table id="t1">${group('A', 'a')}${group('B', 'b')}</ce:table></ce:floats></ja:article></originalText></full-text-retrieval-response>`, { url: 'https://example.org/' });
    expect(renderTableBody(ir.tables[0], {})).toBe('| A |\n| --- |\n| a |\n\n| B |\n| --- |\n| b |');
  });
});

describe('footnotes at the end of the body', () => {
  const notes = '<sec sec-type="fn-group"><title>Footnotes</title><fn-group><fn><p><bold>Funding:</bold> Paid by X.</p></fn><fn><p><bold>Conflicts of interest</bold> None.</p></fn><fn><p>Abbreviations: W, widget.</p></fn></fn-group></sec>';
  test('funding and interests get their headings, the rest stays', () => {
    const out = md({ body: notes });
    expect(out).toContain('## Funding\n\n**Funding:** Paid by X.');
    expect(out).toContain('## Competing interests\n\n**Conflicts of interest** None.');
    expect(out).toContain('## Footnotes\n\nAbbreviations: W, widget.');
  });
  test('a statement that is also in the front matter appears once', () => {
    const out = md({ meta: '<author-notes><fn fn-type="conflict"><p><bold>Conflicts of interest</bold> None.</p></fn></author-notes>', body: notes });
    expect(count(out, '**Conflicts of interest** None.')).toBe(1);
  });
});

test('highlights follow the abstract and never replace it', () => {
  const out = md({ meta: '<abstract abstract-type="author-highlights"><title>Highlights</title><p>Short point.</p></abstract><abstract abstract-type="structured"><p>The abstract.</p></abstract>' });
  expect(out.indexOf('Short point.')).toBeGreaterThan(out.indexOf('The abstract.'));
  expect(out).toContain('Highlights');
});

test('citations in tables lose the brackets of the original', () => {
  const cite = '[<xref ref-type="bibr" rid="r1">1</xref>, <xref ref-type="bibr" rid="r2">2</xref>]';
  const wrap = (attrs) => md({ body: `<sec><title>T</title><table-wrap id="t1"><table><tr><th>A</th><th>B</th></tr><tr><td${attrs}>x</td><td>${cite}</td></tr></table></table-wrap></sec>` });
  expect(wrap(' rowspan="2"')).toContain('<td>[1], [2]</td>');
  expect(wrap('')).toContain('| x | [^1], [^2] |');
});

test('a theorem inside a paragraph keeps its name, its list and its table', () => {
  const out = md({ body: `<sec><title>T</title><p>Before <statement><label>Theorem 1</label><title>Folding</title><p>It folds <list list-type="simple"><list-item><p>once</p></list-item></list></p><table-wrap id="t1"><label>Table 1</label>${table('A', 'a')}</table-wrap></statement> after.</p></sec>` });
  expect(out).toContain('> **Theorem 1 (Folding).** It folds');
  expect(out).toContain('> - once');
  expect(out).toContain('| A | N |');
  expect(out).toMatch(/Before\n/);
  expect(out).toMatch(/\nafter\./);
});

test('a list of roles without names (eLife) is left out', () => {
  expect(md({ body: '<sec><title>Author contributions</title><fn-group><fn id="con1"><p>Data curation.</p></fn></fn-group></sec>' })).not.toContain('Author contributions');
});

test('a book in the reference list keeps its title and publisher', () => {
  const out = md({ back: '<ref-list><ref id="b1"><label>3</label><element-citation publication-type="book"><person-group><name><surname>Awad</surname><given-names>M.</given-names></name></person-group><part-title>Learning Machines</part-title><year>2015</year><publisher-name>Springer</publisher-name><fpage>268</fpage></element-citation></ref></ref-list>' });
  expect(out).toContain('Awad M. Learning Machines. Springer. 2015:268.');
});

test('a footnote title that repeats the heading is dropped', () => {
  const out = md({ body: '<sec><title>Footnotes</title><fn-group><fn><p><bold>Competing interests</bold></p><p>None.</p></fn></fn-group></sec>' });
  expect(out).toContain('## Competing interests\n\nNone.');
});
