// 预览页的表格按内容分列宽：长句多的列宽，短词的列窄
import { placed, shareRoom } from '../src/utils/column-widths.js';

const cell = (row, col, text, rows = 1) => ({ row, col, text, pad: 16, rows });
const total = (list) => list.reduce((a, b) => a + b, 0);

test('a long sentence gets the room that short words leave', () => {
  const cells = [cell(0, 0, 60), cell(0, 1, 90), cell(0, 2, 6000), cell(1, 0, 60), cell(1, 1, 300), cell(1, 2, 40)];
  const { widths } = shareRoom(cells, [80, 90, 100], 680);
  expect(total(widths)).toBeLessThanOrEqual(680.5);
  expect(widths[2]).toBeGreaterThan(400);
  widths.forEach((w, i) => expect(w).toBeGreaterThanOrEqual([80, 90, 100][i]));
});

test('two equal sentences share equally', () => {
  const { widths } = shareRoom([cell(0, 0, 50), cell(0, 1, 2000), cell(0, 2, 2000)], [70, 90, 90], 700);
  expect(Math.abs(widths[1] - widths[2])).toBeLessThan(25);
});

test('a column never passes its limit, nor what its longest text needs', () => {
  const { widths } = shareRoom([cell(0, 0, 200), cell(0, 1, 5000)], [60, 60], 1000, (col) => (col ? 300 : 120));
  expect(widths[0]).toBeLessThanOrEqual(120);
  expect(widths[1]).toBeLessThanOrEqual(300);
  expect(shareRoom([cell(0, 0, 100), cell(0, 1, 120)], [60, 60], 1000).widths).toEqual([117, 137]);
});

test('without spare room the columns stay, and the height is still told', () => {
  const { widths, tallest } = shareRoom([cell(0, 0, 1000), cell(0, 1, 50)], [100, 80], 180);
  expect(widths).toEqual([100, 80]);
  expect(tallest).toBeGreaterThan(10);
});

test('merged cells push the ones after them aside', () => {
  const table = document.createElement('table');
  table.innerHTML = '<tr><td rowspan="2">A</td><td colspan="2">B</td><td>C</td></tr><tr><td>1</td><td>2</td><td>3</td></tr>';
  expect(placed(table).map(({ cell: c, row, col }) => [c.textContent, row, col])).toEqual([['A', 0, 0], ['B', 0, 1], ['C', 0, 3], ['1', 1, 1], ['2', 1, 2], ['3', 1, 3]]);
});
