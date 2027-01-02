// 比一行长的公式：在「=」「+」前面切成几段，页面放不下时才换行；短括号、负号不切，一个字都不少
import { createNoteRenderer } from '../src/utils/note-render.js';

const render = (markdown) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(markdown));
  return box;
};
const words = (node) => node.textContent.replace(/[\s\u2061]/g, '');
const pieces = (box) => [...box.querySelectorAll('.formula > span:first-child > math')].map(words);

test('a displayed formula is cut before its signs, not inside short brackets or after “=”', () => {
  expect(pieces(render('$$\na = -b + (c + d) \\cdot e \\le f, \\quad g\n$$'))).toEqual(['a', '=−b', '+(c+d)', '⋅e', '≤f,', 'g']);
  expect(pieces(render('[Formula, PDF p. 2] Q = (a + b)/c − 1 or Q = 2'))).toEqual(['Q', '=a+bc', '−1', 'orQ', '=2']);
});

test('a long bracket is broken in; its number stands apart', () => {
  const box = render('$$\nx = (aaaaaaaaaaaa + bbbbbbbbbbbb + cccccccccccc) \\tag{3}\n$$');
  expect(pieces(box)).toEqual(['x', '=(aaaaaaaaaaaa', '+bbbbbbbbbbbb', '+cccccccccccc)']);
  expect(words(box.querySelector('.formula > .tag'))).toBe('(3)');
});

test('one thing, and rows set under each other, stay whole', () => {
  expect(render('$$\nx\n$$').querySelector('.formula')).toBeNull();
  expect(render('$$\n\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}\n$$').querySelectorAll('math')).toHaveLength(1);
});

test('in a sentence only a long one is cut, and the full stop stays with it', () => {
  const short = render('Here $a = b + c$.');
  expect(short.querySelectorAll('math')).toHaveLength(1);
  expect(words(short.querySelector('.keep'))).toMatch(/\.$/);
  const long = render('Here $aaaaaaaaaa = bbbbbbbbbb + cccccccccc + dddddddddd$.');
  expect([...long.querySelectorAll('math')].map(words)).toEqual(['aaaaaaaaaa', '=bbbbbbbbbb', '+cccccccccc', '+dddddddddd']);
  expect(words(long)).toBe('Hereaaaaaaaaaa=bbbbbbbbbb+cccccccccc+dddddddddd.');
});
