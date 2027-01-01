import { firstColumn, fitTables, markEdges } from '../src/utils/wide-tables.js';

/** A box whose table needs `need` pixels at normal size; jsdom has no layout */
function box({ need, room = 680, margin = 0, tight = 0.9, name = 100 }) {
  const el = document.createElement('div');
  el.className = 'wide';
  el.innerHTML = '<table><tr><th>Model</th><th>A</th></tr><tr><td>x</td><td>1</td></tr></table>';
  const has = (c) => el.classList.contains(c);
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => room + (has('wider') ? margin : 0) });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => Math.max(el.clientWidth, has('tight') ? need * tight : need) });
  el.querySelectorAll('th, td').forEach((cell) => Object.defineProperty(cell, 'offsetWidth', { get: () => name }));
  return el;
}
const fit = (options) => { const el = box(options); fitTables([el], '表格'); return el; };

test('放得下的表不动；先用旁边的空白，再收紧字号，最后才左右滑', () => {
  expect(fit({ need: 600 }).className).toBe('wide');
  expect(fit({ need: 800, margin: 136 }).className).toBe('wide wider');
  expect(fit({ need: 880, margin: 136 }).className).toBe('wide wider tight');
  expect(fit({ need: 1500, margin: 136 }).className).toBe('wide wider tight slides more-after');
});

test('差一点放得下时先让「42 (36.8)」折行；折了也放不下就不折，直接滑', () => {
  const el = box({ need: 700 });
  const wide = Object.getOwnPropertyDescriptor(el, 'scrollWidth').get;
  Object.defineProperty(el, 'scrollWidth', { get: () => (el.classList.contains('breaks') ? 680 : Math.max(wide(), 690)) });
  fitTables([el], '表格');
  expect(el.className).toBe('wide wider tight breaks');
  expect(fit({ need: 1500 }).className).not.toContain('breaks');
});

test('要滑的表能用键盘滑，第一列固定；名字太长时不固定', () => {
  const el = fit({ need: 1500 });
  expect([el.tabIndex, el.getAttribute('role'), el.getAttribute('aria-label')]).toEqual([0, 'group', '表格']);
  expect(Array.from(el.querySelectorAll('.pinned'), (c) => c.textContent)).toEqual(['Model', 'x']);
  expect(fit({ need: 1500, name: 400 }).querySelector('.pinned')).toBeNull();
});

test('窗口变宽后放得下了，就恢复原样', () => {
  const el = fit({ need: 800 });
  expect(el.className).toContain('slides');
  Object.defineProperty(el, 'clientWidth', { get: () => 900 });
  fitTables([el], '表格');
  expect([el.className, el.hasAttribute('tabindex'), el.querySelector('.pinned')]).toEqual(['wide', false, null]);
});

test('两边各自标明还有没有内容', () => {
  const el = fit({ need: 1500, room: 500 });
  el.scrollLeft = 300; markEdges(el);
  expect(el.className).toMatch(/more-before more-after|more-after more-before/);
  el.scrollLeft = el.scrollWidth - 500; markEdges(el);
  expect([el.classList.contains('more-before'), el.classList.contains('more-after')]).toEqual([true, false]);
});

test('第一列：跳过被合并的格子占着的行，也不算横跨几列的格子', () => {
  const table = document.createElement('table');
  table.innerHTML = '<tr><td rowspan="2">A</td><td>1</td></tr><tr><td>2</td></tr><tr><td colspan="2">Group</td></tr><tr><td>B</td><td>3</td></tr>';
  expect(firstColumn(table).map((c) => c.textContent)).toEqual(['A', 'B']);
});
