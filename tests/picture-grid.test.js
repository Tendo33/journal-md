/** @jest-environment jsdom */
/** Panels of one figure arrive as a table of pictures: a grid, not a table with lines */
import { createNoteRenderer } from '../src/utils/note-render';

const draw = (markdown) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(markdown));
  return box;
};
const pic = (name) => `![Figure 1 (${name})](https://x.test/${name}.png)`;

test('pictures with a description under each become panels', () => {
  const box = draw(`| ${pic('a')} | ${pic('b')} |\n| --- | --- |\n| (a) Train. | (b) With $x^2$. |\n| ${pic('c')} |   |\n| (c) Both. |   |`);
  const grid = box.querySelector('.panels');
  expect(box.querySelector('table, .wide')).toBeNull();
  expect(grid.style.getPropertyValue('--n')).toBe('2');
  expect(grid.classList.contains('wider')).toBe(false);
  expect(Array.from(grid.children, (panel) => [panel.className, panel.querySelector('img').alt, panel.querySelector('figcaption').textContent.slice(0, 8)])).toEqual([
    ['first', 'Figure 1 (a)', '(a) Trai'], ['', 'Figure 1 (b)', '(b) With'], ['first', 'Figure 1 (c)', '(c) Both'],
  ]);
  expect(grid.querySelector('figcaption math')).not.toBeNull();
  const link = grid.querySelector('a');
  expect([link.href, link.target, link.rel]).toEqual(['https://x.test/a.png', '_blank', 'noopener noreferrer']);
});

test('three or more in a row may use the margin; an empty last column takes no room', () => {
  const grid = draw(`| ${pic('a')} | ${pic('b')} | ${pic('c')} |   |\n| --- | --- | --- | --- |`).querySelector('.panels');
  expect(grid.style.getPropertyValue('--n')).toBe('3');
  expect(grid.classList.contains('wider')).toBe(true);
});

test.each([
  ['words beside the picture', `| ${pic('a')} | Method |\n| --- | --- |\n| ${pic('b')} | Ours |`],
  ['two rows of words', `| ${pic('a')} | ${pic('b')} |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |`],
  ['one picture', `| ${pic('a')} |   |\n| --- | --- |`],
  ['no picture', '| a | b |\n| --- | --- |\n| 1 | 2 |'],
])('stays a table: %s', (_, markdown) => {
  const box = draw(markdown);
  expect(box.querySelector('table')).not.toBeNull();
  expect(box.querySelector('.panels')).toBeNull();
});
