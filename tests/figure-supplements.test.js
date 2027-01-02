/** @jest-environment jsdom */
// eLife 的附图（Figure 2—figure supplement 1）：页面脚本把它们藏在主图后面，JATS 写在主图的 <fig> 里面，正文页的 HTML 里没有
import { exportArticle, floatKey } from '@core/export/pipeline';
import { parseJats } from '@core/parsers/jats';
import { renderMarkdown } from '@core/render/markdown';
import { describeResult, somethingMissing } from '../src/utils/result-text';

const URL_ = 'https://elifesciences.org/articles/95607';
const parse = (s) => new DOMParser().parseFromString(s, 'text/html');
const offline = { fetchJats: async () => ({ ok: false, reason: 'http' }), now: new Date('2026-12-31T00:00:00Z') };
const lookupDoi = async () => ({ ok: false, reason: 'http' });
const fig = (id, label, caption, cls = '--') => `<div id="${id}" class="asset-viewer-inline asset-viewer-inline${cls}" ${/s\d$/.test(id) ? `data-parent-asset-id="${id.replace(/s\d$/, '')}"` : ''}>
  <div class="asset-viewer-inline__header_text"><span class="asset-viewer-inline__header_text__prominent">${label}</span></div>
  <figure class="captioned-asset"><img src="https://iiif.elifesciences.org/${id}.jpg"><figcaption><div class="caption-text__body"><p>${caption}</p></div></figcaption></figure></div>`;
const extra = (n, caption, hidden = '') => fig(`fig2s${n}`, `Figure 2—figure supplement ${n}`, caption, `--supplement ${hidden}`);
const article = (after, caption = 'Main caption, all of it.') => `<main><h1 class="content-header__title">T</h1><div class="main-content-grid"><section class="article-section"><h2>Results</h2>
  <h3>Protocol</h3><a class="article-section__header_link" href="https://bio-protocol.org/x">Request a detailed protocol</a>
  <div class="article-section__body"><p>See <a href="/articles/95607/figures#fig2s1">Figure 2—figure supplement 1</a> and <a href="/articles/95607/figures#fig2s2">2</a>.</p>${fig('fig2', 'Figure 2', caption)}${after}<p>End.</p></div></section></div></main>`;
const CUT = 'Main caption … <button class="caption-text__toggle caption-text__toggle--see-more">see more</button>';
const HIDDEN = extra(1, 'First.', 'visuallyhidden') + extra(2, 'Second.', 'visuallyhidden');
const run = (html, services = {}) => exportArticle({ ...offline, url: URL_, doc: parse(html), services: { lookupDoi, ...services } });
const order = (md) => [...md.matchAll(/^> \*\*(Figure[^*]*)\*\*/gm)].map((m) => m[1]);
const ALL = ['Figure 2', 'Figure 2—figure supplement 1', 'Figure 2—figure supplement 2'];

test('figures the page keeps hidden are exported after their main figure', async () => {
  const fetchPageHtml = jest.fn();
  const r = await run(article(HIDDEN), { fetchPageHtml });
  expect(order(r.markdown)).toEqual(ALL);
  expect(r.markdown).toContain('https://iiif.elifesciences.org/fig2s1.jpg');
  expect(r.markdown).not.toContain('Request a detailed protocol');
  expect(somethingMissing(r)).toBe(false);
  expect(fetchPageHtml).not.toHaveBeenCalled();
});

test('a caption the page cut short is read in full, with the extra figures from their own page', async () => {
  const fetchFiguresPage = jest.fn(async () => ({ ok: true, html: `<main>${fig('fig2', 'Figure 2', 'x')}${extra(1, 'First, all of it.')}${extra(2, 'Second.')}</main>` }));
  const r = await run(article(HIDDEN, CUT), { fetchPageHtml: async () => ({ ok: true, html: article('') }), fetchFiguresPage });
  expect(fetchFiguresPage).toHaveBeenCalledWith(`${URL_}/figures`);
  expect(order(r.markdown)).toEqual(ALL);
  expect(r.markdown).toContain('Main caption, all of it.');
  expect(r.markdown).toContain('First, all of it.');
  expect(r.notices.map((n) => n.code)).toEqual(['jats_fallback']);
});

/** What eLife's own script does with a long caption: a button swaps the short text for the full one and back */
function captionScript(doc, full) {
  doc.addEventListener('click', ({ target }) => {
    const more = target.matches('.caption-text__toggle--see-more');
    if (!more && !target.matches('.caption-text__toggle--see-less')) return;
    target.closest('.caption-text__body').innerHTML = more ? `<p>${full}</p> <button class="caption-text__toggle caption-text__toggle--see-less">see less</button>` : `<p>${CUT}</p>`;
  });
}

test('a caption the page cut short is opened, read and closed again, without asking the site for anything', async () => {
  const doc = parse(article(HIDDEN, CUT));
  captionScript(doc, 'Main caption, all of it.');
  const before = doc.body.innerHTML;
  const fetchPageHtml = jest.fn();
  const r = await exportArticle({ ...offline, url: URL_, doc, services: { lookupDoi, fetchPageHtml } });
  expect(r.markdown).toContain('Main caption, all of it.');
  expect(r.markdown).not.toMatch(/see (more|less)/);
  expect(somethingMissing(r)).toBe(false);
  expect(fetchPageHtml).not.toHaveBeenCalled();
  expect(doc.body.innerHTML).toBe(before);
});

test('the source data under a figure is listed with its file', async () => {
  const data = '<dl><dt class="additional-asset__text" id="fig2sdata1"><h6 class="caption-text__heading">Figure 2—source data 1</h6><p class="caption-text__heading">Counts in <a href="#fig2">Figure 2</a>.</p></dt><dd><a href="https://cdn.elifesciences.org/a-fig2-data1.xlsx">https://cdn.elifesciences.org/a-fig2-data1.xlsx</a></dd></dl>';
  const r = await run(article(HIDDEN + data));
  expect(r.markdown).toContain('[Figure 2—source data 1](https://cdn.elifesciences.org/a-fig2-data1.xlsx)');
  expect(r.markdown).toContain('Counts in Figure 2.');
  expect(r.markdown.match(/source data 1/g)).toHaveLength(1);
});

test('Europe PMC is still waited for when captions had to be opened: it lists the supplementary files', async () => {
  const doc = parse(article(HIDDEN, CUT).replace('<main>', '<main><a class="doi__link" href="https://doi.org/10.7554/eLife.95607"></a>'));
  captionScript(doc, 'Main caption, all of it.');
  const waited = jest.fn(() => new Promise((resolve) => { setTimeout(() => resolve({ ok: false, reason: 'http' }), 60); }));
  const r = await exportArticle({ ...offline, url: 'https://elifesciences.org/articles/95607', doc, budgetMs: 5, services: { lookupDoi: waited } });
  expect(r.notices).not.toContainEqual({ code: 'jats_fallback', reason: 'slow' });
  expect(r.markdown).toContain('Main caption, all of it.');
});

test('a caption the reader opened stays open', async () => {
  const doc = parse(article(HIDDEN, CUT));
  captionScript(doc, 'Main caption, all of it.');
  doc.querySelector('.caption-text__toggle--see-more').click();
  const r = await exportArticle({ ...offline, url: URL_, doc, services: { lookupDoi } });
  expect(r.markdown).toContain('Main caption, all of it.');
  expect(doc.querySelector('.caption-text__toggle--see-less')).not.toBeNull();
});

test('without that page the ones on screen are kept', async () => {
  const r = await run(article(HIDDEN, CUT), { fetchPageHtml: async () => ({ ok: true, html: article('') }), fetchFiguresPage: async () => ({ ok: false, reason: 'http' }) });
  expect(order(r.markdown)).toEqual(ALL);
  expect(r.markdown).toContain('Main caption, all of it.');
  expect(somethingMissing(r)).toBe(false);
});

test.each([['a cut caption', article(HIDDEN, CUT)], ['a missing figure', article(extra(1, 'First.'))]])('%s that cannot be fetched is reported', async (_, html) => {
  const r = await run(html, { fetchPageHtml: async () => ({ ok: false, reason: 'timeout' }) });
  expect(r.notices).toContainEqual({ code: 'figure_cut' });
  expect(somethingMissing(r)).toBe(true);
  expect(describeResult({ ...r, saved: true }, 'zh', 'download').notes[0]).toContain('有些图没取全');
});

test('JATS: figures inside a figure keep their own picture and caption', () => {
  const xml = `<article xmlns:xlink="http://www.w3.org/1999/xlink"><front><article-meta><title-group><article-title>T</article-title></title-group></article-meta></front><body><sec><title>R</title><p>Text.</p>
    <fig id="f2"><label>Figure 2.</label><caption><p>Main.</p></caption><graphic xlink:href="main.jpg"/>
      <fig id="f2s1" specific-use="child-fig"><label>Figure 2—figure supplement 1.</label><caption><p>Child.</p></caption><graphic xlink:href="child.jpg"/></fig></fig></sec></body></article>`;
  const ir = parseJats(xml, { pmcid: 'PMC1' });
  expect(ir.figures.map((f) => [f.id, /(main|child)\.jpg/.exec(f.src)[1]])).toEqual([['f2', 'main'], ['f2s1', 'child']]);
  expect(renderMarkdown(ir)).toMatch(/Main\.[\s\S]*child\.jpg[\s\S]*Child\./);
});

test('an extra figure is not taken for its main figure', () => {
  expect(floatKey('Figure 2')).toBe('fig:2');
  expect(floatKey('Figure 2—figure supplement 1.')).toBe('fig:2:s1');
});

test('Frontiers: citations written as buttons or as spans both link to the reference', async () => {
  for (const tag of ['button', 'span']) {
    const doc = parse(`<main class="ArticleDetailsV4__main"><h1 class="ArticleDetailsV4__main__title">T</h1><div class="ArticleContent"><h2>Results</h2><p>Seen before (<${tag} id="B1-button" class="ArticleReference"><span id="B1a" class="ArticleReference__scrollTarget"></span>Akiki et al., 2017</${tag}>).</p></div>
      <div class="References"><ul><li id="B1" class="References__item"><div class="References__content"><p>A model.<i class="References__source">Curr. Rep.</i></p></div></li></ul></div></main>`);
    const r = await exportArticle({ ...offline, url: 'https://www.frontiersin.org/journals/neuroscience/articles/10.3389/fnins.2025.1658652/full', doc, services: { lookupDoi } });
    expect(r.markdown).toContain('(Akiki et al., 2017[^1])');
    expect(r.markdown).toContain('A model. *Curr. Rep.*');
  }
});
