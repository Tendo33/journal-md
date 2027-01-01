// CommonMark 不把「标点 + ** + 文字」当成粗体结尾：<b>Methods:</b>We 要输出 **Methods:** We，否则会露出星号
import { renderInlines } from '@core/render/inline';

const text = (v) => ({ t: 'text', v });
const strong = (...c) => ({ t: 'strong', c });
const em = (...c) => ({ t: 'em', c });
const md = (...nodes) => renderInlines(nodes, {});

test.each([
  ['closing after punctuation', [strong(text('Methods:')), text('We')], '**Methods:** We'],
  ['opening before punctuation', [text('see'), strong(text('“A” is')), text(' b')], 'see **“A” is** b'],
  ['both sides', [text('专栏'), strong(text('《书名》')), text('的')], '专栏 **《书名》** 的'],
  ['italic', [em(text('(a)')), text('First')], '*(a)* First'],
  ['nested markers get one space, outside', [strong(em(text('《书》'))), text('的')], '***《书》*** 的'],
  ['italic follows bold', [strong(text('Note:')), em(text('we'))], '**Note:** *we*'],
  ['italic before punctuation follows bold', [strong(text('See')), em(text('(a)'))], '**See** *(a)*'],
])('%s', (_name, nodes, expected) => {
  expect(md(...nodes)).toBe(expected);
});

test.each([
  ['letters on both sides', [text('un'), strong(text('believ')), text('able')], 'un**believ**able'],
  ['nested markers around letters', [text('un'), strong(em(text('believ'))), text('able')], 'un***believ***able'],
  ['punctuation follows', [strong(text('Methods:')), text(', then')], '**Methods:**, then'],
  ['space already there', [strong(text('Methods:')), text(' We')], '**Methods:** We'],
  ['paragraph edges', [strong(text('“A”'))], '**“A”**'],
  ['a formula follows', [strong(text('Let:')), { t: 'math', tex: 'x' }], '**Let:**$x$'],
])('unchanged: %s', (_name, nodes, expected) => {
  expect(md(...nodes)).toBe(expected);
});

test('two formulas next to each other are kept apart', () => {
  const math = (tex) => ({ t: 'math', tex });
  expect(md(text('as '), math('a'), math('b'), text(' and '), math('c'), text(','), math('d'))).toBe('as $a$ $b$ and $c$,$d$');
});
