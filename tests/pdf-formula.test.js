// PDF 里的公式：笔记里是「(a + b)/c」这样的文字，预览里画成真的分数、上下标；拼不出来的照原样留着
import { createNoteRenderer } from '../src/utils/note-render.js';

const render = (markdown) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(markdown));
  return box;
};
const words = (node) => node.textContent.replace(/\s/g, '');

test('fractions, roots, limits and scripts are drawn; the page stays named', () => {
  const box = render('Given by\n\n[Formula, PDF p. 7] Q = (a + b)/c_1 + √(y) (3)\nS = ∑_{i=1}^{n} x_i^2\n\nwhere a < b.');
  const formula = box.querySelector('.pdf-formula');
  expect(formula.querySelector('span').textContent).toBe('[Formula, PDF p. 7]');
  const [one, two] = formula.querySelectorAll('.formula');
  expect([...one.querySelector('mfrac').children].map(words)).toEqual(['a+b', 'c1']);
  expect(words(one.querySelector('msqrt'))).toBe('y');
  expect([...two.querySelector('munderover').children].map(words)).toEqual(['∑', 'i=1', 'n']);
  expect([...two.querySelector('msubsup').children].map(words)).toEqual(['x', 'i', '2']);
  expect(box.querySelectorAll('p')).toHaveLength(2);
});

test('the number of an equation stands apart from it; a bracket that belongs to it does not', () => {
  const box = render('[Formula, PDF p. 7] u = a + b,\nv = c (17)\n\n[Formula, PDF p. 8] y = f(2)\n\n[Formula, PDF p. 9] x = d (A.3b)');
  expect([...box.querySelectorAll('.tag')].map(words)).toEqual(['(17)', '(A.3b)']);
  expect(words(box.querySelectorAll('.formula')[1].firstElementChild)).toBe('v=c');
  expect(words(box.querySelectorAll('.pdf-formula')[1])).toContain('y=f(2)');
});

test.each([
  'a_ = (b', '(x_{(i,j} + 1)/2', '{k < 1, <b>x</b> & y', '^2 _ )/( } √', 'f(x) = `a` * b * c_', '𝜃_𝑖 = 𝑟/(1 − p)', 'pg/mg = 10 %', '√(', 'a_{', 'x^{',
])('nothing is left out of %s', (line) => {
  const box = render(`[Formula, PDF p. 2] ${line}`);
  const kept = [...words(box.querySelector('.pdf-formula'))].join('');
  for (const char of line.replace(/[\s_^{}()/√]/g, '')) expect(kept).toContain(char);
  expect(box.querySelector('b, em, code')).toBeNull();
});

test('a sentence that mentions a formula, and code, stay as they are', () => {
  expect(render('See [Formula, PDF p. 2] above.').querySelector('math')).toBeNull();
  expect(render('```\n[Formula, PDF p. 2] a = b\n```').querySelector('math')).toBeNull();
});
