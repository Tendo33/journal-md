// 六个出版商站点的适配器测试。fixture 是 2026-10-30 抓取的真实页面（裁剪过，见各文件开头的注释）。
import fs from 'fs';
import path from 'path';
import { exportArticle, inspectPage, siteXmlUrl, domAssetResolver } from '@core/export/pipeline';
import { lookupPmcidByDoi, searchByDoiUrl, createDoiLookupService } from '@core/europepmc/client';

const NOW = new Date(Date.UTC(2026, 9, 30, 2, 0));
const read = (p) => fs.readFileSync(path.join(__dirname, 'fixtures', p), 'utf8');
const html = (name) => new DOMParser().parseFromString(read(`html/${name}`), 'text/html');
const noJats = jest.fn(async () => ({ ok: false, reason: 'not_available' }));
const noLookup = jest.fn(async () => ({ ok: false, reason: 'not_found' }));
const dom = (name, url, extra = {}) => exportArticle({ doc: extra.doc || html(name), url, fetchJats: noJats, services: { lookupDoi: noLookup }, now: NOW, ...extra });

beforeEach(() => jest.clearAllMocks());

describe('Springer Link / BMC (DESeq2, Genome Biology)', () => {
  const URL = 'https://link.springer.com/article/10.1186/s13059-014-0550-8';
  let r;
  beforeAll(async () => { r = await dom('springer-deseq2.html', URL); });

  test('metadata', () => {
    expect(r).toMatchObject({ ok: true, route: 'dom-springer', abstractOnly: false, meta: { doi: '10.1186/s13059-014-0550-8', license: 'CC-BY-4.0' } });
    expect(r.markdown).toContain('authors: [Michael I Love, Wolfgang Huber, Simon Anders]');
    expect(r.markdown).toContain('journal: Genome Biology');
    expect(r.markdown).toContain('year: 2014');
    expect(r.markdown).toContain('**Keywords:** Read Count; Differential Expression Analysis');
  });

  test('body sections, no site chrome', () => {
    for (const h of ['## Abstract', '## Background', '## Results and discussion', '### Model and normalization', '## Conclusions', '## Materials and methods', '## Abbreviations', '## Acknowledgements', '## Competing interests']) {
      expect(r.markdown).toContain(`\n${h}\n`);
    }
    for (const junk of ['Author information', 'Rights and permissions', 'About this article', 'Similar content being viewed', 'Full size image', 'Cite this article']) {
      expect(r.markdown).not.toContain(junk);
    }
    expect(r.markdown).toContain('- **FDR**: False discovery rate');
  });

  test('formulas: inline and display MathML → TeX', () => {
    expect(r.markdown).toContain('$\\underset{2}{\\log}q_{\\text{ij}}=\\sum_r x_{\\text{jr}}\\beta_{\\text{ir}}$');
    expect(r.markdown).toMatch(/\$\$\n\\begin\{array\}\{cc\} K_\{\\text\{ij\}\} & \\sim\\text\{NB\}/);
    expect(r.markdown.match(/^\$\$$/gm).length).toBeGreaterThanOrEqual(8);
    expect(r.markdown).toContain('*K* <sub>*ij*</sub>');
  });

  test('figures: image, label, caption; same-page figure links become text', () => {
    expect(r.markdown).toContain('![Figure 1 Shrinkage estimation of dispersion.](https://media.springernature.com/lw685/springer-static/image/art%3A10.1186%2Fs13059-014-0550-8/MediaObjects/13059_2014_Article_550_Fig1_HTML.jpg)');
    expect(r.markdown).toContain('> **Figure 1** **Shrinkage estimation of dispersion.** Plot of dispersion estimates');
    expect(r.markdown).toContain('(black dots in Figure 1)');
    expect(r.markdown).not.toContain('#Fig1)');
  });

  test('references: one footnote each, DOI as link, citations linked', () => {
    expect(r.markdown.match(/^\[\^\d+\]: /gm)).toHaveLength(66);
    expect(r.markdown).toContain('[^2]: Robinson MD, Smyth GK: Moderated statistical tests for assessing differences in tag abundance . Bioinformatics. 2007, 23: 2881-2887. https://doi.org/10.1093/bioinformatics/btm453.');
    expect(r.markdown).toContain('*edgeR* [^2],[^3] moderates');
  });

  test('supplementary file listed once with a clean label', () => {
    expect(r.markdown).toContain('- [Additional file 1: Supplementary methods, tables and figures. (PDF 1 MB)](https://media.springernature.com/original/springer-static/esm/');
  });
});

describe('Springer Link inline tables (Kraken)', () => {
  test('table caption + link to the full table page', async () => {
    const r = await dom('springer-kraken.html', 'https://link.springer.com/article/10.1186/gb-2014-15-3-r46');
    expect(r.markdown).toContain('**Table 1** **Genus-level classification accuracy for three simulated metagenomes**\n\n*Table content is on a separate page: [full table](https://link.springer.com/article/10.1186/gb-2014-15-3-r46/tables/1)*');
    expect(r.markdown).toContain('/tables/2)*');
  });
});

describe('Nature (AlphaFold)', () => {
  let r;
  beforeAll(async () => { r = await dom('nature-alphafold.html', 'https://www.nature.com/articles/s41586-021-03819-2'); });

  test('metadata and sections', () => {
    expect(r).toMatchObject({ ok: true, route: 'dom-nature', meta: { doi: '10.1038/s41586-021-03819-2', license: 'CC-BY-4.0' } });
    expect(r.markdown).toMatch(/^authors: \[John Jumper, Richard Evans, /m);
    expect(r.markdown).toContain('journal: Nature');
    for (const h of ['## Main', '## Methods', '### Inputs and data sources', '## Data availability', '## Code availability', '## Acknowledgements', '## Competing interests']) expect(r.markdown).toContain(`\n${h}\n`);
    expect(r.markdown).not.toContain('Peer review information');
    expect(r.markdown.split('\n## Data availability\n')[1].split('\n## ')[0]).not.toContain('Source code');
  });

  test('figure label and title split, 84 references with DOIs', () => {
    expect(r.markdown).toContain('> **Fig. 1** **AlphaFold produces highly accurate structures**');
    expect(r.markdown.match(/^!\[Fig\. \d/gm)).toHaveLength(5);
    expect(r.markdown.match(/^\[\^\d+\]: /gm)).toHaveLength(84);
    expect(r.markdown).toContain('[^1]: Thompson, M. C., Yeates, T. O. & Rodriguez, J. A. Advances in methods for atomic resolution macromolecular structure determination. *F1000Res*. **9**, 667 (2020). https://doi.org/10.12688/f1000research.25097.1');
    expect(r.markdown).toContain('- [Supplementary Video 1](https://media.springernature.com/');
  });
});

describe('Frontiers (Lakens 2013)', () => {
  const URL = 'https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2013.00863/full';
  const XML = read('jats/frontiers-fpsyg-2013-00863.xml');

  test('L1: same-site XML (citation_xml_url) is preferred; Europe PMC is not asked', async () => {
    const fetchSiteXml = jest.fn(async () => ({ ok: true, xml: XML }));
    const r = await exportArticle({ doc: html('frontiers-effect-sizes.html'), url: URL, fetchJats: noJats, services: { lookupDoi: noLookup, fetchSiteXml }, now: NOW });
    expect(fetchSiteXml).toHaveBeenCalledWith('https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2013.00863/xml');
    expect(noLookup).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, route: 'jats-frontiers', meta: { doi: '10.3389/fpsyg.2013.00863', license: 'CC-BY-3.0' } });
    expect(r.markdown.match(/^\$\$$/gm).length / 2).toBe(24);
    expect(r.markdown).toContain('d_s=\\frac{{\\bar{X}}_1-{\\bar{X}}_2}{\\sqrt{');
    expect(r.markdown.match(/^\[\^\d+\]: /gm)).toHaveLength(45);
    expect(r.markdown.match(/^## Supplementary material$/gm)).toHaveLength(1);
    expect(r.markdown).toContain('| **ES** | **Standardizer** | **Use** |');
  });

  test('L2 DOM: MathJax CHTML formulas, button citations, tables, references', async () => {
    const r = await dom('frontiers-effect-sizes.html', URL, { settings: { preferJats: false } });
    expect(r).toMatchObject({ ok: true, route: 'dom-frontiers' });
    expect(r.markdown).toContain('authors: [Daniel Lakens]');
    expect(r.markdown.match(/^\$\$$/gm).length / 2).toBe(24);
    expect(r.markdown).toContain('(Cohen, 1988[^7])');
    expect(r.markdown).toContain('**Table 1** **Summary of d family effect sizes, standardizers, and their recommended use**.');
    expect(r.markdown).toContain('[^1]: Aberson C. L. (2010). *Applied Power Analysis for the Behavioral Sciences*. New York, NY: Routledge.');
    expect(r.markdown.match(/^\[\^\d+\]: /gm)).toHaveLength(45);
    expect(r.markdown.match(/^## Abstract$/gm)).toHaveLength(1);
    expect(r.markdown).toContain('1\\. ESCI can be downloaded');
  });

  test('XML from another site is never used', () => {
    const doc = new DOMParser().parseFromString('<meta name="citation_xml_url" content="https://evil.example/x.xml">', 'text/html');
    expect(siteXmlUrl(doc, URL)).toBe('');
  });

  test('XML image names resolve to images on the page', () => {
    const doc = new DOMParser().parseFromString('<img src="/files/Articles/1/fpsyg-04-00863-g001.jpg">', 'text/html');
    expect(domAssetResolver(doc, URL)('fpsyg-04-00863-g001.tif', 'image')).toBe('https://www.frontiersin.org/files/Articles/1/fpsyg-04-00863-g001.jpg');
    expect(domAssetResolver(doc, URL)('fpsyg-04-00863-g002.tif', 'image')).toBe('');
  });
});

describe('MDPI (Animals 11:1300)', () => {
  let r;
  beforeAll(async () => { r = await dom('mdpi-animals-11-01300.html', 'https://www.mdpi.com/2076-2615/11/5/1300'); });

  test('metadata from citation_* tags', () => {
    expect(r).toMatchObject({ ok: true, route: 'dom-mdpi', meta: { doi: '10.3390/ani11051300', license: 'CC-BY-4.0' } });
    expect(r.markdown).toContain('**Keywords:** cat; multi-cat environment; fecal cortisol; intestinal parasites; housing conditions');
    expect(r.markdown).toMatch(/^authors: \[Xavier Blasco, Xavier Manteca, Manel López-Béjar/m);
  });

  test('sections incl. Simple Summary; funding and conflicts go to the back', () => {
    for (const h of ['## Simple Summary', '## 1. Introduction', '### 2.1. Study Population', '#### Steroid Validation Test', '## 5. Conclusions', '## Funding', '## Competing interests']) expect(r.markdown).toContain(`\n${h}\n`);
    expect(r.markdown).toContain('*Felis catus*');
  });

  test('tables come from the hidden popup container; span citations become footnotes', () => {
    expect(r.markdown).toContain('**Table 1** Prevalence of intestinal parasites detected in samples');
    expect(r.markdown).toContain('| Cat fecal samples (*n*) | *n* = 157 | *n* = 104 | *n* = 107 | *n* = 368 |');
    expect(r.markdown).toContain('has also increased [^1],[^2].');
    expect(r.markdown.match(/^\[\^\d+\]: /gm)).toHaveLength(44);
  });

  test('link buttons after a reference (Google Scholar, Scilit, Green Version) are not part of it', async () => {
    const button = (name) => ` [<a href="https://www.scilit.com/publications/1" target="_blank">${name}</a>]`;
    const page = read('html/mdpi-animals-11-01300.html').replace(/ \[<a href="[^"]*" class="google-scholar"/, (m) => `${button('Scilit')}${button('Green Version')}${m}`);
    expect(page).toContain('>Scilit</a>');
    const again = await dom('', 'https://www.mdpi.com/2076-2615/11/5/1300', { doc: new DOMParser().parseFromString(page, 'text/html') });
    expect(again.markdown).toBe(r.markdown);
  });
});

describe('MDPI captions and the figure list at the end', () => {
  const figure = (id) => `<div class="html-fig-wrap" id="${id}"><img data-large="https://www.mdpi.com/animals/g009.png"><div class="html-fig_description"><b>Figure 9.</b> Two maps. (<b>A</b>) The world. (<b>B</b>) Europe.</div></div>`;
  const page = (list) => {
    const doc = new DOMParser().parseFromString(read('html/mdpi-animals-11-01300.html'), 'text/html');
    doc.querySelector('.prose-article').insertAdjacentHTML('beforeend', `<section><h2>Extra</h2>${figure('animals-f009')}</section>${list ? `<section id="FiguresandTable" type="display-objects" style="display: none;"><h2>Figures and Table</h2>${figure('media_animals-f009')}</section>` : ''}`);
    return doc;
  };

  test('panel letters stay, and a list with a single table is left out', async () => {
    const r = await dom('', 'https://www.mdpi.com/2076-2615/11/5/1300', { doc: page(true) });
    expect(r.markdown.match(/\*\*Figure 9\*\* Two maps\. \(\*\*A\*\*\) The world\. \(\*\*B\*\*\) Europe\./g)).toHaveLength(1);
    expect(r.markdown).toBe((await dom('', 'https://www.mdpi.com/2076-2615/11/5/1300', { doc: page(false) })).markdown);
  });
});

describe('PLOS (Ioannidis 2005)', () => {
  let r;
  beforeAll(async () => { r = await dom('plos-pmed-0020124.html', 'https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.0020124'); });

  test('metadata; licence from the copyright text', () => {
    expect(r).toMatchObject({ ok: true, route: 'dom-plos', meta: { doi: '10.1371/journal.pmed.0020124', license: 'CC-BY' } });
    expect(r.markdown).toContain('journal: PLOS Medicine');
  });

  test('tables shown as images, large figure images, no correction notice or carousel', () => {
    expect(r.markdown).toContain('**Table 1** Research Findings and True Relationships\n\n![Table 1 Research Findings and True Relationships](https://journals.plos.org/plosmedicine/article/figure/image?size=large&id=10.1371/journal.pmed.0020124.t001)');
    expect(r.markdown).toContain('/article/figure/image?size=large&id=10.1371/journal.pmed.0020124.g001)');
    expect(r.markdown).not.toContain('## Figures');
    expect(r.markdown).not.toContain('## Correction');
  });

  test('data, funding and competing interests come from the box under the abstract', async () => {
    expect(r.markdown).toContain('## Competing interests\n\nThe author has declared that no competing interests exist.');
    expect(r.markdown).not.toContain('Citation:');
    const doc = new DOMParser().parseFromString(read('html/plos-pmed-0020124.html'), 'text/html');
    doc.querySelector('.articleinfo').insertAdjacentHTML('beforeend', '<p><strong>Data Availability: </strong>All data are in the paper.</p><p><strong>Funding: </strong>Grant 7.</p>');
    const { markdown } = await dom('', 'https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.0020124', { doc });
    expect(markdown).toContain('## Data availability\n\nAll data are in the paper.');
    expect(markdown).toContain('## Funding\n\nGrant 7.');
  });

  test('the text under a figure title is part of the caption', () => {
    expect(r.markdown.match(/^> .*Panels correspond to power of 0\.20, 0\.50, and 0\.80\.$/gm)).toHaveLength(2);
    expect(r.markdown).not.toContain('https://doi.org/10.1371/journal.pmed.0020124.g001');
  });

  test('citation ranges expand ([1–3] links only to ref 1 on the page)', () => {
    expect(r.markdown).toContain('studies [^1][^2][^3] to the most modern');
    expect(r.markdown.match(/^\[\^\d+\]: /gm)).toHaveLength(37);
  });
});

describe('eLife (Homo naledi)', () => {
  let r;
  beforeAll(async () => { r = await dom('elife-09560.html', 'https://elifesciences.org/articles/09560'); });

  test('metadata from Dublin Core tags only', () => {
    expect(r).toMatchObject({ ok: true, route: 'dom-elife', meta: { doi: '10.7554/eLife.09560', license: 'CC-BY-4.0' } });
    // 没有 citation_pdf_url：PDF 地址来自页面上的「Article PDF」下载链接（L3 PDF 解析用）
    expect(r.meta.pdfUrl).toMatch(/^https:\/\/elifesciences\.org\/download\/.+\/elife-09560-v1\.pdf\?/);
    expect(r.markdown).toContain('journal: eLife');
    expect(r.markdown).toMatch(/^authors: \[Lee R Berger, John Hawks, /m);
  });

  test('section headings inside toggles, figures, wide tables as HTML', () => {
    for (const h of ['## eLife digest', '## Introduction', '### Etymology', '## Differential diagnosis', '## Materials and methods', '## Acknowledgements', '## Funding']) expect(r.markdown).toContain(`\n${h}\n`);
    expect(r.markdown).toContain('![Figure 1 Dinaledi skeletal specimens.](https://iiif.elifesciences.org/lax/09560%2Felife-09560-fig1-v1.tif/full/617,/0/default.jpg)');
    expect(r.markdown).toContain('**Table 1** Cranial and mandibular measurements for *H. naledi*, early hominins, and modern humans\n\n<table>');
    expect(r.markdown).not.toContain('Author details');
  });

  test('the button for a detailed protocol under each method is not text', async () => {
    const doc = html('elife-09560.html');
    const text = doc.querySelector('#s4 .article-section__body, .article-section--js .article-section__body');
    text.insertAdjacentHTML('afterbegin', '<p><a href="https://bio-protocol.org/eLIFErap09560?item=s4-1" class="request-protocol">Request a detailed protocol</a></p>');
    expect((await dom('', 'https://elifesciences.org/articles/09560', { doc })).markdown).toBe(r.markdown);
  });

  test('collapsed sections (narrow windows, or closed by the reader) export the same Markdown', async () => {
    const doc = html('elife-09560.html');
    // eLife 折叠一节时：外层加 --collapsed，正文加 visuallyhidden
    const toggles = doc.querySelectorAll('.article-section--js');
    expect(toggles.length).toBeGreaterThan(3);
    toggles.forEach((s) => {
      s.classList.add('article-section--collapsed');
      s.querySelector(':scope > .article-section__body').classList.add('visuallyhidden');
    });
    const collapsed = await dom('', 'https://elifesciences.org/articles/09560', { doc });
    expect(collapsed.markdown).toBe(r.markdown);
  });

  test('author-year citations keep their text; references are one line', () => {
    expect(r.markdown).toContain('(Dirks et al., 2015[^17])');
    expect(r.markdown).toContain('[^1]: Alemseged Z, Spoor F, Kimbel WH, Bobe R, Geraads D, Reed D, Wynn JG (2006) A juvenile early hominin skeleton from Dikika, Ethiopia. *Nature* **443**:296–301. https://doi.org/10.1038/nature05047');
  });
});

describe('publisher pages: Europe PMC by DOI', () => {
  const URL = 'https://link.springer.com/article/10.1186/s13059-014-0550-8';
  const JATS = read('jats/europepmc-full.xml');

  test('open-access hit → Europe PMC JATS, but only when the JATS DOI matches the page', async () => {
    const lookupDoi = jest.fn(async () => ({ ok: true, pmcid: 'PMC11000001' }));
    const fetchJats = jest.fn(async () => ({ ok: true, xml: JATS }));
    const r = await exportArticle({ doc: html('springer-deseq2.html'), url: URL, fetchJats, services: { lookupDoi }, now: NOW });
    expect(lookupDoi).toHaveBeenCalledWith('10.1186/s13059-014-0550-8');
    expect(fetchJats).toHaveBeenCalledWith('PMC11000001');
    // fixture JATS is a different article → refused, page DOM used
    expect(r).toMatchObject({ ok: true, route: 'dom-springer' });
    expect(r.notices).toContainEqual({ code: 'jats_fallback', reason: 'mismatch' });
  });

  test('matching DOI → jats-europepmc with the page URL and licence kept', async () => {
    const xml = JATS.replace(/<article-id pub-id-type="doi">[^<]*</, '<article-id pub-id-type="doi">10.1186/s13059-014-0550-8<');
    const r = await exportArticle({ doc: html('springer-deseq2.html'), url: URL, fetchJats: async () => ({ ok: true, xml }), services: { lookupDoi: async () => ({ ok: true, pmcid: 'PMC11000001' }) }, now: NOW });
    expect(r).toMatchObject({ ok: true, route: 'jats-europepmc', meta: { pmcid: 'PMC11000001' } });
    expect(r.markdown).toContain(`url: "${URL}"`);
  });

  test('not open access → page DOM with a notice; preferJats off → no request at all', async () => {
    const r = await exportArticle({ doc: html('nature-alphafold.html'), url: 'https://www.nature.com/articles/s41586-021-03819-2', fetchJats: noJats, services: { lookupDoi: async () => ({ ok: false, reason: 'not_available' }) }, now: NOW });
    expect(r.route).toBe('dom-nature');
    expect(r.notices).toContainEqual({ code: 'jats_fallback', reason: 'not_available' });
    const lookupDoi = jest.fn();
    await exportArticle({ doc: html('nature-alphafold.html'), url: 'https://www.nature.com/articles/s41586-021-03819-2', fetchJats: noJats, services: { lookupDoi }, settings: { preferJats: false }, now: NOW });
    expect(lookupDoi).not.toHaveBeenCalled();
  });

  test('popup inspection offers JATS (checked on export) without any request', () => {
    const info = inspectPage(html('plos-pmed-0020124.html'), 'https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.0020124');
    expect(info).toMatchObject({ ok: true, siteId: 'plos', routes: { jats: true, dom: true } });
    expect(noLookup).not.toHaveBeenCalled();
  });
});

describe('Europe PMC search client', () => {
  const SEARCH = JSON.parse(read('json/europepmc-search-deseq2.json'));

  test('query URL carries only the DOI', () => {
    expect(searchByDoiUrl('https://doi.org/10.1186/s13059-014-0550-8')).toBe('https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI%3A%2210.1186%2Fs13059-014-0550-8%22&resultType=lite&format=json&pageSize=5');
  });

  test('OA hit → PMCID; non-OA and missing hits are distinguished', async () => {
    const res = (json) => async () => ({ ok: true, status: 200, json: async () => json });
    await expect(lookupPmcidByDoi('10.1186/s13059-014-0550-8', { fetchImpl: res(SEARCH) })).resolves.toEqual({ ok: true, pmcid: 'PMC4302049', openAccess: true });
    const closed = JSON.parse(JSON.stringify(SEARCH));
    closed.resultList.result[0].isOpenAccess = 'N';
    await expect(lookupPmcidByDoi('10.1186/s13059-014-0550-8', { fetchImpl: res(closed) })).resolves.toMatchObject({ ok: false, reason: 'not_available' });
    await expect(lookupPmcidByDoi('10.1000/other', { fetchImpl: res(SEARCH) })).resolves.toEqual({ ok: false, reason: 'not_found' });
    await expect(lookupPmcidByDoi('', { fetchImpl: res(SEARCH) })).resolves.toEqual({ ok: false, reason: 'invalid_id' });
  });

  test('cache: definite answers are cached, network errors are retried', async () => {
    const fetchImpl = jest.fn(async () => { throw new TypeError('offline'); });
    const svc = createDoiLookupService({ fetchImpl });
    await expect(svc.get('10.1000/x')).resolves.toEqual({ ok: false, reason: 'network' });
    await svc.get('10.1000/x');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const ok = jest.fn(async () => ({ ok: true, status: 200, json: async () => SEARCH }));
    const svc2 = createDoiLookupService({ fetchImpl: ok });
    await svc2.get('10.1186/S13059-014-0550-8');
    await svc2.get('10.1186/s13059-014-0550-8');
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

describe('review M-1: the licence comes only from the licence box / rel=license / metadata', () => {
  // Nature 订阅文章：去掉 Rights and permissions 里的 CC 许可，在参考文献里放一条 CC 链接
  const closed = () => {
    const doc = html('nature-alphafold.html');
    doc.querySelectorAll('#rightslink-content a, a[rel="license"]').forEach((a) => a.remove());
    const ref = doc.querySelector('.c-article-references__text');
    const cc = doc.createElement('a');
    cc.href = 'https://creativecommons.org/licenses/by/4.0/';
    cc.textContent = 'CC BY 4.0';
    ref.append(' Data licensed ', cc);
    const foot = doc.createElement('footer');
    foot.innerHTML = '<a href="https://creativecommons.org/licenses/by/4.0/">site content CC BY</a>';
    doc.body.append(foot);
    return doc;
  };

  test('a CC link in the references (or footer) does not make a subscription article OA', async () => {
    const url = 'https://www.nature.com/articles/s41586-021-03819-2';
    const info = inspectPage(closed(), url);
    expect(info.pdf).toMatchObject({ url: 'https://www.nature.com/articles/s41586-021-03819-2.pdf', openAccess: false, license: '' });
    const r = await exportArticle({ doc: closed(), url, fetchJats: noJats, services: { lookupDoi: noLookup }, now: NOW });
    expect(r.markdown).not.toMatch(/^license:/m);
  });

  test('the real licence box still counts', () => {
    expect(inspectPage(html('nature-alphafold.html'), 'https://www.nature.com/articles/s41586-021-03819-2').pdf).toMatchObject({ openAccess: true, license: 'CC-BY-4.0' });
  });

  test('MDPI: the copyright box wins over a stale dc.rights; Frontiers: copyright text', async () => {
    const m = await dom('mdpi-animals-11-01300.html', 'https://www.mdpi.com/2076-2615/11/5/1300');
    expect(m.meta.license).toBe('CC-BY-4.0');
    const f = await dom('frontiers-effect-sizes.html', 'https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2013.00863/full', { settings: { preferJats: false } });
    expect(f.meta.license).toBe('CC-BY');
  });
});

describe('QA JM-M2-02 / M2-03: MDPI after hydration (mathematics 11:2608)', () => {
  const URL = 'https://www.mdpi.com/2227-7390/11/12/2608';
  const SERVER = read('html/mdpi-mathematics-11-02608-server.html');

  test('rendered DOM with 4 <article> elements: the one holding the text is used, figures keep their images', async () => {
    const r = await dom('mdpi-mathematics-11-02608.html', URL);
    expect(r).toMatchObject({ ok: true, route: 'dom-mdpi', meta: { doi: '10.3390/math11122608' } });
    expect(r.markdown.match(/^!\[Figure \d/gm)).toHaveLength(8);
    expect(r.markdown).toContain('![Figure 1 The flow chart of the joint maintenance strategy.](https://mdpi-res.com/mathematics/mathematics-11-02608/article_deploy/html/images/mathematics-11-02608-g001.png)');
    expect(r.markdown).not.toContain('## Figures and tables');
  });

  test('server HTML (same-origin re-read) restores the MathJax-lazy formulas', async () => {
    const fetchPageHtml = jest.fn(async () => ({ ok: true, html: SERVER }));
    const r = await exportArticle({ doc: html('mdpi-mathematics-11-02608.html'), url: `${URL}#sec1`, fetchJats: noJats, services: { lookupDoi: noLookup, fetchPageHtml }, now: NOW });
    expect(fetchPageHtml).toHaveBeenCalledWith(URL);
    expect(r.ok).toBe(true);
    expect(r.markdown.match(/^\$\$$/gm).length / 2).toBeGreaterThanOrEqual(30);
    expect(r.markdown).toContain('\\mathrm{d}X(t)=\\mu\\left( t,X(t) \\right)\\mathrm{d}t+\\sigma\\left( t,X(t) \\right)\\mathrm{d}B(t)');
    expect(r.markdown.match(/^!\[Figure \d/gm)).toHaveLength(8);
  });

  test('server HTML unavailable → the live DOM is used', async () => {
    const r = await exportArticle({ doc: html('mdpi-mathematics-11-02608.html'), url: URL, fetchJats: noJats, services: { lookupDoi: noLookup, fetchPageHtml: async () => ({ ok: false, reason: 'http' }) }, now: NOW });
    expect(r).toMatchObject({ ok: true, route: 'dom-mdpi' });
  });
});

describe('review N1 (fix2b-3): rel=license counts only inside the licence box or <head>', () => {
  const { PUBLISHER_ADAPTERS } = require('@core/adapters/publishers');
  const { extractPmc } = require('@core/adapters/pmc');
  const { extractEuropePmc } = require('@core/adapters/europepmc');
  const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
  const bodyRelLicense = (doc, where) => {
    const a = doc.createElement('a');
    a.setAttribute('rel', 'license');
    a.setAttribute('href', CC_BY);
    a.textContent = 'CC BY';
    (doc.querySelector(where) || doc.body).append(a);
  };

  test('Nature subscription article: <a rel=license> in the body does NOT make it OA', () => {
    const url = 'https://www.nature.com/articles/s41586-021-03819-2';
    const doc = html('nature-alphafold.html');
    doc.querySelectorAll('#rightslink-content a').forEach((a) => a.remove());
    bodyRelLicense(doc, '.c-article-body');
    bodyRelLicense(doc, '.c-article-references__text');
    expect(PUBLISHER_ADAPTERS.nature(doc, url).meta.license).toBe('');
    expect(inspectPage(doc, url).pdf).toMatchObject({ openAccess: false, license: '' });
  });

  test('<link rel=license> in <head> still counts', () => {
    const url = 'https://www.nature.com/articles/s41586-021-03819-2';
    const doc = html('nature-alphafold.html');
    doc.querySelectorAll('#rightslink-content a').forEach((a) => a.remove());
    const link = doc.createElement('link');
    link.setAttribute('rel', 'license');
    link.setAttribute('href', CC_BY);
    doc.head.append(link);
    expect(PUBLISHER_ADAPTERS.nature(doc, url).meta.license).toBe('CC-BY-4.0');
  });

  test('Frontiers / MDPI / PMC / Europe PMC: a body rel=license link is ignored', () => {
    const f = html('frontiers-effect-sizes.html');
    f.querySelectorAll('.Summary__copyright').forEach((x) => x.remove());
    bodyRelLicense(f, '.ArticleContent');
    expect(PUBLISHER_ADAPTERS.frontiers(f, 'https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2013.00863/full').meta.license).toBe('');

    const m = html('mdpi-animals-11-01300.html');
    m.querySelectorAll('#html-copyright').forEach((x) => x.remove());
    m.querySelectorAll('meta[name="dc.rights"]').forEach((x) => x.remove());
    bodyRelLicense(m, '.prose-article');
    expect(PUBLISHER_ADAPTERS.mdpi(m, 'https://www.mdpi.com/2076-2615/11/5/1300').meta.license).toBe('');

    const p = html('pmc-article.html');
    p.querySelectorAll('a[href*="creativecommons.org"]').forEach((x) => x.remove());
    bodyRelLicense(p, 'main');
    expect(extractPmc(p, 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11000001/', { pmcid: 'PMC11000001' }).meta.license).toBe('');

    const e = html('europepmc-med-31862249.html');
    bodyRelLicense(e, '#abstract');
    expect(extractEuropePmc(e, 'https://europepmc.org/article/MED/31862249', { pmid: '31862249' }).meta.license).toBe('');
  });
});

describe('review N2 (fix2b-4): any restrictive licence entry or meta wins', () => {
  const { pickLicense } = require('@core/adapters/dom-article');
  const { SPRINGER_CONFIG, MDPI_CONFIG } = require('@core/adapters/publishers');
  const doc = (s) => new DOMParser().parseFromString(s, 'text/html');
  const BOX = (...hrefs) => `<div id="rightslink-content">${hrefs.map((h) => `<a href="${h}">l</a>`).join(' ')}</div>`;
  const BY = 'https://creativecommons.org/licenses/by/4.0/';
  const NCND = 'https://creativecommons.org/licenses/by-nc-nd/4.0/';

  test('licence box with BY first and NC-ND second → NC-ND (every entry checked, not just the first)', () => {
    expect(pickLicense(doc(BOX(BY, NCND)), SPRINGER_CONFIG)).toBe('CC-BY-NC-ND-4.0');
    expect(pickLicense(doc(BOX(NCND, BY)), SPRINGER_CONFIG)).toBe('CC-BY-NC-ND-4.0');
  });

  test('licence box BY but citation_license / dcterms.license / dc.rights restrictive → restrictive', () => {
    expect(pickLicense(doc(`<meta name="citation_license" content="https://creativecommons.org/licenses/by-nc/4.0/">${BOX(BY)}`), SPRINGER_CONFIG)).toBe('CC-BY-NC-4.0');
    expect(pickLicense(doc(`<meta name="dcterms.license" content="https://creativecommons.org/licenses/by-sa/4.0/">${BOX(BY)}`), SPRINGER_CONFIG)).toBe('CC-BY-SA-4.0');
    expect(pickLicense(doc(`<meta name="dc.rights" content="CC BY-NC 4.0">${BOX(BY)}`), SPRINGER_CONFIG)).toBe('CC-BY-NC-4.0');
  });

  test('all permissive → the licence box entry; copyright-only dc.rights is not a licence', () => {
    expect(pickLicense(doc(`<meta name="dc.rights" content="https://creativecommons.org/licenses/by/3.0/"><section id="html-copyright"><a href="${BY}">x</a></section>`), MDPI_CONFIG)).toBe('CC-BY-4.0');
    expect(pickLicense(doc(`<meta name="dc.rights" content="2021 The Author(s)">${BOX(BY)}`), SPRINGER_CONFIG)).toBe('CC-BY-4.0');
    expect(pickLicense(doc('<meta name="dc.rights" content="2014 Love et al.; licensee BioMed Central.">'), SPRINGER_CONFIG)).toBe('');
  });

  test('citation_license alone is read (mutant from the review)', () => {
    expect(pickLicense(doc(`<meta name="citation_license" content="${BY}">`), SPRINGER_CONFIG)).toBe('CC-BY-4.0');
  });

  test('effect on PDF: Nature with an extra NC entry in the licence box is not OA', () => {
    const url = 'https://www.nature.com/articles/s41586-021-03819-2';
    const d = html('nature-alphafold.html');
    const a = d.createElement('a');
    a.setAttribute('href', NCND);
    d.querySelector('#rightslink-content').append(a);
    expect(inspectPage(d, url).pdf).toMatchObject({ openAccess: false, license: 'CC-BY-NC-ND-4.0' });
  });
});
