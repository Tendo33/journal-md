// 已撤稿的文章、网站说没有的页面：说清楚；正常文章不误报
import { exportArticle, inspectPage, isMissingPage } from '../src/core/export/pipeline';
import { jatsRetraction, findRetraction } from '../src/core/retraction';
import { lookupPmcidByDoi } from '../src/core/europepmc/client';
import { describeResult } from '../src/utils/result-text';

const NOW = new Date('2027-01-01T00:00:00Z');
const URL_ = 'https://www.nature.com/articles/s41598-026-45212-x';
const DOI = '10.1038/s41598-026-45212-x';
const page = (html) => new DOMParser().parseFromString(html, 'text/html');
const article = (title, extra = '') => page(`<title>${title}</title><meta name="citation_title" content="${title}"><meta name="citation_doi" content="${DOI}"><article>${extra}<div class="main-content"><section><h2>Intro</h2><p>Body.</p></section></div></article>`);
const run = (doc, services) => exportArticle({ doc, url: URL_, fetchJats: async () => ({ ok: false, reason: 'not_available' }), services, settings: { preferJats: Boolean(services) }, now: NOW });

test('the note says so under the title, with the notice', async () => {
  const doc = article('RETRACTED ARTICLE: A battery', '<p>This article has been <a href="https://doi.org/10.1038/s41598-026-60987-9">retracted</a></p>');
  expect(inspectPage(doc, URL_, {}).retracted).toEqual({ notice: 'https://doi.org/10.1038/s41598-026-60987-9', reason: '' });
  const r = await run(doc);
  expect(r.markdown).toMatch(/\nstatus: retracted\n/);
  expect(r.markdown).toMatch(/# RETRACTED ARTICLE: A battery\n\n> \*\*Retracted \/ 已撤稿\*\*[^\n]+<https:\/\/doi\.org\/10\.1038\/s41598-026-60987-9>\n/);
  expect(describeResult(r, 'zh').notes[0]).toMatch(/已撤稿/);
});

test('PLOS: what the editors wrote comes along', () => {
  const doc = page('<div class="amendment amendment-retraction"><div class="amendment-body"><p>The editors retract this article [1].</p></div><div class="amendment-citation"><p>(2026) Retraction: T. <a href="https://doi.org/10.1371/journal.pone.0355030">https://doi.org/10.1371/journal.pone.0355030</a></p></div></div>');
  expect(findRetraction(doc, 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.1', { title: 'T', doi: '10.1371/journal.pone.1' })).toEqual({ notice: 'https://doi.org/10.1371/journal.pone.0355030', reason: 'The editors retract this article [1].' });
});

test('only Europe PMC knows: the record is enough', async () => {
  const record = { resultList: { result: [{ doi: DOI, pmcid: 'PMC1', isOpenAccess: 'N', pubType: 'retracted publication; journal article' }] } };
  const look = await lookupPmcidByDoi(DOI, { fetchImpl: async () => ({ ok: true, json: async () => record }) });
  expect(look).toMatchObject({ ok: false, reason: 'not_available', retracted: true });
  expect((await run(article('A battery'), { lookupDoi: async () => look })).markdown).toContain('已撤稿');
});

test('JATS: the article points at its retraction', () => {
  const jats = (related) => new DOMParser().parseFromString(`<article xmlns:xlink="http://www.w3.org/1999/xlink"><front>${related}</front></article>`, 'application/xml').documentElement;
  const read = (related, title) => { const x = jats(related); return jatsRetraction(x, title, [...x.querySelectorAll('related-article')]); };
  expect(read('<related-article related-article-type="retraction-forward" xlink:href="10.1038/s41598-026-60987-9"/>')).toEqual({ notice: 'https://doi.org/10.1038/s41598-026-60987-9', reason: '' });
  expect(read('<related-article related-article-type="retracted-article" xlink:href="10.1/x"/>', 'Retraction Note: A')).toBeNull(); // 撤稿声明本身
});

test('an article about retractions, or one that cites a retracted paper, is not retracted', async () => {
  const doc = article('Why papers are retracted', '<p>We asked whether the article has been retracted.</p><ol class="references"><li>RETRACTED: A hub. <a href="https://doi.org/10.1016/j.energy.2022.123623">doi</a></li><li>This article has been retracted.</li></ol>');
  expect(inspectPage(doc, URL_, {}).retracted).toBeNull();
  expect((await run(doc, { lookupDoi: async () => ({ ok: false, reason: 'not_found' }) })).markdown).not.toMatch(/已撤稿|status:/);
});

test('the site has no such page', async () => {
  const doc = page('<title>Page Unavailable | Springer Nature Link</title><main><h1>Page not found</h1><p>Sorry</p></main>');
  expect(isMissingPage(doc)).toBe(true);
  expect(inspectPage(doc, URL_, {})).toMatchObject({ ok: false, error: 'page_missing' });
  expect(await run(doc)).toMatchObject({ ok: false, error: 'page_missing' });
  expect(isMissingPage(article('Not found: missing heritability'))).toBe(false);
});
