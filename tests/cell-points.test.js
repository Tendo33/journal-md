// 表格单元格里的列表：折行的字对齐第一个字，不对着圆点；文字本身不变
import { createNoteRenderer } from '../src/utils/note-render.js';

const render = (cell) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(`| A | B |\n| --- | --- |\n| ${cell} | 2 |`));
  return box.querySelector('tbody').rows[0].cells[0];
};
const points = (cell) => [...cell.querySelectorAll('.point')].map((p) => [p.querySelector('.mark').textContent.trim(), p.textContent.slice(p.querySelector('.mark').textContent.length)]);

test('each line of a list becomes a point; the words around it stay as they are', () => {
  const cell = render('Barriers:<br>• Lack of *time*<br>• Cost of care<br>See text');
  expect(points(cell)).toEqual([['•', 'Lack of time'], ['•', 'Cost of care']]);
  expect(cell.querySelector('.point em').textContent).toBe('time');
  expect(cell.textContent).toBe('Barriers:• Lack of time• Cost of careSee text');
  expect(cell.querySelectorAll('br')).toHaveLength(3);
});

test.each([
  ['1. Part of the brain', '1.'], ['12) Study consent', '12)'], ['(a) Which students', '(a)'], ['(iii) Others', '(iii)'],
  ['- Religion', '-'], ['– Family', '–'], ['• 时间不够', '•'], ['•Cost', '•'],
])('%s starts with a mark', (text, mark) => {
  expect(points(render(text))[0][0]).toBe(mark);
});

test.each(['- - - -', '– (0.3)', '-0.5 points', '1.2 years', '2020. Smith', 'e.g. a list', '• 12'])('%s is not a point', (text) => {
  expect(points(render(text))).toEqual([]);
});

test('numbers of one column take the same room', () => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)('| A |\n| --- |\n| 9. Quality of life |\n| 10. Working hours |'));
  const room = [...box.querySelectorAll('.point')].map((p) => p.style.getPropertyValue('--mark'));
  expect(room).toEqual(['3.5ch', '3.5ch']);
});

test('tables written as HTML have points too', () => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)('<table><tr><th>A</th></tr><tr><td>• One way<br>• Another way</td></tr></table>'));
  expect(box.querySelectorAll('.point')).toHaveLength(2);
});
