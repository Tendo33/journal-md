import { addFinders, searchWords } from '../src/utils/find-ref';

const entry = (html) => { const p = document.createElement('p'); p.className = 'entry'; p.innerHTML = `<sup class="no">[3] </sup>${html}`; return p; };
const label = { text: 'Google Scholar', title: 'Look it up' };

test('a reference without a link gets one that looks it up', () => {
  const p = entry('Rondani C. <em>Sopra una specie di insetto dittero</em>. Mem. 1840;1:1-16.');
  addFinders([p], label);
  const a = p.querySelector('a.find');
  expect(new URL(a.href).searchParams.get('q')).toBe('Rondani C. Sopra una specie di insetto dittero. Mem. 1840;1:1-16.');
  expect(a.href).toMatch(/^https:\/\/scholar\.google\.com\/scholar\?q=/);
  expect([a.target, a.rel, a.getAttribute('aria-label')]).toEqual(['_blank', 'noopener noreferrer', 'Look it up']);
  addFinders([p], label);
  expect(p.querySelectorAll('a')).toHaveLength(1);
});

test('a reference that has a link is left alone', () => {
  const p = entry('Li E. A title long enough. 2020. <a href="https://doi.org/10.1/x">10.1/x</a>');
  addFinders([p], label);
  expect(p.querySelector('.find')).toBeNull();
});

test('references without a year: the people who wrote it come first', () => {
  expect(searchWords(entry('N. Jain, K. Han, and I. Stoica LiveCodeBench: holistic evaluation. External Links: Link Cited by: §D.1, §4.'))).toBe('N. Jain, K. Han, and I. Stoica LiveCodeBench: holistic evaluation.');
  expect(searchWords(entry('Németh J, Carron PN. Gamified-ED3D project. 3rd Symposium.'))).not.toBe('');
});

test('remarks are not references', () => {
  for (const text of ['[Redacted].', 'Data shared by the authors on request, see the text.', '原作者注释：本文的早期草稿在 2024 年给出了三个例子，其中一个后来被撤回了。', '作者私下交流']) expect(searchWords(entry(text))).toBe('');
  expect(searchWords(entry('费孝通. 《乡土中国》. 北京: 生活·读书·新知三联书店, 1985 年出版.'))).not.toBe('');
  expect(searchWords(entry('王小明, 李四. 中国农村经济发展的若干问题研究[J]. 中国农村经济, 2014(3): 20-28.'))).not.toBe('');
});

test('what is looked up stays within what Google Scholar takes', () => {
  expect(searchWords(entry(`Smith J. ${'word '.repeat(90)} 2020.`)).length).toBeLessThanOrEqual(240);
});
