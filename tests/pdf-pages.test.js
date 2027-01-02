/** @jest-environment jsdom */
/** “(PDF p. 7)” opens the PDF at that page */
import { linkPages, pdfOf } from '../src/utils/pdf-pages';

const ABOUT = '> **PDF text layer / PDF 文字层** — converted without OCR.';
const links = (html, pdf) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  linkPages(box, pdf);
  return { box, hrefs: [...box.querySelectorAll('a')].map((a) => a.getAttribute('href')) };
};

test('the address comes from the note', () => {
  expect(pdfOf(`# T\n\n${ABOUT} PDF: <https://arxiv.org/pdf/2612.00001>\n\nText`)).toBe('https://arxiv.org/pdf/2612.00001');
  expect(pdfOf(`# T\n\n${ABOUT}\n\n**PDF:** <https://x.test/a.pdf#view=fit>\n\nText`)).toBe('https://x.test/a.pdf');
  expect(pdfOf(`---\nurl: "https://x.test/content/pdf/9.pdf"\n---\n\n# T\n\n${ABOUT}`)).toBe('https://x.test/content/pdf/9.pdf');
});

test('no address, no link: an article page is not the PDF, and a web note has no pages', () => {
  expect(pdfOf(`---\nurl: "https://x.test/article/9"\n---\n\n# T\n\n${ABOUT}`)).toBe('');
  expect(pdfOf('# T\n\n**PDF:** <https://x.test/a.pdf>')).toBe('');
  expect(links('<p>(PDF p. 7)</p>', '').hrefs).toEqual([]);
});

test('every page named is a link, and the words stay', () => {
  const { box, hrefs } = links('<blockquote><p><strong>Figure 2</strong> (PDF p. 7) A plot, see also PDF p. 12.</p></blockquote><code>PDF p. 1</code>', 'https://x.test/a.pdf');
  expect(hrefs).toEqual(['https://x.test/a.pdf#page=7', 'https://x.test/a.pdf#page=12']);
  expect(box.textContent).toBe('Figure 2 (PDF p. 7) A plot, see also PDF p. 12.PDF p. 1');
});
