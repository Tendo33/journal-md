import { parseJats } from '@core/parsers/jats';
import { renderMarkdown } from '@core/render/markdown';

// 原文里相邻的两个元素之间没有空白，直接取文字会连成一个词
const toMd = ({ front = '', body = '<sec><title>Intro</title><p>Text.</p></sec>', back = '' }) => renderMarkdown(parseJats(
  `<article xmlns:xlink="http://www.w3.org/1999/xlink"><front><article-meta><title-group><article-title>T</article-title></title-group>${front}</article-meta></front><body>${body}</body><back>${back}</back></article>`,
  { url: 'https://europepmc.org/article/PMC/PMC1' },
), { exported: '2026-10-30T10:00+08:00' });

const name = (s, g) => `<principal-award-recipient><name><surname>${s}</surname><given-names>${g}</given-names></name></principal-award-recipient>`;
const wrap = (id, org) => `<institution-wrap>${id ? `<institution-id institution-id-type="FundRef">${id}</institution-id>` : ''}<institution>${org}</institution></institution-wrap>`;
const award = (source, ids, who = '') => `<award-group><funding-source>${source}</funding-source>${ids.map((i) => `<award-id>${i}</award-id>`).join('')}${who}</award-group>`;

describe('funding', () => {
  test('funder links to its id; award numbers and recipients are set apart', () => {
    const md = toMd({ front: `<funding-group>${award(wrap('https://doi.org/10.13039/100000049', 'National Institute on Aging'), ['R01AG067548', 'R01AG067548', 'K02'], name('Tang', 'Fengyan'))}</funding-group>` });
    expect(md).toContain('- [National Institute on Aging](https://doi.org/10.13039/100000049): R01AG067548, K02 (Fengyan Tang)');
  });

  test('funder without an id or without a number', () => {
    const md = toMd({ front: `<funding-group>${award(wrap('', 'City Fund'), ['G1'])}${award('Plain Trust', [])}</funding-group>` });
    expect(md).toContain('- City Fund: G1');
    expect(md).toMatch(/- Plain Trust$/m);
  });

  test('several funding groups make one list', () => {
    const md = toMd({ front: `<funding-group>${award('A Fund', ['1'])}</funding-group><funding-group>${award('B Fund', ['2'])}</funding-group>` });
    expect(md).toMatch(/- A Fund: 1\n- B Fund: 2/);
  });

  test('an institution named inside a sentence keeps its id as a link', () => {
    const md = toMd({ back: `<ack><p>Paid by ${wrap('https://ror.org/021nxhr62', 'National Science Foundation')} grant 7.</p></ack>` });
    expect(md).toContain('Paid by [National Science Foundation](https://ror.org/021nxhr62) grant 7.');
  });
});

test('declarations written as nested notes keep their headings', () => {
  const md = toMd({ back: '<notes><title>Declarations</title><notes><title>Consent to participate</title><p>Not applicable.</p></notes><notes><title>Competing interests</title><p>None.</p></notes></notes>' });
  expect(md).toMatch(/## Declarations\n\n### Consent to participate\n\nNot applicable\./);
  expect(md).toMatch(/## Competing interests\n\nNone\./);
});

test('an untitled array of abbreviations becomes a list', () => {
  const md = toMd({ body: '<sec><title>Abbreviations</title><p>Used here:<array><tbody><tr><td>BAT</td><td>Burnout Assessment Tool</td></tr><tr><td>ICD</td><td>Classification</td></tr></tbody></array></p></sec>' });
  expect(md).toMatch(/Used here:\n\n- \*\*BAT\*\*: Burnout Assessment Tool\n- \*\*ICD\*\*: Classification/);
});

describe('lists inside table cells', () => {
  const cell = (inner) => toMd({ body: `<sec><title>R</title><table-wrap id="t1"><label>Table 1</label><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>x</td><td>${inner}</td></tr></tbody></table></table-wrap></sec>` });
  const list = (type, ...items) => `<list list-type="${type}">${items.map((i) => `<list-item>${i}</list-item>`).join('')}</list>`;

  test('one item per line, with bullets or numbers', () => {
    expect(cell(list('bullet', '<p>One</p>', '<p>Two</p>'))).toContain('| x | • One<br>• Two |');
    expect(cell(list('order', '<p>One</p>', '<p>Two</p>'))).toContain('| x | 1. One<br>2. Two |');
  });

  test('own labels win, text before the list stays on its own line, one item gets no bullet', () => {
    expect(cell(`Lead${list('order', '<label>a)</label><p>One</p>', '<label>b)</label><p>Two</p>')}`)).toContain('| x | Lead<br>a) One<br>b) Two |');
    expect(cell(list('bullet', '<p>Only</p>'))).toContain('| x | Only |');
  });
});
