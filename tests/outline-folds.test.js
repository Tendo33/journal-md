/** @jest-environment jsdom */
// 目录放不下一屏时先只列大章；问题只挑了一部分的章自己展开
import { renderPreview } from '../src/utils/preview-page';
import { foldedAtFirst, splitNote } from '../src/utils/note-parts';

const chapter = (name, n) => `## ${name}\n\nWords.\n\n${Array.from({ length: n }, (_, i) => `### ${name} ${i + 1}\n\nMore words.\n\n`).join('')}`;
const LONG = `# Title\n\nOpening words.\n\n${chapter('Methods', 8)}${chapter('Results', 9)}## Conclusion\n\nThe end.\n`;
const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });

let report;
async function open(markdown) {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
  globalThis.IntersectionObserver = class { constructor(fn) { report = fn; } observe() {} disconnect() {} };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  Element.prototype.scrollIntoView = () => {};
  globalThis.chrome = { storage: { sync: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} } }, runtime: { getURL: (path) => path } };
  document.body.innerHTML = '<div id="preview"></div>';
  await renderPreview({
    root: document.getElementById('preview'), lang: 'en', icon: '', kind: 'article', load: async () => ({ markdown, filename: 'note.md' }), save: async () => ({}), target: async () => ({ kind: 'download' }),
    render: (text) => { const box = document.createElement('div'); box.textContent = text.replace(/^#+ /gm, ''); return box; }, countWords: (text) => text.length,
  });
  await settle();
}
const shown = () => [...document.querySelectorAll('nav li')].filter((row) => !row.hidden).map((row) => row.querySelector('.go').textContent);
const row = (name) => [...document.querySelectorAll('nav li')].find((each) => each.querySelector('.go').textContent === name);
const CHAPTERS = ['Opening', 'Methods', 'Results', 'Conclusion'];

test('a long outline starts with the chapters; the arrow shows what is in one', async () => {
  await open(LONG);
  expect(shown()).toEqual(CHAPTERS);
  const more = row('Methods').querySelector('.more');
  expect([more.getAttribute('aria-expanded'), more.getAttribute('aria-label')]).toEqual(['false', 'Methods: Subsections: 8']);
  more.click();
  expect(shown()).toHaveLength(12);
  expect(more.getAttribute('aria-expanded')).toBe('true');
  more.click();
  expect(shown()).toEqual(CHAPTERS);
  expect(row('Conclusion').querySelector('.more')).toBeNull();
});

test('folding never changes what is picked', async () => {
  await open(LONG);
  const before = document.querySelector('#summary').textContent;
  row('Methods').querySelector('.more').click();
  row('Methods 3').querySelector('input').click();
  const picked = document.querySelector('#summary').textContent;
  expect(picked).not.toBe(before);
  row('Methods').querySelector('.more').click();
  expect(document.querySelector('#summary').textContent).toBe(picked);
  expect(row('Methods').querySelector('input').indeterminate).toBe(true);
});

test('the chapter being read is marked while its parts are folded', async () => {
  await open(LONG);
  const section = [...document.querySelectorAll('article > section')].find((part) => part.querySelector('[aria-label$=": Results 2"]'));
  report([{ target: section, isIntersecting: true }]);
  expect(document.querySelector('nav [aria-current]').textContent).toBe('Results');
  row('Results').querySelector('.more').click();
  expect(document.querySelector('nav [aria-current]').textContent).toBe('Results 2');
});

test('a question that picks part of a chapter shows what it picked', async () => {
  const long = 'We looked at this in detail and wrote down what we saw. '.repeat(90); // a short text goes along whole
  await open(LONG.replace('### Results 3', '### Limitations').replace(/More words\./g, long));
  const form = document.querySelector('form.ask');
  form.querySelector('.own input, .own textarea').value = 'What are the limitations?';
  form.requestSubmit();
  await settle();
  const mixed = [...document.querySelectorAll('nav li')].filter((each) => each.querySelector('.more') && each.querySelector('input').indeterminate);
  for (const each of mixed) expect(each.querySelector('.more').getAttribute('aria-expanded')).toBe('true');
  expect(mixed.length).toBeGreaterThan(0);
});

test('short outlines are shown whole; a wrapper chapter never stands alone', () => {
  expect(foldedAtFirst(splitNote(`# T\n\n${chapter('Methods', 5)}${chapter('Results', 5)}`).parts).size).toBe(0);
  const wrapped = splitNote(`# T\n\n## Article\n\n${chapter('Methods', 8).replace(/^#/gm, '##')}${chapter('Results', 9).replace(/^#/gm, '##')}`).parts;
  expect([...foldedAtFirst(wrapped)].map((id) => wrapped[id].title)).toEqual(['Methods', 'Results']);
});
