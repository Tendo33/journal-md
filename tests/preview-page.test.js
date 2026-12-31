/** @jest-environment jsdom */
import { renderPreview } from '../src/utils/preview-page';

const NOTE = ['# Title', 'Opening words.', '## Methods', 'How it was done.', '### Samples', 'Forty mice.', '## Results', 'What came out.'].join('\n\n');

async function open(lang = 'en') {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
  Element.prototype.scrollIntoView = () => {};
  globalThis.chrome = { storage: { sync: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} } }, runtime: { getURL: (path) => path } };
  document.body.innerHTML = '<div id="preview"></div>';
  await renderPreview({
    root: document.getElementById('preview'), lang, icon: '', kind: 'article',
    load: async () => ({ markdown: NOTE, filename: 'note.md' }),
    save: async () => ({}),
    target: async () => ({ kind: 'download' }),
    render: (text) => { const box = document.createElement('div'); box.textContent = text.replace(/^#+ /gm, ''); return box; },
    countTokens: (text) => text.length,
    formatTokens: (n) => `~${n} tokens`,
  });
  const named = (name) => [...document.querySelectorAll('nav li')].findIndex((row) => row.querySelector('.go').textContent === name);
  return {
    summary: () => document.querySelector('#summary').textContent,
    check: (name) => document.querySelectorAll('nav li')[named(name)].querySelector('input'),
    section: (name) => [...document.querySelectorAll('article > section')].find((part) => part.querySelector(`[aria-label$=": ${name}"]`)),
    go: (name) => document.querySelectorAll('nav li')[named(name)].querySelector('.go').click(),
  };
}

test('a part that is left out can be read without being picked', async () => {
  const page = await open();
  page.check('Methods').click();
  const before = page.summary();
  const look = page.section('Methods').querySelector('.look');
  expect(look.textContent).toBe('Read');
  expect(page.section('Samples').hidden).toBe(true); // the line of its chapter stands for it

  look.click();
  expect(look.getAttribute('aria-expanded')).toBe('true');
  expect(page.section('Methods').classList.contains('is-open')).toBe(true);
  expect(page.section('Samples').hidden).toBe(false);
  expect(page.check('Methods').checked).toBe(false);
  expect(page.summary()).toBe(before);

  look.click();
  expect(page.section('Samples').hidden).toBe(true);
  page.go('Methods'); // its name in the outline opens it too
  expect(page.section('Methods').classList.contains('is-open')).toBe(true);
  expect(page.summary()).toBe(before);
});

test('including it from there ticks it, sub-parts and all', async () => {
  const page = await open();
  const whole = page.summary();
  page.check('Methods').click();
  page.section('Methods').querySelector('.look').click();
  page.section('Methods').querySelector('.dropped button:last-child').click();
  expect(page.check('Methods').checked && page.check('Samples').checked).toBe(true);
  expect(page.summary()).toBe(whole);
});

test('the summary says what is picked and what the whole is', async () => {
  const en = await open();
  expect(en.summary()).toMatch(/^All (\d+) parts · ~\d+ tokens$/);
  en.check('Results').click();
  expect(en.summary()).toMatch(/^\d+ of \d+ parts · ~\d+ of ~\d+ tokens$/);
  const zh = await open('zh');
  zh.check('Results').click();
  expect(zh.summary()).toMatch(/^已选 \d+\/\d+ 部分 · ~\d+ tokens（全部 ~\d+）$/);
});
