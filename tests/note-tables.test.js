// 预览页里有合并格的表格：横线要么贯穿整行，要么不画；表头只在最后一行下面画一条深线
import { createNoteRenderer } from '../src/utils/note-render.js';

const render = createNoteRenderer(window);
const rowsOf = (html) => Array.from(render(html).querySelector('tr').closest('table').rows);
const classes = (html) => rowsOf(html).map((row) => row.className);
const row = (...cells) => `<tr>${cells.join('')}</tr>`;
const td = (text, span = '') => `<td${span}>${text}</td>`;
const th = (text, span = '') => `<th${span}>${text}</th>`;
const table = (...rows) => `<table>${rows.join('')}</table>`;

test('普通表格：只有表头下面是深线', () => {
  expect(classes('| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |')).toEqual(['heading head', '', '']);
});

test('跨行的格子旁边不画半截线，一组结束才画', () => {
  const html = table(row(th('Model'), th('Size'), th('Score')), row(td('A', ' rowspan="2"'), td('7B'), td('1')), row(td('13B'), td('2')), row(td('B'), td('7B'), td('3')));
  expect(classes(html)).toEqual(['heading head', 'joined', '', '']);
});

test('组里有长文字时留着细线，免得分不清是哪一行', () => {
  const long = 'No correlation between modulation and clinical improvement';
  expect(classes(table(row(th('Study'), th('Finding')), row(td('A', ' rowspan="2"'), td(long)), row(td('None'))))).toEqual(['heading head', '', '']);
});

test('分组表头：组名下面一条短线，最后一行表头下面才是深线', () => {
  const rows = rowsOf(table(row(th('Model', ' rowspan="2"'), th('Books', ' colspan="2"')), row(td('P'), td('R')), row(td('A'), td('1'), td('2'))));
  expect(rows.map((r) => r.className)).toEqual(['heading joined', 'heading head', '']);
  expect(rows[0].cells[1].className).toBe('over');
});

test('第二行表头没有标出来也认得；是数字就当数据', () => {
  const first = row(th(''), th('Base', ' colspan="2"'));
  expect(classes(table(first, row(td('Model'), td('BL2MP'), td('BAT')), row(td('A'), td('1'), td('2'))))).toEqual(['heading joined', 'heading head', '']);
  expect(classes(table(first, row(td('A'), td('3.5'), td('4')), row(td('B'), td('1'), td('2'))))).toEqual(['heading head', '', '']);
});

test('每行开头的 th 是行名，不是表头', () => {
  expect(classes(table(row(th('A'), td('1')), row(th('B'), td('2'))))).toEqual(['', '']);
});
