/** @jest-environment jsdom */
// 预览页正文里的引用：点一下就地看到那条文献
import { createNoteRenderer } from '../src/utils/note-render';
import { citeCard, entriesIn, markCites, numbersIn } from '../src/utils/cites';

const render = createNoteRenderer(window);
const LIST = Array.from({ length: 12 }, (_, i) => `[${i + 1}] Author ${i + 1}. Title ${i + 1}.`).join('\n\n');
const text = (key) => `Author ${key}. Title ${key}.`;

function page(md, list = LIST) {
  const article = document.createElement('article');
  const sections = [md, list].map((part) => { const section = document.createElement('section'); section.append(render(part)); article.append(section); return section; });
  document.body.replaceChildren(article);
  const entries = entriesIn(article);
  const before = sections[0].textContent;
  markCites(sections, entries, citeCard(article, entries, 'Cited reference'));
  expect(sections[0].textContent).toBe(before); // what is copied does not change
  return { article, cites: Array.from(sections[0].querySelectorAll('a.cite')), card: article.querySelector('.cited') };
}
const marked = (md, list) => page(md, list).cites.map((a) => a.textContent);

beforeAll(() => { // jsdom 没有弹层
  const change = (el, open) => { if (el.isOpen === open) return; el.isOpen = open; el.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: open ? 'open' : 'closed' })); };
  HTMLElement.prototype.showPopover = function show() { change(this, true); };
  HTMLElement.prototype.hidePopover = function hide() { change(this, false); };
  Element.prototype.getClientRects = () => [{ left: 0, top: 0, bottom: 10 }];
});

test('一段范围里的每条都算', () => {
  expect(numbersIn('3, 5–7')).toEqual([3, 5, 6, 7]);
  expect(numbersIn('7 8')).toEqual([7, 8]);
  expect(numbersIn('1–900')).toEqual([]);
});

test('方括号、上标、圆括号、脚注都认得', () => {
  expect(marked('Shown [1] and again [2, 4–6]. Not here [99].')).toEqual(['[1]', '[2, 4–6]']);
  expect(marked('Shown before.<sup>1</sup> And so on,<sup>2–4</sup> in civilians.<sup>7 8</sup> Area 5 m<sup>2</sup>.')).toEqual(['1', '2–4', '7 8']);
  expect(marked('Shown (1, 2), then (3–7) and by Tan et al. (8).')).toEqual(['(1, 2)', '(3–7)', '(8)']);
  expect(marked('Shown[^1][^note-1].', '[^1]: A reference.\n[^note-1]: A remark.')).toEqual(['[1]', '[1]']);
});

test('数值、公式号、列出的几点、单位编号不是引用', () => {
  expect(marked('The median was 9 [7–12] here [1].')).toEqual(['[1]']);
  expect(marked('By 2015 [7–12] it was clear.')).toEqual(['[7–12]']);
  expect(marked('Ann Lee, Oslo, Norway <sup>2</sup>Medical School, with sin<sup>2</sup> x.')).toEqual([]);
  expect(marked('(1) First. (2) Second, by Formula (3), in 10 (4) people.')).toEqual([]); // 只有几处，盖不住一半文献
  const most = 'Shown (1–9). ';
  expect(marked(`${most}We asked for: (2) age, (3) sex, and (4) weight (5).`)).toEqual(['(1–9)', '(5)']);
  expect(marked('A network of shape [2,2,1] here [3].')).toEqual(['[3]']);
  expect(marked('See `a[1]` and [a paper [2]](https://x.test).')).toEqual([]);
  expect(marked('Text [1].', 'No list here.')).toEqual([]);
});

test('点一下就地看到文献，再点一下收起；键盘也行', () => {
  const { cites: [one, more], card } = page('Shown [1] and [2,3].');
  one.click();
  expect([card.isOpen, one.getAttribute('aria-expanded'), card.textContent]).toEqual([true, 'true', `[1] ${text(1)}`]);
  expect(document.activeElement).toBe(card);

  card.hidePopover(); // 浏览器在按下鼠标时先收起，随后才是点击
  one.click();
  expect([card.isOpen, one.getAttribute('aria-expanded')]).toEqual([false, 'false']);

  more.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(Array.from(card.children, (p) => p.textContent)).toEqual([2, 3].map((n) => `[${n}] ${text(n)}`));
});

test('笔记里有脚注，就不再猜方括号', () => {
  expect(marked('Shown[^1], a network of [2, 1].', '[^1]: One.\n[^2]: Two.')).toEqual(['[1]']);
});

test('同号的注和文献分得开', () => {
  const { cites, card } = page('Shown[^1] and noted[^note-1].', '[^1]: A reference.\n[^note-1]: A remark.');
  cites[1].click();
  expect(card.textContent).toContain('A remark.');
});
