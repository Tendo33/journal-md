import { expect, test } from '@jest/globals';
import { JSDOM } from 'jsdom';
import { createNoteRenderer } from '../src/utils/note-render.js';

const { window } = new JSDOM('');
const render = createNoteRenderer(window);
const show = (markdown) => {
  const el = window.document.createElement('div');
  el.append(render(markdown));
  return { text: el.textContent.trim(), links: Array.from(el.querySelectorAll('a[href]'), (a) => [a.textContent, a.getAttribute('href')]) };
};
const hrefs = (markdown) => show(markdown).links.map(([, href]) => href);

test('identifiers in a reference can be opened, and the text stays as printed', () => {
  const line = '[1] Li E. Lancet 2009. [doi: 10.1016/S0140-6736(09)61794-3]. PMID: 9841673; PMCID: PMC8107918.';
  const { text, links } = show(line);
  expect(text).toBe(line);
  expect(links).toEqual([
    ['10.1016/S0140-6736(09)61794-3', 'https://doi.org/10.1016/S0140-6736(09)61794-3'],
    ['9841673', 'https://pubmed.ncbi.nlm.nih.gov/9841673/'],
    ['PMC8107918', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8107918/'],
  ]);
});

test('the ways papers write an arXiv number', () => {
  expect(hrefs('arXiv preprint arXiv:2502.05171, 2025. arXiv: 2106.01357v2. arXiv:hep-th/9901001.')).toEqual([
    'https://arxiv.org/abs/2502.05171', 'https://arxiv.org/abs/2106.01357v2', 'https://arxiv.org/abs/hep-th/9901001',
  ]);
});

test('addresses without https, and addresses run together with the next word', () => {
  expect(hrefs('Available: www.training.cochrane.org/handbook.')).toEqual(['https://www.training.cochrane.org/handbook']);
  expect(hrefs('www.x.test/articles/https://doi.org/10.3389/a.1')).toEqual(['https://www.x.test/articles/', 'https://doi.org/10.3389/a.1']);
  expect(show('https://ror.org/03wkg3b53National Eye Institute').links).toEqual([['https://ror.org/03wkg3b53', 'https://ror.org/03wkg3b53']]);
});

test('an identifier of which only a piece is there gets no link', () => {
  for (const text of ['doi: 10.1016/j. jgar.2019.02.021', 'doi: 10.1002/1098-108X(198602)5:2\\<295::AID-EAT226>3.0.CO;2-T', 'doi: 10.1128/mbio.00889-']) expect(hrefs(text)).toEqual([]);
});

test('numbers, code and existing links are left alone', () => {
  expect(hrefs('Section 10.1/2, 10.5 mg/day, arXiv 2024, PMID, a@www.x.test and `10.1000/182`')).toEqual([]);
  expect(show('[10.1000/182](https://x.test/a)').links).toEqual([['10.1000/182', 'https://x.test/a']]);
});

test('in a list of references an address is one quiet line; what is read and copied stays the same', () => {
  const el = window.document.createElement('div');
  el.append(render('See https://x.test/a.\n\n[^1]: Li E. Nature. <https://www.x.test/a/very/long/path>\n\n[^2]: Bo W. doi:10.1016/x.1 and [A title](https://x.test/b)'));
  expect(Array.from(el.querySelectorAll('.address'), (a) => [a.textContent, a.title])).toEqual([
    ['https://www.x.test/a/very/long/path', 'https://www.x.test/a/very/long/path'], ['10.1016/x.1', 'https://doi.org/10.1016/x.1'],
  ]);
  expect(el.querySelector('.scheme').textContent).toBe('https://www.');
  expect(el.querySelectorAll('a[href]')).toHaveLength(4);
});
