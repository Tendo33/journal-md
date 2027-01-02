// 比一行长的公式：在「=」「+」前面切成几段，页面放不下时才换行；短括号、负号不切，一个字都不少
import { createNoteRenderer } from '../src/utils/note-render.js';
import { stackRows } from '../src/utils/formula-lines.js';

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

test('a piece longer than the line breaks between factors and words, never after “log”, in f(x) or before a full stop', () => {
  const parts = (tex) => [...render(`$$\n${tex}\n$$`).querySelectorAll('.piece')].map((piece) => [...piece.children].map(words));
  expect(parts('x = \\frac{aaaa}{bbbb} \\sum_{i} f(y) \\sqrt{cccc}.')).toEqual([['=aaaabbbb', '∑if(y)', 'cccc.']]);
  expect(parts('x = (a + b)(c + d) \\log \\frac{aaaa}{bbbb}')).toEqual([['=(a+b)', '(c+d)', 'logaaaabbbb']]);
  expect(parts('x \\le h \\text{ for every long name} \\text{-space}')).toEqual([['≤h', 'for', 'every', 'long', 'name-space']]);
  expect(parts('x = ab')).toEqual([]);
});

test('“⩽” and an arrow with a name above it are signs to break at', () => {
  expect(pieces(render('$$\na \\leqslant b \\xrightarrow{f} c \\overset{(i)}{=} d\n$$'))).toEqual(['a', '⩽b', expect.stringContaining('c'), expect.stringMatching(/=.*d$/)]);
});

test('rows under each other can be taken apart into lines; a matrix cannot', () => {
  const box = render('$$\n\\begin{aligned} a &= b + c \\\\ &\\le d \\end{aligned}\\tag{7}\n$$');
  const math = box.querySelector('.formula.rows > span > math');
  const rows = stackRows(math);
  expect(rows.map((row) => [row.className, [...row.children].map(words)])).toEqual([['', ['a', '=b', '+c']], ['goes-on', ['≤d']]]);
  expect(words(math)).toBe('a=b+c≤d'); // still whole
  expect(words(box.querySelector('.tag'))).toBe('(7)');
  expect(render('$$\n\\begin{matrix} a & b \\\\ c & d \\end{matrix}\n$$').querySelector('.rows')).toBeNull();
});
