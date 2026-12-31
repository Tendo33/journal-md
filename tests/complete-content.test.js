/** @jest-environment jsdom */
// 公式和表格一个都不能悄悄丢：取得到的取回来，取不到的在正文里留标记、在结果里说明。
import { exportArticle } from '@core/export/pipeline';
import { parseJats } from '@core/parsers/jats';
import { renderMarkdown } from '@core/render/markdown';
import { describeResult } from '../src/utils/result-text';

const page = (s) => new DOMParser().parseFromString(s, 'text/html');
const failing = { fetchJats: async () => ({ ok: false, reason: 'http' }), now: new Date('2026-12-31T00:00:00Z') };
const lookupDoi = async () => ({ ok: false, reason: 'http' });
const NATURE = 'https://www.nature.com/articles/s41598-025-00001-1';
const nature = (body) => page(`<article><h1 class="c-article-title">T</h1><div class="main-content"><section><h2>Results</h2>${body}</section></div>
  <section data-title="References"><ul><li class="c-article-references__item"><p class="c-article-references__text" id="ref-CR1">Ref one.</p></li></ul></section></article>`);
const ELIFE = 'https://elifesciences.org/articles/95607';
const elife = (math) => page(`<main><h1 class="content-header__title">T</h1><div class="main-content-grid"><section class="article-section"><h2>Results</h2><div class="article-section__body"><p>At ${math} it fires.</p></div></section></div></main>`);
const DRAWN = '<mjx-container class="MathJax" jax="CHTML"><mjx-math><mjx-mi><mjx-c>𝑡</mjx-c></mjx-mi></mjx-math></mjx-container>';

describe('Springer / Nature: formulas MathJax has not drawn yet', () => {
  test('inline and display TeX, and Springer’s own \\varvec', async () => {
    const r = await exportArticle({ ...failing, url: NATURE, services: { lookupDoi }, doc: nature(`<p>Let <span class="mathjax-tex">\\(\\varvec{\\tau }\\in Z\\)</span> be given.</p>
      <div class="c-article-equation"><div class="c-article-equation__content"><span class="mathjax-tex">$$\\begin{aligned} u_{t} = f \\end{aligned}$$</span></div><div class="c-article-equation__number">(1)</div></div>`) });
    expect(r.markdown).toContain('Let $\\boldsymbol{\\tau }\\in Z$ be given.');
    expect(r.markdown).toContain('$$\n\\begin{aligned} u_{t} = f \\end{aligned}\n$$');
    expect(r.notices.map((n) => n.code)).toEqual(['jats_fallback']);
  });
});

describe('Springer / Nature: tables on their own pages', () => {
  const table = (n) => `<div class="c-article-table" id="table-${n}"><figure><figcaption class="c-article-table__figcaption"><b>Table ${n} Errors</b></figcaption>
    <a data-test="table-link" href="/articles/s41598-025-00001-1/tables/${n}">Full size table</a></figure></div>`;
  const tablePage = `<main><div class="c-article-table-container"><table><thead><tr><th>Method</th><th>Error</th></tr></thead><tbody><tr><td>PINN <a href="/articles/s41598-025-00001-1#ref-CR1">1</a></td>
    <td>4.96e<span class="mathjax-tex">\\(-\\)</span>3</td></tr></tbody></table><div class="c-article-table-footer"><p>Lower is better.</p></div></div></main>`;

  test('are fetched into the note, with notes, citations and formulas', async () => {
    const fetchTablePage = jest.fn(async () => ({ ok: true, html: tablePage }));
    const r = await exportArticle({ ...failing, url: NATURE, services: { lookupDoi, fetchTablePage }, doc: nature(table(1)) });
    expect(fetchTablePage).toHaveBeenCalledWith(`${NATURE}/tables/1`);
    expect(r.markdown).toContain('**Table 1** Errors');
    expect(r.markdown).toContain('| PINN [^1] | 4.96e$-3$ |');
    expect(r.markdown).toContain('> Lower is better.');
    expect(r.notices.map((n) => n.code)).not.toContain('table_missing');
  });

  test('one that cannot be fetched keeps its link and is reported', async () => {
    const fetchTablePage = async (url) => (url.endsWith('/1') ? { ok: true, html: tablePage } : { ok: false, reason: 'timeout' });
    const r = await exportArticle({ ...failing, url: NATURE, services: { lookupDoi, fetchTablePage }, doc: nature(table(1) + table(2)) });
    expect(r.markdown).toContain(`[full table](${NATURE}/tables/2)`);
    expect(r.notices).toContainEqual({ code: 'table_missing', count: 1 });
    expect(describeResult({ ...r, saved: true }, 'zh', 'download').notes.join('')).toContain('有 1 张表格没取到');
  });

  test('are not requested when the structured full text was used', async () => {
    const fetchTablePage = jest.fn();
    const xml = '<article><front><article-meta><article-id pub-id-type="doi">10.1038/s41598-025-00001-1</article-id><title-group><article-title>T</article-title></title-group></article-meta></front><body><sec><title>R</title><p>Text.</p></sec></body></article>';
    const r = await exportArticle({ url: NATURE, fetchJats: async () => ({ ok: true, xml }), services: { lookupDoi: async () => ({ ok: true, pmcid: 'PMC1' }), fetchTablePage }, doc: nature(table(1)) });
    expect(r.route).toBe('jats-europepmc');
    expect(fetchTablePage).not.toHaveBeenCalled();
  });
});

describe('formulas that are drawn without leaving their source (eLife)', () => {
  test('are read from the page the server sent', async () => {
    const fetchPageHtml = jest.fn(async () => ({ ok: true, html: elife('<math><mi>t</mi><mo>=</mo><mn>5</mn></math>').documentElement.outerHTML }));
    const r = await exportArticle({ ...failing, url: ELIFE, services: { lookupDoi, fetchPageHtml }, doc: elife(DRAWN) });
    expect(fetchPageHtml).toHaveBeenCalledWith(ELIFE);
    expect(r.markdown).toContain('At $t=5$ it fires.');
  });

  test('are marked and counted when that page is unavailable too', async () => {
    const r = await exportArticle({ ...failing, url: ELIFE, services: { lookupDoi, fetchPageHtml: async () => ({ ok: false, reason: 'http' }) }, doc: elife(DRAWN) });
    expect(r.markdown).toContain('At \\[formula missing\\] it fires.');
    expect(r.notices).toContainEqual({ code: 'formula_missing', count: 1 });
    expect(describeResult({ ...r, saved: true }, 'en', 'download').notes.join('')).toContain('Equations that couldn’t be read: 1.');
  });

  test('a page with every formula is not requested again', async () => {
    const fetchPageHtml = jest.fn();
    await exportArticle({ ...failing, url: ELIFE, services: { lookupDoi, fetchPageHtml }, doc: elife('<math><mi>t</mi></math>') });
    expect(fetchPageHtml).not.toHaveBeenCalled();
  });
});

test('the author summary follows the abstract', () => {
  const ir = parseJats(`<article><front><article-meta><title-group><article-title>T</article-title></title-group><abstract><p>Main.</p></abstract>
    <abstract abstract-type="summary"><title>Author summary</title><p>In plain words.</p></abstract><abstract abstract-type="graphical"><title>Graphical abstract</title><p>Picture.</p></abstract>
    </article-meta></front><body><sec><title>R</title><p>Text.</p></sec></body></article>`, {});
  const md = renderMarkdown(ir);
  expect(md).toContain('## Abstract\n\nMain.\n\n### Author summary\n\nIn plain words.');
  expect(md).not.toContain('Picture.');
});
