import { pmcAssetUrl, pmcSiteUrl } from '@core/assets';
import { parseJats } from '@core/parsers/jats';
import { preferPageImages } from '@core/export/pipeline';
import { collectArticleImages } from '../src/content/article-images';

const AWS = 'https://pmc-oa-opendata.s3.amazonaws.com/';
const SITE = 'https://pmc.ncbi.nlm.nih.gov/articles/instance/';
const article = (ids) => `<article><front><article-meta>${ids}<title-group><article-title>T</article-title></title-group></article-meta></front><body><sec><title>Results</title><p>Text.</p><fig id="f1"><label>Figure 1</label><caption><p>Cap.</p></caption><graphic xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="a-Figure1.webp"/></fig></sec></body></article>`;

describe('links to figures and files from Europe PMC full text', () => {
  test('a later version of an article uses the files of that version', () => {
    expect(parseJats(article('<article-id pub-id-type="pmcid">PMC13913243</article-id><article-id pub-id-type="pmcid-ver">PMC13913243.4</article-id>')).figures[0].src).toBe(`${AWS}PMC13913243.4/a-Figure1.webp`);
    expect(parseJats(article('<article-id pub-id-type="pmcid">PMC7</article-id>')).figures[0].src).toBe(`${AWS}PMC7.1/a-Figure1.webp`);
  });

  test('the same file on the PMC site', () => {
    expect(pmcSiteUrl(pmcAssetUrl('PMC7', 'fig 1).jpg', 'image', 2))).toBe(`${SITE}7/bin/fig%201%29.jpg`);
    for (const other of ['', undefined, 'https://iiif.elifesciences.org/a.jpg', `${SITE}7/bin/a.jpg`]) expect(pmcSiteUrl(other)).toBe('');
  });

  test('saving images asks the PMC site, which answers, and never the copy that refuses; the link in the note stays the open one', async () => {
    const asked = [];
    const url = `${AWS}PMC7.1/a.jpg`;
    const note = { markdown: '![a](images/01-a.jpg)', assets: [{ url, path: 'images/01-a.jpg', alts: [pmcSiteUrl(url)] }] };
    const good = await collectArticleImages(note, { fetchInPage: async (u) => { asked.push(u); return new Uint8Array([1]); }, sendMessage: async () => null });
    expect(asked).toEqual([`${SITE}7/bin/a.jpg`]);
    expect(good.packed).toBe(1);
    const failed = await collectArticleImages(note, { fetchInPage: async () => null, sendMessage: async () => null });
    expect(failed.markdown).toBe(`![a](${url})`);
  });

  test('a figure without a number takes the publisher\'s image with the same file name', () => {
    const page = (name) => `https://media.springernature.com/lw685/springer-static/image/art%3A1/MediaObjects/${name}_HTML.png`;
    const ir = { figures: [{ label: '', src: `${AWS}PMC7.1/41598_Figa_HTML.jpg` }, { label: '', src: `${AWS}PMC7.1/41598_Figb_HTML.jpg` }], tables: [] };
    preferPageImages(ir, { figures: [{ label: '', src: page('41598_Figa') }], tables: [] });
    expect(ir.figures.map((f) => f.src)).toEqual([page('41598_Figa'), `${AWS}PMC7.1/41598_Figb_HTML.jpg`]);
    expect(ir.figures[0].altSrc).toBe(`${AWS}PMC7.1/41598_Figa_HTML.jpg`);
  });
});
