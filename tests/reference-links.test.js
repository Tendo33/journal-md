import { refIdsFromElement, refLinkFromElement } from '@core/parsers/html-blocks';
import { extractDomArticle } from '@core/adapters/dom-article';
import { SPRINGER_CONFIG } from '@core/adapters/publishers';
import { renderMarkdown } from '@core/render/markdown';

const PAGE = 'https://www.nature.com/articles/s41598-025-02410-3';
const entry = (html) => { const li = document.createElement('li'); li.innerHTML = html; return li; };

describe('what a reference on a publisher page opens', () => {
  test.each([
    ['Springer article', 'https://link.springer.com/article/10.1186/s10020-024-01019-y', '10.1186/s10020-024-01019-y'],
    ['Nature to Springer', 'https://link.springer.com/doi/10.1007/BF02551274', '10.1007/BF02551274'],
    ['encoded, with a query', 'https://link.springer.com/chapter/10.1007%2F978-1-60327-101-1_2?utm=x', '10.1007/978-1-60327-101-1_2'],
    ['full text at another publisher', 'https://www.tandfonline.com/doi/full/10.1080/00207179.2020.1', '10.1080/00207179.2020.1'],
  ])('the Article button gives the DOI: %s', (_, href, doi) => {
    expect(refLinkFromElement(entry(`<p>A. B. Title.</p><a href="${href}">Article</a>`), PAGE)).toEqual({ doi });
  });

  test('a link without a DOI is kept as it is', () => {
    expect(refLinkFromElement(entry('<a href="https://arxiv.org/html/2411.05679v3">Title</a>'), PAGE)).toEqual({ url: 'https://arxiv.org/html/2411.05679v3' });
    expect(refLinkFromElement(entry('<a href="/articles/323533a0">Article</a>'), PAGE)).toEqual({ url: 'https://www.nature.com/articles/323533a0' });
  });

  test.each([
    ['search', '<a href="http://scholar.google.com/scholar_lookup?doi=10.1/x">Google Scholar</a>'],
    ['database redirect', '<a href="https://www.nature.com/articles/cas-redirect/1:CAS:528:DC">CAS</a>'],
    ['review database', '<a href="http://www.ams.org/mathscinet-getitem?mr=2820069">MathSciNet</a>'],
    ['elsewhere on this site', '<a href="/login">Sign in</a><a href="#ref-1">1</a>'],
  ])('not taken for the paper: %s', (_, html) => expect(refLinkFromElement(entry(html), PAGE)).toEqual({}));

  test('PubMed addresses of the old form', () => {
    expect(refIdsFromElement(entry('<a href="http://www.ncbi.nlm.nih.gov/entrez/query.fcgi?cmd=Retrieve&amp;db=PubMed&amp;dopt=Abstract&amp;list_uids=37484721">PubMed</a>')).pmid).toBe('37484721');
  });
});

describe('the reference list of the note', () => {
  const refs = (items) => {
    const list = items.map((x, i) => `<li class="c-article-references__item"><div id="ref-CR${i + 1}">${x}</div></li>`).join('');
    const doc = new DOMParser().parseFromString(`<html><body><article><h1 class="c-article-title">T</h1><div class="c-article-body"><section data-title="Intro"><h2>Intro</h2><p>Text.</p></section><section data-title="References"><h2>References</h2><ol>${list}</ol></section></div></article></body></html>`, 'text/html');
    const ir = extractDomArticle(doc, 'https://link.springer.com/article/10.1186/s12916-025-04495-z', SPRINGER_CONFIG);
    return renderMarkdown(ir).split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. /, ''));
  };

  test('address at the end, once, and only when the text has none', () => {
    const [a, b, c] = refs([
      '<p class="c-article-references__text">Islam MS. Title. Mol Med. 2024;30:251.</p><p><a href="https://link.springer.com/article/10.1186/s10020-024-01019-y">Article</a></p>',
      '<p class="c-article-references__text">Tool. <a href="https://example.org/tool">https://example.org/tool</a>.</p><p><a href="https://link.springer.com/article/10.1186/other-1">Article</a></p>',
      '<p class="c-article-references__text">Old book. 1950.</p><p><a href="http://scholar.google.com/scholar?q=x">Google Scholar</a></p>',
    ]);
    expect(a).toBe('Islam MS. Title. Mol Med. 2024;30:251. https://doi.org/10.1186/s10020-024-01019-y');
    expect(b.match(/https?:/g).length).toBeLessThanOrEqual(2);
    expect(b).not.toContain('other-1');
    expect(c).toBe('Old book. 1950.');
  });
});
