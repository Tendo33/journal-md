import { createNoteRenderer } from '../src/utils/note-render';

const render = createNoteRenderer(window);
/** Each formula as [its source], the text around it as it reads */
const read = (markdown) => {
  const el = document.createElement('div');
  el.append(render(markdown));
  el.querySelectorAll('.katex').forEach((math) => math.replaceWith(`[${math.querySelector('annotation')?.textContent ?? 'ERROR'}]`));
  return el.textContent.trim();
};

test.each([
  ['0.8023$\\pm0.005$', '0.8023[\\pm0.005]'],
  ['1.38e-04$\\pm4.85$e-05', '1.38e-04[\\pm4.85]e-05'],
  ['1.52e$-2$', '1.52e[-2]'],
  ['the $i$th class, all $k$s and the $99$th percentile', 'the [i]th class, all [k]s and the [99]th percentile'],
  ['warmup$=500$ steps, long ($>1$M tokens)', 'warmup[=500] steps, long ([>1]M tokens)'],
  ['high q${}^{2}$, 32$\\times32$', 'high q[{}^{2}], 32[\\times32]'],
  ['the $w-$plane', 'the [w-]plane'],
  ['$a$$W$', '[a][W]'],
  ['4$\\pm$1 and ($x$)', '4[\\pm]1 and ([x])'],
])('a formula next to letters or digits: %s', (markdown, expected) => expect(read(markdown)).toBe(expected));

test.each([
  'It costs $5 or $10 in all.',
  'US$5 and A$7 a day',
  'from $5M–$10M to $20M',
  'between $3,000 and $4,500 (about US$1,200)',
  'paid \\$5 and \\$6',
])('prices stay as they are: %s', (markdown) => expect(read(markdown)).toBe(markdown.replace(/\\/g, '')));

test('a formula inside the words of a formula does not end it', () => {
  expect(read('$f(x)\\text{ if $x>0$}$ holds')).toBe('[f(x)\\text{ if $x>0$}] holds');
  expect(read('up to $80\\,\\mathrm{$\\mathrm{km}$}$ away')).toBe('up to [80\\,\\mathrm{\\mathrm{km}}] away');
});

test('cells of tables written as HTML follow the same rule', () => {
  expect(read('<table><tr><td>0.80$\\pm0.01$</td><td>$5 or $6</td></tr></table>')).toBe('0.80[\\pm0.01]$5 or $6');
});
