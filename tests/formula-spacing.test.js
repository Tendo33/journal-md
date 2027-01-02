/** @jest-environment jsdom */
/** The space KaTeX leaves to the browser, and Chrome does not set as TeX does */
import { createNoteRenderer } from '../src/utils/note-render';

const draw = (tex) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(`$$\n${tex}\n$$`));
  box.querySelectorAll('annotation').forEach((source) => source.remove());
  return box;
};
const signs = (tex, sign) => [...draw(tex).querySelectorAll('mo')].filter((mo) => mo.textContent === sign);
const tight = (tex, sign) => signs(tex, sign).map((mo) => mo.getAttribute('lspace') === '0em');

test('a minus with nothing before it stands at its number', () => {
  expect(tight('(-x)', '−')).toEqual([true]);
  expect(tight('y=-z', '−')).toEqual([true]);
  expect(tight('a\\overset{(i)}{=}-z', '−')).toEqual([true]);
  expect(tight('f(a,-b)', '−')).toEqual([true]);
  expect(tight('|-x|', '−')).toEqual([true]);
  expect(tight('a-b', '−')).toEqual([false]);
  expect(tight('|x|-y', '−')).toEqual([false]);
  expect(tight('(a)-b', '−')).toEqual([false]);
  expect(tight('f(\\cdot)', '⋅')).toEqual([true]);
});

test('signs in a subscript stand close', () => {
  expect(tight('\\sum_{i=1}x_{k+1}=2', '=')).toEqual([true, false]);
  expect(tight('x_{k+1}+1', '+')).toEqual([true, false]);
});

test('a name keeps its distance from a letter, not from a bracket', () => {
  const gaps = (tex) => draw(tex).querySelectorAll('mspace[width="0.1667em"]').length;
  expect(gaps('\\log N')).toBe(1);
  expect(gaps('2\\log N')).toBe(2);
  expect(gaps('\\max(a,b)')).toBe(0);
  expect(gaps('\\lim_{x\\to 0}f')).toBe(1);
  expect(gaps('\\log\\log n')).toBe(2);
});

test('an arrow grows with what is written on it, and no label has a width of its own', () => {
  const bars = (tex) => draw(tex).querySelectorAll('mo.bar').length;
  expect(draw('A\\xrightarrow{f}B').querySelector('mpadded')).toBeNull();
  expect(bars('A\\xrightarrow{f}B')).toBeGreaterThan(0);
  expect(bars('A\\xrightarrow{abcdefgh}B')).toBeGreaterThan(bars('A\\xrightarrow{f}B'));
  expect(bars('A\\stackrel{f}{\\longrightarrow}B')).toBe(0);
  expect(draw('A\\stackrel{f}{\\longrightarrow}B').querySelector('mover').textContent).toBe('⟶f');
  expect(draw('A\\xleftarrow{f}B').querySelector('.long').firstElementChild.textContent).toBe('←');
  expect(draw('A\\xrightarrow{f}B').querySelector('.long').lastElementChild.textContent).toBe('→');
  expect(draw('A\\xmapsto{f}B').querySelector('.long').textContent).toBe('↦');
  expect(bars('X\\overset{d}{=}Y')).toBe(0);
});

test('a derivation stands at its “=”, and an array has its lines', () => {
  const classes = (tex) => [...draw(tex).querySelectorAll('mtd')].map((cell) => cell.getAttribute('class'));
  expect(classes('\\begin{aligned}a&=b\\\\c&=d\\end{aligned}')).toEqual(['gap-none to-right', 'gap-none to-left', 'gap-none to-right', 'gap-none to-left']);
  expect(classes('\\begin{array}{c|c}a&b\\\\\\hline c&d\\end{array}')).toEqual(['gap-none line-after line-under', 'gap-one line-before line-under', 'gap-none line-after', 'gap-one line-before']);
});

test('a big bracket with a subscript keeps its size', () => {
  const bracket = signs('\\big(x\\big)_{\\gamma}', ')')[0];
  expect(bracket.parentElement.localName).toBe('mrow');
  expect(bracket.parentElement.parentElement.localName).toBe('msub');
});
