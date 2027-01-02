// 预览页里的参考文献：编号在一边，文字对齐，网址能点；数字格不折行
import { createNoteRenderer } from '../src/utils/note-render.js';

const render = createNoteRenderer(window);
const entries = (md) => Array.from(render(md).querySelectorAll('.entry'));

test('脚注写法和 PDF 里的「[1] …」都认得，编号单独放，选中的文字不变', () => {
  for (const md of ['[^1]: Li E. First.\n[^2]: Wang F. Second.', '[1] Li E. First.\n\n[2] Wang F. Second.']) {
    const found = entries(md);
    expect(found.map((p) => p.textContent)).toEqual(['[1] Li E. First.', '[2] Wang F. Second.']);
    expect(found.map((p) => p.firstElementChild.className)).toEqual(['no', 'no']);
  }
});

test('正文里提到的编号、单独一段「[3] …」不是文献', () => {
  expect(entries('[^1] showed this.\n\nText.')).toEqual([]);
  expect(entries('[3] is the only one.\n\nText.')).toEqual([]);
  expect(entries('[3] has it.\n\n[7] does not.')).toEqual([]);
});

test('文献里印着的网址能点，句号和外面的括号不算网址', () => {
  const [one, two] = entries('[^1]: A. https://doi.org/10.1016/S0140-6736(09)61794-3.\n[^2]: B (see https://x.test/a). <https://y.test/b>');
  const links = (p) => Array.from(p.querySelectorAll('a'), (a) => [a.getAttribute('href'), a.target, a.rel]);
  expect(links(one)).toEqual([['https://doi.org/10.1016/S0140-6736(09)61794-3', '_blank', 'noopener noreferrer']]);
  expect(links(two).map(([href]) => href)).toEqual(['https://x.test/a', 'https://y.test/b']);
  expect(two.textContent).toBe('[2] B (see https://x.test/a). https://y.test/b');
});

test('短的数不折行，带字的照常折', () => {
  const cells = render('| A | B | C | D |\n| --- | --- | --- | --- |\n| 42 (36.8) | 1.45 (0.83–2.31) | 12 weeks later | None |').querySelectorAll('td');
  expect(Array.from(cells, (c) => c.classList.contains('value'))).toEqual([true, true, false, false]);
});

test('只有一个网址或一个词的脚注也在', () => {
  expect(entries('[^1]: https://x.test/a\n[^2]: Ibid.').map((p) => p.textContent)).toEqual(['[1] https://x.test/a', '[2] Ibid.']);
});
