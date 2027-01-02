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

test('上标里带方括号、紧跟在名字或年份后面、后面没空格，都认得', () => {
  expect(marked('Shown so.<sup>[4,7–9]</sup> By Li<sup>5</sup> and by Lee, 1961<sup>6</sup>and others,<sup>7</sup>then.')).toEqual(['[4,7–9]', '5', '6', '7']);
  expect(marked('Shown so.<sup>[4</sup> An area of 5 mm<sup>2</sup>.')).toEqual([]);
});

test('两种括号都有：用能点到更多文献的那种', () => {
  expect(marked('Shown [1], [2], [3], [4], [5], [6], [7]. Scores (1), (2), (3), (4), (5), (6) and (1), (2), (3) again.')).toEqual(['[1]', '[2]', '[3]', '[4]', '[5]', '[6]', '[7]']);
});

test('「[2]–[5]」两头都打开整段范围', () => {
  const list = Array.from({ length: 6 }, (_, i) => `[^${i + 1}]: Author ${i + 1}. Title.`).join('\n');
  const { cites, card } = page('Shown [^2]–[^5] and [^1], [^6].', list);
  const opens = (a) => { a.click(); const n = card.children.length; card.hidePopover(); a.click(); card.hidePopover(); return n; };
  expect(cites.map(opens)).toEqual([4, 4, 1, 1]);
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

// PDF 里的文献没有编号：「Smith et al., 2020」按第一作者和年份找
const NAMED = [
  'Bandura, A. (1977). Self-efficacy: toward a unifying theory. Psychol. Rev. 84.',
  'Gao, Y., Tong, X., and Hu, J. (2022a). A first paper with a long title. J. Test. https://doi.org/10.1/a',
  'Gao, Y., Xiong, L., and Hu, J. (2022b). A second paper with a long title. J. Test.',
  'Li, C., and Zhao, Y. (2024). Two people wrote this paper about skill. J. Test.',
  'Li, X., Leng, Y., Xiong, Z., and Liu, J. (2024). Four people wrote this one. J. Test.',
  'van der Kolk, B. A., Hodgdon, H., and Gapen, M. (2016). A study of neurofeedback. J. Test.',
  'World Health Organization. (2020). A report about the health of the world. Geneva.',
  'Zhao, B., Huang, L., and Chen, T. (2024). Digital skills of farmers. J. Test.',
  'Zhao, X., Zhang, K., and Zhao, R. (2024). Sustainable development of forests. J. Test.',
].map((each) => `- ${each}`).join('\n');
function opened(md, list = NAMED) {
  const { cites, card } = page(md, list);
  return cites.map((a) => { a.click(); const refs = Array.from(card.children, (p) => p.textContent.slice(0, 12)); card.hidePopover(); a.click(); card.hidePopover(); return [a.textContent, ...refs]; });
}

test('作者和年份：括号里的、句子里的、一位作者好几年的，各开各的', () => {
  expect(opened('Known (Bandura, 1977; van der Kolk et al., 2016). In Gao et al. (2022a, 2022b) and Bandura’s (1977) work.')).toEqual([
    ['Bandura, 1977', 'Bandura, A. '], ['van der Kolk et al., 2016', 'van der Kolk'],
    ['Gao et al. (2022a', 'Gao, Y., Ton'], ['2022b', 'Gao, Y., Xio'], ['Bandura’s (1977)', 'Bandura, A. '],
  ]);
  expect(opened('By the WHO (2020) and (World Health Organization, 2020).').map(([, ref]) => ref)).toEqual(['World Health', 'World Health']);
});

test('同姓同年：看合著者、人数和名字缩写；还分不出就都列出来', () => {
  expect(opened('A (Li et al., 2024), b (Li and Zhao, 2024), c (Zhao B. et al., 2024), d (X. Zhao et al. 2024), e (Gao, Xiong, et al. 2022).').map(([, ...refs]) => refs)).toEqual([
    ['Li, X., Leng'], ['Li, C., and '], ['Zhao, B., Hu'], ['Zhao, X., Zh'], ['Gao, Y., Xio'],
  ]);
  expect(opened('Both (Zhao et al., 2024).')).toEqual([['Zhao et al., 2024', 'Zhao, B., Hu', 'Zhao, X., Zh']]);
});

test('日期、别的年份、没列出的作者、合著者不是引用', () => {
  expect(marked('In May 2024, AIME 2024 and Bandura (1978) with Smith et al. (2020), Jones and Li (2024).', NAMED)).toEqual([]);
});

test('名在前、年份在最后的文献也认得；方括号编号的笔记不受影响', () => {
  const given = Array.from({ length: 5 }, (_, i) => `- E. Akyürek, M. Damani, and J. Andreas. In ICLR 2023, a long title here. OpenReview, 2024${'abcde'[i]}. URL https://x.test/2019`).join('\n');
  expect(opened('See (Akyürek et al., 2024d).', given)).toEqual([['Akyürek et al., 2024d', 'E. Akyürek, ']]);
  expect(marked('Shown [1] by Author (2020).')).toEqual(['[1]']);
});

test('没有编号的文献里，网址能点；普通的列表不当成文献', () => {
  const { article } = page('- Water 2020, a short point.\n- Another point.\n- More.', NAMED);
  expect(article.querySelectorAll('.ref')).toHaveLength(9);
  expect(article.querySelector('.ref a').getAttribute('href')).toBe('https://doi.org/10.1/a');
});

test('图里的字不是引用：「KAN [2,10,1]」是层数', () => {
  expect(marked('Shown [3].\n\n> **Figure 1** A plot [4].\n\n(In the figure: KAN [2,10,1] · MLP [2])')).toEqual(['[3]', '[4]']);
});
