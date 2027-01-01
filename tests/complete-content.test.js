/** @jest-environment jsdom */
// 公式和表格一个都不能悄悄丢：取得到的取回来，取不到的在正文里留标记、在结果里说明。
import { exportArticle, inspectPage } from '@core/export/pipeline';
import { fetchPlosXml } from '@/background/plos-xml';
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
    const onTables = jest.fn();
    const r = await exportArticle({ ...failing, url: NATURE, services: { lookupDoi, fetchTablePage, onTables }, doc: nature(table(1) + table(2)) });
    expect(onTables.mock.calls).toEqual([[0, 2], [1, 2], [2, 2]]);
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

describe('PLOS: the publisher’s own XML comes first', () => {
  const PLOS = 'https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1013681';
  const XML = 'https://journals.plos.org/ploscompbiol/article/file?id=10.1371/journal.pcbi.1013681&type=manuscript';
  const doc = () => page(`<head><meta name="citation_doi" content="10.1371/journal.pcbi.1013681"><meta name="citation_title" content="T"></head><body><a id="downloadXml" href="/ploscompbiol/article/file?id=10.1371/journal.pcbi.1013681&amp;type=manuscript">XML</a>
    <img src="/ploscompbiol/article/figure/image?size=inline&amp;id=10.1371/journal.pcbi.1013681.g001"><img src="/ploscompbiol/article/figure/image?size=inline&amp;id=10.1371/journal.pcbi.1013681.g002"></body>`);
  const jats = (doi) => `<article xmlns:mml="http://www.w3.org/1998/Math/MathML" xmlns:xlink="http://www.w3.org/1999/xlink"><front><article-meta><article-id pub-id-type="doi">${doi}</article-id><title-group><article-title>T</article-title></title-group></article-meta></front>
    <body><sec><title>R</title><p>Let <inline-formula><mml:math><mml:mi>x</mml:mi></mml:math></inline-formula> be.</p><fig id="g2"><label>Fig 2</label><caption><p>Two.</p></caption><graphic xlink:href="info:doi/10.1371/journal.pcbi.1013681.g002"/></fig></sec></body></article>`;

  test('a table that is only a picture is reported: its numbers are not in the text', async () => {
    const xml = jats('10.1371/journal.pcbi.1013681').replace('</sec></body>', '<table-wrap id="t1"><label>Table 1</label><caption><p>Doses</p></caption><graphic xlink:href="info:doi/10.1371/journal.pcbi.1013681.g001"/></table-wrap></sec></body>');
    const r = await exportArticle({ ...failing, url: PLOS, services: { lookupDoi, fetchSiteXml: async () => ({ ok: true, xml }) }, doc: doc() });
    expect(r.markdown).toMatch(/!\[Table 1[^\]]*\]\(/);
    expect(r).toMatchObject({ complete: false, notices: [{ code: 'table_image', count: 1 }] });
    expect(describeResult(r, 'zh').notes).toEqual(['有 1 张表格是图片，AI 只看文字会漏掉。']);
  });

  test('formulas are kept, each figure gets its own image, Europe PMC is not asked', async () => {
    const lookup = jest.fn(lookupDoi);
    const fetchSiteXml = jest.fn(async () => ({ ok: true, xml: jats('10.1371/journal.pcbi.1013681') }));
    const r = await exportArticle({ ...failing, url: PLOS, services: { lookupDoi: lookup, fetchSiteXml }, doc: doc() });
    expect(fetchSiteXml).toHaveBeenCalledWith(XML);
    expect(lookup).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, route: 'jats-plos', notices: [] });
    expect(r.markdown).toContain('Let $x$ be.');
    expect(r.markdown).toContain('id=10.1371/journal.pcbi.1013681.g002)');
  });

  test('another article’s XML, or none, falls back to Europe PMC', async () => {
    for (const got of [{ ok: true, xml: jats('10.1371/journal.pcbi.9') }, { ok: false, reason: 'timeout' }]) {
      const r = await exportArticle({ url: PLOS, fetchJats: async () => ({ ok: true, xml: jats('10.1371/journal.pcbi.1013681') }), services: { lookupDoi: async () => ({ ok: true, pmcid: 'PMC1' }), fetchSiteXml: async () => got }, doc: doc() });
      expect(r.route).toBe('jats-europepmc');
    }
  });

  test('the background only fetches PLOS article XML, and only accepts it from PLOS or its storage', async () => {
    const reply = (url, body = '<article>x</article>', status = 200) => jest.fn(async () => ({ ok: status < 400, status, url, text: async () => body }));
    const store = 'https://corpus-prod.f505aadad1e46610c8f8563037eb3c4b.r2.cloudflarestorage.com/x';
    const good = reply(store);
    await expect(fetchPlosXml(`${XML}&evil=1`, { fetchImpl: good })).resolves.toEqual({ ok: true, xml: '<article>x</article>' });
    expect(good.mock.calls[0]).toEqual([XML, expect.objectContaining({ credentials: 'omit' })]);
    for (const bad of ['https://evil.example/ploscompbiol/article/file?id=10.1371/a', 'https://journals.plos.org/x/article/file?id=10.9999/a', 'https://journals.plos.org/search?id=10.1371/a', '']) {
      const never = reply(store);
      await expect(fetchPlosXml(bad, { fetchImpl: never })).resolves.toEqual({ ok: false, reason: 'invalid_id' });
      expect(never).not.toHaveBeenCalled();
    }
    await expect(fetchPlosXml(XML, { fetchImpl: reply('https://evil.example/x') })).resolves.toMatchObject({ ok: false });
    await expect(fetchPlosXml(XML, { fetchImpl: reply(store, '<html>') })).resolves.toEqual({ ok: false, reason: 'not_available' });
    await expect(fetchPlosXml(XML, { fetchImpl: async () => { throw new TypeError('x'); } })).resolves.toEqual({ ok: false, reason: 'network' });
  });
});

describe('what the user is told', () => {
  test('nothing about Europe PMC when the page had everything; the reason stays when something is missing', async () => {
    const whole = await exportArticle({ ...failing, url: NATURE, services: { lookupDoi }, doc: nature('<p>All here.</p>') });
    expect(whole.notices).toEqual([{ code: 'jats_fallback', reason: 'http' }]);
    expect(describeResult(whole, 'zh', 'download').notes).toEqual([]);
    expect(describeResult(whole, 'zh', 'download').route).toBe('没用上免费公开版，内容来自本页，公式和表格都齐。'); // the popup had said that it would look for one
    const lost = await exportArticle({ ...failing, url: ELIFE, services: { lookupDoi }, doc: elife(DRAWN) });
    expect(describeResult(lost, 'zh', 'download').notes.join('')).toMatch(/^有 1 个公式没取到.*Europe PMC 暂时出错了。改用本页内容。$/);
  });

  test('a human check is named, in the popup and on export; an article about one is not', async () => {
    const check = () => page('<head><title>Just a moment...</title></head><body><h1>Verifying you are human</h1></body>');
    expect(inspectPage(check(), NATURE)).toMatchObject({ ok: false, error: 'verification' });
    const r = await exportArticle({ ...failing, url: NATURE, services: { lookupDoi }, doc: check() });
    expect(r).toMatchObject({ ok: false, error: 'verification' });
    expect(describeResult(r, 'zh').status).toContain('完成验证');
    const real = nature('<p>Text.</p>'); real.title = 'Human verification in online surveys';
    expect(inspectPage(real, NATURE).ok).toBe(true);
  });
});
