/** @jest-environment jsdom */
import { renderPreview } from '../src/utils/preview-page';

const NOTE = ['# Title', 'Opening words.', '## Methods', 'How it was done.', '### Samples', 'Forty mice.', '## Results', 'What came out.'].join('\n\n');

const plainText = (text) => { const box = document.createElement('div'); box.textContent = text.replace(/^#+ /gm, ''); return box; };

async function open(lang = 'en', note = {}, render = plainText) {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  Element.prototype.scrollIntoView = () => {};
  globalThis.chrome = { storage: { sync: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} } }, runtime: { getURL: (path) => path } };
  document.body.innerHTML = '<div id="preview"></div>';
  await renderPreview({
    root: document.getElementById('preview'), lang, icon: '', kind: 'article',
    load: async () => ({ markdown: NOTE, filename: 'note.md', ...note }),
    save: async () => ({}),
    target: async () => ({ kind: 'download' }),
    render,
    countWords: (text) => text.length,
  });
  const named = (name) => [...document.querySelectorAll('nav li')].findIndex((row) => row.querySelector('.go').textContent === name);
  return {
    summary: () => document.querySelector('#summary').textContent,
    check: (name) => document.querySelectorAll('nav li')[named(name)].querySelector('input'),
    section: (name) => [...document.querySelectorAll('article > section')].find((part) => part.querySelector(`[aria-label$=": ${name}"]`)),
    only: (name) => document.querySelectorAll('nav li')[named(name)].querySelector('.only'),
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

test('only one part: one click leaves it, the next brings everything back', async () => {
  const page = await open('en', { markdown: NOTE.replace('## Results', '### Doses\n\nTwo of them.\n\n## Results') });
  const whole = page.summary();
  const ticked = () => [...document.querySelectorAll('nav li input')].map((each) => each.checked);
  page.only('Samples').click(); // its chapter's heading stays, the rest goes
  const wanted = ticked();
  expect(page.check('Samples').checked && page.check('Methods').indeterminate).toBe(true);
  expect(page.check('Results').checked).toBe(false);
  expect([page.only('Samples').textContent, page.only('Methods').textContent]).toEqual(['All', 'Only']);

  page.only('Results').click(); // straight on to another one
  expect(page.check('Results').checked && !page.check('Methods').checked).toBe(true);
  page.only('Methods').click(); // a chapter comes with its parts
  expect(page.check('Methods').checked && !page.check('Methods').indeterminate && page.check('Samples').checked).toBe(true);
  page.only('Methods').click();
  expect(page.summary()).toBe(whole);

  // the same as doing it by hand
  [...document.querySelectorAll('nav .tools button')].pop().click();
  page.check('Samples').click();
  expect(ticked()).toEqual(wanted);
  expect(page.only('Samples').textContent).toBe('All');
});

test('the summary says what is picked and what the whole is', async () => {
  const en = await open();
  expect(en.summary()).toMatch(/^All (\d+) sections · about \d+ words$/);
  en.check('Results').click();
  expect(en.summary()).toMatch(/^\d+ of \d+ sections · about \d+ of \d+ words$/);
  const zh = await open('zh');
  zh.check('Results').click();
  expect(zh.summary()).toMatch(/^已选 \d+\/\d+ 部分 · 约 \d+ 字（全部 \d+）$/);
});

describe('the statements at the end of a paper', () => {
  const PAPER = `${NOTE}\n\n## Funding\n\nA grant.\n\n## Ethics\n\nApproved.\n\n## Data availability\n\nOn request.\n\n## References\n\nOne.`;
  const row = (name) => [...document.querySelectorAll('nav li')].find((li) => li.querySelector('.go').textContent === name);
  const group = () => document.querySelector('nav li.group');

  test('stand behind one row, which takes them all out and back', async () => {
    const page = await open('en', { markdown: PAPER });
    const whole = page.summary();
    expect(group().querySelector('.go').textContent).toBe('Statements (3)');
    expect(['Funding', 'Ethics', 'Data availability'].map((name) => row(name).hidden)).toEqual([true, true, true]);
    expect(row('References').hidden).toBe(false);
    expect(group().querySelector('.go').title).toBe('Funding, Ethics, Data availability');

    group().querySelector('input').click();
    expect(['Funding', 'Ethics', 'Data availability', 'References'].map((name) => page.check(name).checked)).toEqual([false, false, false, true]);
    expect(page.summary()).toMatch(/^5 of 8 sections/);
    group().querySelector('input').click();
    expect(page.summary()).toBe(whole);
  });

  test('two such rows are told apart by what each begins with', async () => {
    const markdown = PAPER.replace('## Funding', '## Competing interests\n\nNone.\n\n## Ethics approval\n\nYes.\n\n## Author contributions\n\nAll.\n\n## Abbreviations\n\nRCT: trial.\n\n## Funding');
    const names = () => [...document.querySelectorAll('nav li.group .go')].map((go) => go.textContent);
    await open('en', { markdown });
    expect(names()).toEqual(['Competing interests + 2 more', 'Funding + 2 more']);
    await open('zh', { markdown });
    expect(names()).toEqual(['Competing interests 等 3 项', 'Funding 等 3 项']);
  });

  test('open to pick from, and the row says when only some are in', async () => {
    const page = await open('zh', { markdown: PAPER });
    const all = group().querySelector('input');
    const go = group().querySelector('.go');
    expect(go.textContent).toBe('致谢和声明（3）');
    go.click();
    expect([go.getAttribute('aria-expanded'), row('Ethics').hidden]).toEqual(['true', false]);
    page.check('Ethics').click();
    expect([all.checked, all.indeterminate]).toEqual([true, true]);
    page.check('Funding').click();
    page.check('Data availability').click();
    expect([all.checked, all.indeterminate]).toEqual([false, false]);
    go.click();
    expect([go.getAttribute('aria-expanded'), row('Ethics').hidden]).toEqual(['false', true]);
  });
});

describe('something is missing', () => {
  const PDF = 'https://www.nature.com/a.pdf';
  const missing = { warning: 'No formulas.', fix: { what: 'pdf', urls: [PDF] } };
  const status = () => document.querySelector('#status');
  const steps = () => [...status().querySelectorAll('.steps li')].map((x) => x.textContent);
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });
  async function look(note = missing) {
    const page = await open('en', note);
    const opened = [];
    globalThis.chrome.tabs = { getCurrent: async () => ({ id: 1, index: 0 }), create: async ({ url }) => { opened.push(url); } };
    const copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { copied.push(text); } } });
    return { ...page, opened, copied };
  }

  test('the steps are listed next to the PDF, and stay after copying', async () => {
    const { opened } = await look();
    expect(status().querySelector('#open-files').textContent).toBe('Open the PDF');
    expect(steps()).toEqual(['Copy and paste the text', 'Save the PDF', 'Drag it to chat']);
    document.querySelector('#copy').click();
    await settle();
    expect(status().className).toBe('is-good');
    expect(steps()).toEqual(['Paste', 'Save the PDF', 'Drag it to chat']); // the text is in the clipboard now
    status().querySelector('#open-files').click();
    await settle();
    expect(opened).toEqual([PDF]);
  });

  test('with a question, the copy button itself brings the PDF', async () => {
    const { opened, copied } = await look();
    document.querySelector('[data-ask]').click();
    await settle();
    const copy = document.querySelector('#copy');
    expect(copy.textContent).toMatch(/^Copy and open .+ and the PDF$/);
    expect(copy.classList.contains('btn-main')).toBe(true);
    expect(status().querySelector('#open-files')).toBeNull(); // not offered twice
    expect(status().querySelector('#open-ai')).toBeNull();
    copy.click();
    await settle();
    expect(copied).toHaveLength(1);
    expect(opened).toHaveLength(2);
    expect(opened).toContain(PDF);
    expect(status().querySelector('#text-only')).toBeNull(); // done: nothing left to choose
    expect(status().querySelector('#open-files').textContent).toBe('Open the PDF'); // on its own, should the tab be gone
    expect(steps()).toEqual(['Paste', 'Save the PDF', 'Drag it to chat']);
    expect(copy.textContent).toBe('Copy again'); // the site is open by now
    copy.click();
    await settle();
    expect(copied).toHaveLength(2);
    expect(copied[1]).toBe(copied[0]);
    expect(opened).toHaveLength(2); // no second tab
    document.querySelectorAll('[data-ask]')[1].click(); // another question starts over
    await settle();
    expect(copy.textContent).toMatch(/^Copy and open /);
  });

  test('going without the PDF is one click too', async () => {
    const { opened, copied } = await look();
    document.querySelector('[data-ask]').click();
    await settle();
    const plain = status().querySelector('#text-only');
    expect(plain.textContent).toBe('Text only, without the PDF');
    plain.click();
    await settle();
    expect(copied).toHaveLength(1);
    expect(opened).toHaveLength(1);
    expect(opened).not.toContain(PDF);
    const copy = document.querySelector('#copy'); // it still brings the PDF
    expect(copy.textContent).toMatch(/^Copy and open .+ and the PDF$/);
    copy.click();
    await settle();
    expect(opened).toHaveLength(3);
    expect(opened).toContain(PDF);
    expect(copy.textContent).toBe('Copy again');
  });

  test('pictures go along only while the text shows them', async () => {
    const pictures = { warning: 'A table is a picture.', fix: { what: 'pictures', urls: ['https://x.test/t1.png'], only: true } };
    const { copied } = await look(pictures);
    document.querySelector('[data-ask]').click();
    await settle();
    expect(document.querySelector('#copy').textContent).not.toMatch(/image/);
    expect(copied).toHaveLength(0);
  });

  test('another question after copying: what is missing is said again', async () => {
    await look();
    document.querySelector('#copy').click();
    await settle();
    document.querySelector('[data-ask]').click();
    await settle();
    expect(status().className).toBe('is-warn');
    expect(status().textContent).toContain('No formulas.');
  });

  test('text from a PDF lacks nothing: said calmly, the PDF is an extra', async () => {
    await look({ warning: 'Read from the PDF.', fix: { what: 'pdf', urls: [PDF], enough: true } });
    expect(status().className).toBe('is-info');
    expect(status().querySelector('.steps p').textContent).toMatch(/^To ask about formulas or figures/);
    document.querySelector('[data-ask]').click();
    await settle();
    expect(document.querySelector('#copy').textContent).not.toMatch(/PDF/);
    expect(status().querySelector('#open-files').textContent).toMatch(/^Copy and open .+ and the PDF$/);
  });
});

test('the bar shows the title as the note does, without the mark of its footnote', async () => {
  const render = (text) => {
    const box = document.createElement('div');
    if (text.startsWith('# Big')) box.innerHTML = '<h1><a href="https://x.test">Big</a> <math><semantics><mi>n</mi><annotation>\\n</annotation></semantics></math><sup class="cite remark">[2]</sup></h1>';
    else box.textContent = text;
    return box;
  };
  await open('en', { markdown: NOTE.replace('# Title', '# Big $\\n$[^note-2]') }, render);
  const heading = document.querySelector('header h1');
  expect(heading.title).toBe('Big n');
  expect(heading.querySelector('math')).not.toBeNull();
  expect(heading.querySelector('sup, a')).toBeNull();
  expect(document.title).toMatch(/^Big n · /);
});

test('without a heading the bar shows the file name as it is', async () => {
  await open('en', { markdown: '## Methods\n\nHow it was done.', filename: 'my_first_note.md' });
  expect(document.querySelector('header h1').textContent).toBe('my_first_note');
});

describe('asking about what is selected in the text', () => {
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 160); });
  let copied;
  async function select(words) {
    Range.prototype.getClientRects = () => [{ left: 10, right: 90, top: 200, bottom: 220, width: 80, height: 20 }];
    await open('en');
    copied = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { copied = text; } } });
    chrome.tabs = { getCurrent: async () => null, create: jest.fn(async () => ({})) };
    await settle(); // the sections are drawn one after the other
    const walk = document.createTreeWalker(document.querySelector('article'), 4);
    let node = walk.nextNode();
    while (!node.data.includes(words)) node = walk.nextNode();
    const range = document.createRange();
    range.setStart(node, node.data.indexOf(words));
    range.setEnd(node, node.data.indexOf(words) + words.length);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await settle();
  }
  const button = () => document.querySelector('#about-this');
  const box = () => document.querySelector('.ask-passage');

  test('a button next to it turns the box to the passage; a question takes it along with its section', async () => {
    await select('Forty mice.');
    expect(button().hidden).toBe(false);
    expect(document.querySelector('.ask-tip').textContent).toContain('Select it in the text');
    button().click();
    expect(document.querySelector('.ask-tip').hidden).toBe(true);
    expect(button().hidden).toBe(true);
    expect(box().hidden).toBe(false);
    expect(document.activeElement.dataset.ask).toBe('clear');
    expect(document.querySelector('.ask-hint').textContent).toBe('Sends this and its section, “Samples”, not the whole text.');
    document.activeElement.click();
    await settle();
    expect(copied).toMatch(/> Forty mice\.[\s\S]*Methods › Samples/);
    expect(copied).not.toContain('What came out.');
    expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
    expect(document.querySelector('#status').textContent).toContain('Question and selection copied');
  });

  test('the question about the note is still there afterwards, and the big button is about the note meanwhile', async () => {
    await select('Forty mice.');
    document.querySelector('[data-ask="method"]').click();
    const asking = document.querySelector('#copy').textContent;
    button().click();
    expect(document.querySelector('#copy').textContent).toBe('Copy');
    document.querySelector('#ask-whole').click();
    expect(box().hidden).toBe(true);
    expect(document.querySelector('#copy').textContent).toBe(asking);
    expect(document.querySelector('[data-ask="method"]').getAttribute('aria-pressed')).toBe('true');
  });

  test('Esc puts the button away', async () => {
    await select('Forty mice.');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(button().hidden).toBe(true);
  });
});
