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

describe('「组 / 小标题」在预览页里还原成分层的表头', () => {
  const header = (md) => rowsOf(md).filter((r) => r.parentElement.tagName === 'THEAD')
    .map((r) => Array.from(r.cells, (c) => `${c.textContent.trim()}${c.colSpan > 1 ? `*${c.colSpan}` : ''}${c.rowSpan > 1 ? `/${c.rowSpan}` : ''}`));
  const md = (...cells) => `| ${cells.join(' | ')} |\n|${' --- |'.repeat(cells.length)}\n| ${cells.map((_, i) => i).join(' | ')} |`;

  test('相邻几列同一组：组名只写一次，横跨这几列', () => {
    expect(header(md('Model', '**Books** / P', '**Books** / R', 'Films / P', 'Films / R'))).toEqual([['Model/2', 'Books*2', 'Films*2'], ['P', 'R', 'P', 'R']]);
    expect(rowsOf(md('Model', 'A / P', 'A / R')).map((r) => r.className)).toEqual(['heading joined', 'heading head', '']);
  });

  test('三层；深浅不一的列占满剩下的行', () => {
    expect(header(md('M', 'Set / Near / P', 'Set / Near / R', 'Set / Far', 'Time'))).toEqual([['M/3', 'Set*3', 'Time/3'], ['Near*2', 'Far/2'], ['P', 'R']]);
  });

  test('只有一列的组、隔开的同名组、本来就带斜杠的名字都不动', () => {
    for (const cells of [['Model', 'A / P', 'B / P'], ['A / P', 'Model', 'A / R'], ['km/h', 'km/s'], ['A', 'A']]) expect(header(md(...cells))).toEqual([cells]);
  });
});
