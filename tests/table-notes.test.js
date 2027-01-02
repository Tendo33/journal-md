// 预览页里表格、图下面的注释小一号、一条一行；接着的正文不动，导出的文字也不动
import { createNoteRenderer } from '../src/utils/note-render.js';
import { isTableNote } from '../src/utils/table-notes.js';

const render = (after) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(`| A | B |\n| --- | --- |\n| 1 | 2 |\n\n${after}`));
  return box;
};
const under = (box) => [...box.querySelectorAll('.under')].map((p) => p.textContent.trim());

test('notes below a table are marked, one letter to a line; the text after them is not', () => {
  const box = render('<sup>a</sup>10MWT: 10-Meter Walk Test. <sup>b</sup>DST: double support time.\n\nNote: values are means.\n\nThe walk test shows a clear difference.\n\nNote: this is far from the table.');
  expect(under(box)).toEqual(['a10MWT: 10-Meter Walk Test. bDST: double support time.', 'Note: values are means.']);
  expect(box.querySelectorAll('.under br')).toHaveLength(1);
});

test('a power or a letter inside a sentence does not break the line', () => {
  const box = render('<sup>a</sup>Area in m<sup>2</sup> and groups<sup>b</sup> as given.');
  expect(box.querySelectorAll('.under br')).toHaveLength(0);
});

test('a quote below a table is its note, unless it is the next caption', () => {
  expect(under(render('> EEG-NF, electroencephalogram neurofeedback\n\nText.'))).toEqual(['EEG-NF, electroencephalogram neurofeedback']);
  expect(under(render('> **Table 2** Results'))).toEqual([]);
  expect(under(render('> **FIGURE 2** Results\n\n(In the figure: 0 · 10 · Steps)'))).toEqual(['(In the figure: 0 · 10 · Steps)']);
});

test.each([
  ['*p < 0.05, **p < 0.01.', true],
  ['N = 9,504, *p < 0.05', true],
  ['DBP, diastolic blood pressure; SBP, systolic blood pressure.', true],
  ['M = mean value. SD = standard deviation.', true],
  ['HBS Harvard Business School, PROs Patient-Reported Outcomes', true],
  ['a) Adjusted for sex and age.', true],
  ['(Continued)', true],
  ['https://doi.org/10.1371/journal.pone.0338906.t002', true],
  ['注：括号内为标准误。', true],
  ['**Data statistics** Table 5 gives the numbers.', false],
  ['However, the model improves; in contrast, others do not.', false],
  ['In Table 3, we vary the number of heads.', false],
  ['DeepSeek-R1 Dev3 integrates both datasets into the pipeline, thereby enhancing it.', false],
])('%s → %s', (text, expected) => expect(isTableNote(text)).toBe(expected));
