/**
 * @jest-environment-options {"url": "https://www.nature.com/articles/s41586-021-03819-2"}
 */
// 文章页上的按钮：点一下就保存，右键复制，隐藏能撤销；结果卡片说什么、什么语气
import { t } from '@config/i18n';
import { MSG } from '@utils/messages';
import { openPage, wait } from './helpers/page';

const zh = (key) => t('zh', key);
const mockExport = jest.fn();
jest.mock('@core/export/pipeline', () => ({ exportArticle: (...args) => mockExport(...args), inspectPage: () => ({ ok: true }) }));

async function open({ save = { ok: true, filename: 'a.md', notices: [] }, ...options } = {}) {
  jest.resetModules();
  delete globalThis.__journalMdContentLoaded;
  jest.spyOn(globalThis, 'setInterval').mockReturnValue(0);
  let hear;
  const sent = [];
  let answer = save;
  const ui = openPage('<p>article</p>', { ...options, chrome: { runtime: { sendMessage: async (m) => { sent.push(m); return answer; }, onMessage: { addListener: (f) => { hear = f; } } } } });
  require('@/content/index.js');
  await wait(20);
  const host = document.getElementById('journal-md-page-button');
  const root = host && host.shadowRoot;
  const press = async (el, type = 'click') => { const e = new MouseEvent(type, { bubbles: true, cancelable: true }); el.dispatchEvent(e); await wait(20); return e; };
  const card = () => root.querySelector('.card');
  return { ...ui, reply: (next) => { answer = next; }, sent, host, root, press, card, tone: () => (card().hidden ? '' : card().dataset.tone), hear: (message) => new Promise((resolve) => { hear(message, {}, resolve); }), button: (text) => [...card().querySelectorAll('.does button')].find((b) => b.textContent === text) };
}
beforeEach(() => mockExport.mockReset().mockResolvedValue({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [] }));
afterEach(() => jest.restoreAllMocks());

test('点一下就保存，由后台决定存到哪；卡片写文件名', async () => {
  const page = await open();
  await page.press(page.root.querySelector('.ball'));
  expect(page.sent).toEqual([{ type: MSG.EXPORT_PAGE, allowAbstract: false }]);
  expect(page.tone()).toBe('good');
  expect(page.card().textContent).toContain('a.md');
});

test('右键复制，不弹浏览器菜单', async () => {
  const page = await open();
  const event = await page.press(page.root.querySelector('.ball'), 'contextmenu');
  expect(event.defaultPrevented).toBe(true);
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('# 正文');
  expect(page.tone()).toBe('good');
});

test('问 AI：指一下就列出问题，点一个就复制好并打开网站；只有摘要时先问一声', async () => {
  const page = await open({ save: { ok: true } });
  const panel = page.root.querySelector('.panel');
  const ask = async (id) => {
    page.root.querySelector('[data-act="ask"]').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(150);
    await page.press(panel.querySelector(`[data-ask="${id}"]`));
  };
  await ask('method');
  expect(panel.hidden).toBe(true);
  expect(navigator.clipboard.writeText.mock.calls.at(-1)[0]).toMatch(/按步骤讲清楚[\s\S]*# 正文/);
  expect(page.sent.filter((m) => m.site)).toEqual([{ type: 'openAiSite', action: 'openAiSite', site: 'deepseek' }]);
  expect(page.tone()).toBe('good');

  mockExport.mockResolvedValue({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [{ code: 'table_missing', count: 2 }] });
  await page.press(page.root.querySelector('.close'));
  await ask('data');
  expect(page.tone()).toBe('warn');
  expect(page.sent.filter((m) => m.site)).toHaveLength(1); // 少了表格：先说，不急着打开
  await page.press(page.button('仍然打开 DeepSeek'));
  expect(page.sent.filter((m) => m.site)).toHaveLength(2);

  mockExport.mockResolvedValue({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [{ code: 'equation_image' }] });
  await page.press(page.root.querySelector('.close'));
  await ask('data');
  expect(page.tone()).toBe('warn'); // 公式只是图片，AI 只看文字会漏掉
  mockExport.mockResolvedValue({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [{ code: 'pubmed_fulltext' }] });
  await page.press(page.root.querySelector('.close'));
  await ask('data');
  expect(page.tone()).toBe('good'); // 只是换了来源
  expect(page.sent.filter((m) => m.site)).toHaveLength(3);

  mockExport.mockImplementation(async ({ allowAbstract }) => (allowAbstract ? { ok: true, abstractOnly: true, markdown: '# 摘要', filename: 'a.md', notices: [{ code: 'abstract_only' }] } : { ok: false, error: 'abstract_only', notices: [] }));
  jest.spyOn(globalThis, 'MutationObserver').mockImplementation(() => ({ observe() {}, disconnect() {} }));
  await page.press(page.root.querySelector('.close'));
  await ask('trust');
  await wait(600);
  await page.press(page.button(zh('askAbstract')));
  expect(navigator.clipboard.writeText.mock.calls.at(-1)[0]).toContain('# 摘要');
  expect(page.sent.filter((m) => m.site)).toHaveLength(4); // 自己选了只拿摘要：直接打开，不再说一遍不完整

  // 别处有免费全文：问题照样问出去，全文和 AI 一起打开
  mockExport.mockResolvedValue({ ok: false, error: 'no_content', notices: [], looked: 'yes', meta: { title: 'A letter', doi: '10.1/x' }, openVersions: [{ kind: 'pdf', url: 'https://repo.example.edu/x', pdfUrl: 'https://repo.example.edu/x.pdf' }] });
  await page.press(page.root.querySelector('.close'));
  await ask('trust');
  await wait(600);
  await page.press(page.button('打开 DeepSeek 和免费全文'));
  await wait(600); // 重新读一遍页面
  const text = navigator.clipboard.writeText.mock.calls.at(-1)[0];
  expect(text).toContain('全文在附件里');
  expect(text).toContain('# A letter');
  expect(page.sent.filter((m) => m.site).at(-1)).toMatchObject({ site: 'deepseek', files: ['https://repo.example.edu/x.pdf'] });
});

describe('选中一段再问', () => {
  const NOTE = '# A paper\n\n## Abstract\n\nWe count things and report how many there are.\n\n## Results\n\nThe treated group improved by a wide margin over the control group [^1].\n\n## References\n\n[^1]: Smith. Margins. 2020.\n';
  const copied = () => navigator.clipboard.writeText.mock.calls.at(-1)[0];
  async function selected(options) {
    const page = await open({ save: { ok: true }, ...options });
    mockExport.mockResolvedValue({ ok: true, markdown: NOTE, filename: 'a.md', notices: [] });
    document.querySelector('p').innerHTML = 'The treated group improved by a <b>wide margin</b> over the control group [1].';
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('p'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    return { ...page, q: (x) => page.root.querySelector(x) };
  }

  test('面板先说只问这段；发出去的有问题、引文、它所在的一节和引用的文献，没有整篇', async () => {
    const page = await selected();
    await page.press(page.q('[data-act="ask"]'));
    expect(page.q('.ask-passage').hidden).toBe(false);
    expect(page.q('#ask-quote').textContent).toContain('wide margin over the control');
    expect(page.q('[data-ask="method"]')).toBeNull();
    await page.press(page.q('[data-ask="clear"]'));
    await wait(100);
    expect(copied()).toMatch(/> The treated group improved[\s\S]*\[1\] Smith\. Margins[\s\S]*「Results」全文[\s\S]*摘要[\s\S]*We count things/);
    expect(copied()).not.toContain('## References');
    expect(page.tone()).toBe('good');
    expect(page.card().textContent).toContain('「Results」');
    expect(page.sent.filter((m) => m.site)).toHaveLength(1);
  });

  test('改问全文：换回平时的问题；这时才提可以只问一段', async () => {
    const page = await selected();
    await page.press(page.q('[data-act="ask"]'));
    expect(page.q('.ask-tip').hidden).toBe(true);
    await page.press(page.q('#ask-whole'));
    expect(page.q('.ask-passage').hidden).toBe(true);
    expect(page.q('.ask-tip').hidden).toBe(false);
    await page.press(page.q('[data-ask="method"]'));
    await wait(100);
    expect(page.local.askedAbout).toMatchObject({ tips: 1, note: expect.any(Number) });
    expect(copied()).toMatch(/按步骤讲清楚[\s\S]*# A paper/);
    expect(copied()).not.toContain('> The treated');
  });

  test('页面读不出来，选中的这段照样问得出去，并说清只有这段', async () => {
    const page = await selected();
    mockExport.mockResolvedValue({ ok: false, error: 'no_content', notices: [] });
    await page.press(page.q('[data-act="ask"]'));
    await page.press(page.q('[data-ask="clear"]'));
    await wait(600);
    expect(copied()).toMatch(/> The treated group[\s\S]*只有选中的这段，不是全文/);
    expect(page.sent.filter((m) => m.site)).toHaveLength(1);
  });

  test('弹窗来问：先说选中了什么，再给配好出处和小节的文字；没选就什么都不说', async () => {
    const page = await selected();
    expect(await page.hear({ type: 'selectedPassage', lang: 'zh' })).toMatchObject({ text: expect.stringContaining('treated group'), kind: 'foreign' });
    const got = await page.hear({ type: 'selectedPassage', lang: 'zh', question: '讲清楚' });
    expect(got.text).toMatch(/^讲清楚\n\n下面引用的是我选中的一段[\s\S]*> The treated group/);
    expect(got.more).toBeTruthy();
    window.getSelection().removeAllRanges();
    expect(await page.hear({ type: 'selectedPassage', lang: 'zh' })).toBeNull();
  });

  test('右键菜单：直接打开面板；按钮藏起来了也能用', async () => {
    const page = await selected();
    expect(await page.hear({ type: MSG.ASK_SELECTION, text: 'x' })).toMatchObject({ ok: true });
    await wait(50);
    expect(page.q('.panel').hidden).toBe(false);
    expect(page.q('#ask-quote').textContent).toContain('treated group');
  });
});

test('全文要登录：卡片上先给登录，不给打不开的 PDF', async () => {
  const page = await open({ save: { ok: true } });
  jest.spyOn(globalThis, 'MutationObserver').mockImplementation(() => ({ observe() {}, disconnect() {} }));
  const go = jest.spyOn(window, 'open').mockImplementation(() => null);
  mockExport.mockResolvedValue({ ok: false, error: 'abstract_only', notices: [], looked: 'yes', meta: { title: 'P' }, pdfUrl: 'https://www.nature.com/x.pdf', openVersions: [], locked: { signIn: 'https://wayf.springernature.com/?x' } });
  await page.press(page.root.querySelector('[data-act="ask"]'));
  await page.press(page.root.querySelector('[data-ask="trust"]'));
  await wait(600);
  expect(page.card().textContent).toContain(zh('paywallTitleLocked'));
  expect(page.card().textContent).not.toContain('PDF');
  await page.press(page.button(zh('stepSignIn')));
  expect(go).toHaveBeenCalledWith('https://wayf.springernature.com/?x', '_blank', 'noopener');
  go.mockRestore();
});

test('提问时本页没有全文：在页面里读 PDF，报页数，再打开网站；没读出来就说原因', async () => {
  const page = await open({ save: { ok: true } });
  const ask = async () => { await page.press(page.root.querySelector('[data-act="ask"]')); await page.press(page.root.querySelector('[data-ask="trust"]')); await wait(600); };
  jest.spyOn(globalThis, 'MutationObserver').mockImplementation(() => ({ observe() {}, disconnect() {} }));
  const pdfUrl = 'https://www.nature.com/articles/s41586-021-03819-2.pdf';
  mockExport.mockResolvedValue({ ok: false, error: 'no_content', notices: [], looked: 'yes', meta: { title: 'A letter' }, pdfUrl, openVersions: [] });
  const titles = [];
  globalThis.__journalMdReadPdf = async (_req, _signal, onPage) => { onPage(3, 12); titles.push(page.card().querySelector('b').textContent); return { ok: true, markdown: '# 从 PDF 读的', pages: 12 }; };
  try {
    await ask();
    expect(page.button('打开 DeepSeek 和 PDF')).toBeTruthy();
    await page.press(page.button('读出 PDF 的文字去问 DeepSeek'));
    expect(titles).toEqual(['正在读 PDF：3/12 页']);
    expect(navigator.clipboard.writeText.mock.calls.at(-1)[0]).toContain('# 从 PDF 读的');
    expect(page.sent.at(-1)).toMatchObject({ site: 'deepseek' });
    await page.press(page.root.querySelector('.close'));
    globalThis.__journalMdReadPdf = async () => ({ ok: false, error: 'pdf_http' });
    await ask();
    await page.press(page.button('读出 PDF 的文字去问 DeepSeek'));
    expect(page.card().textContent).toContain(zh('pdfReadFailed'));
    expect(page.card().textContent).toContain(zh('pdfFastErr_pdf_http'));
    expect(page.button('读出 PDF 的文字去问 DeepSeek')).toBeUndefined();
    await page.press(page.button('打开 DeepSeek 和 PDF'));
    await wait(600);
    expect(page.sent.at(-1)).toMatchObject({ site: 'deepseek', files: [pdfUrl] });
  } finally { delete globalThis.__journalMdReadPdf; }
});

describe('本页没有全文但有 PDF：存或复制它的文字', () => {
  const pdfUrl = 'https://www.nature.com/articles/s41586-021-03819-2.pdf';
  const none = { ok: false, error: 'no_content', notices: [], looked: 'yes', meta: { title: 'A letter' }, pdfUrl, openVersions: [] };
  const ball = (page) => page.root.querySelector('.ball');
  const reads = (read) => { globalThis.__journalMdReadPdf = jest.fn(read); return globalThis.__journalMdReadPdf; };
  const text = { ok: true, markdown: '# 从 PDF 读的', filename: 'A letter (PDF).md', pages: 12 };
  afterEach(() => { delete globalThis.__journalMdReadPdf; });

  test('保存：报页数和进度，交给后台存，说清来历', async () => {
    const page = await open({ save: none });
    const seen = [];
    reads(async (_req, _signal, onPage) => { onPage(3, 12); seen.push(page.card().querySelector('b').textContent, page.card().querySelector('[role="progressbar"]').getAttribute('aria-valuenow')); return text; });
    await page.press(ball(page));
    expect(page.sent.some((m) => m.type === MSG.SAVE_NOTE)).toBe(false);
    page.reply({ ok: true, filename: 'A letter (PDF).md' });
    await page.press(page.button(zh('cardSavePdf')));
    expect(seen).toEqual(['正在读 PDF：3/12 页', '25']);
    expect(page.sent.at(-1)).toEqual({ type: MSG.SAVE_NOTE, markdown: text.markdown, filename: text.filename });
    expect(page.tone()).toBe('good');
    expect(page.card().textContent).toMatch(new RegExp(`${zh('pdfTextSaved')}.*A letter \\(PDF\\)\\.md.*12 页`));
  });
  test('没存进去：说原因，重试时再存一次', async () => {
    const page = await open({ save: none });
    const read = reads(async () => text);
    await page.press(ball(page));
    page.reply({ ok: false, error: 'folder_permission', folder: 'Notes' });
    await page.press(page.button(zh('cardSavePdf')));
    expect(page.tone()).toBe('bad');
    page.reply({ ok: true, filename: 'x.md' });
    await page.press(page.button('重试'));
    expect(read).toHaveBeenCalledTimes(2);
    expect(page.tone()).toBe('good');
  });
  test('复制免费版：写明是哪个版本，不存文件；只要摘要时说的是复制', async () => {
    const page = await open();
    jest.spyOn(globalThis, 'MutationObserver').mockImplementation(() => ({ observe() {}, disconnect() {} }));
    mockExport.mockResolvedValue({ ...none, error: 'abstract_only', pdfUrl: '', openVersions: [{ kind: 'arxiv', url: 'https://arxiv.org/abs/1911.01234', textUrl: 'https://arxiv.org/pdf/1911.01234', repository: 'arXiv', version: 'submittedVersion' }] });
    const read = reads(async () => text);
    await page.press(ball(page), 'contextmenu');
    await wait(600);
    expect([...page.card().querySelectorAll('.does button')].map((b) => [b.textContent, b.className])).toEqual([[zh('cardCopyFree'), 'main'], [zh('stepOpenArxiv'), ''], [zh('cardCopyAbstract'), '']]);
    await page.press(page.button(zh('cardCopyFree')));
    expect(read.mock.calls[0][0].pdfUrl).toBe('https://arxiv.org/pdf/1911.01234');
    expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(text.markdown);
    expect(page.card().textContent).toMatch(/已复制 PDF 里的文字arXiv · 预印本。12 页.*和正式发表的版本有出入/);
    expect(page.sent.some((m) => m.type === MSG.SAVE_NOTE)).toBe(false);
  });
  test('读的时候能取消；断线先重试；登录页先打开 PDF；扫描版不叫人重试', async () => {
    const page = await open({ save: none });
    reads(() => new Promise(() => {}));
    await page.press(ball(page));
    await page.press(page.button(zh('cardSavePdf')));
    await page.press(page.root.querySelector('.card .cancel'));
    expect(page.card().textContent).toContain('已取消，没有保存');
    const buttons = async (error) => { reads(async () => ({ ok: false, error })); await page.press(ball(page)); await page.press(page.button(zh('cardSavePdf'))); return [...page.card().querySelectorAll('.does button')].map((b) => b.textContent + (b.className ? '*' : '')); };
    expect(await buttons('pdf_network')).toEqual(['重试*']);
    expect(page.card().textContent).toContain(zh('pdfFastErr_pdf_network'));
    expect(await buttons('pdf_not_pdf')).toEqual(['打开 PDF*', '重试']);
    expect(await buttons('pdf_no_text')).toEqual(['打开 PDF*']);
    expect(page.sent.some((m) => m.type === MSG.SAVE_NOTE)).toBe(false);
  });
});

test('问 AI 进行中：卡片写着正在备的是哪个问题，自己写的长问题只留开头', async () => {
  const page = await open();
  let finish;
  mockExport.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const panel = page.root.querySelector('.panel');
  const show = async () => { page.root.querySelector('[data-act="ask"]').dispatchEvent(new MouseEvent('mouseenter')); await wait(150); };
  await show();
  await page.press(panel.querySelector('[data-ask="method"]'));
  expect(page.tone()).toBe('working');
  expect(page.card().textContent).toContain('「怎么做的」备好后到');
  finish({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [] });
  await wait(50);
  await show();
  panel.querySelector('#question').value = '这篇文章里用到的统计检验方法是不是适合这么小的样本量，有没有更合适的';
  await page.press(panel.querySelector('form'), 'submit');
  expect(page.card().textContent).toContain('「这篇文章里用到的统计检验方法是不是适合这么小的样…」备好后到');
  finish({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [] });
  await wait(50);
});

test('隐藏：写进设置，能马上恢复；关掉以后快捷键仍然有提示', async () => {
  const page = await open();
  await page.press(page.root.querySelector('[data-act="hide"]'));
  expect(page.settings().showFab).toBe(false);
  await page.press(page.button('恢复'));
  expect(page.settings().showFab).toBe(true);
  await page.press(page.root.querySelector('[data-act="hide"]'));
  await page.hear({ type: MSG.EXPORT, action: 'download', toast: true });
  expect(page.root.querySelector('.spot').hidden).toBe(true);
  expect(page.tone()).toBe('good');
});

test('只有摘要：提醒语气，给「只存摘要」；其他失败能重试', async () => {
  let page = await open({ save: { ok: false, error: 'abstract_only', notices: [] } });
  await page.press(page.root.querySelector('.ball'));
  expect(page.tone()).toBe('warn');
  await page.press(page.button(zh('pageAbstract')));
  expect(page.sent.at(-1).allowAbstract).toBe(true);
  page = await open({ save: { ok: false, error: 'network' } });
  await page.press(page.root.querySelector('.ball'));
  expect(page.tone()).toBe('bad');
  await page.press(page.button('重试'));
  expect(page.sent).toHaveLength(2);
});

test('没有全文但别处有免费版本：卡片直接给链接', async () => {
  const openVersions = [{ kind: 'repository', url: 'https://repo.example.edu/x', version: 'acceptedVersion' }];
  const went = jest.spyOn(window, 'open').mockReturnValue(null);
  const page = await open({ save: { ok: false, error: 'no_content', notices: [], meta: { doi: '10.1/x' }, openVersions } });
  await page.press(page.root.querySelector('.ball'));
  expect(page.tone()).toBe('warn');
  expect(page.card().textContent).toContain(zh('paywallTitleFree'));
  expect(page.button(zh('pageAbstract'))).toBeUndefined();
  await page.press(page.button(zh('cardOpenFree')));
  expect(went).toHaveBeenCalledWith('https://repo.example.edu/x', '_blank', 'noopener');
});

test('设置里换语言，页面上的按钮跟着换；关掉的站点不放按钮', async () => {
  const page = await open();
  expect(page.root.querySelector('.ball').getAttribute('aria-label')).toBe('保存 Markdown');
  await chrome.storage.sync.set({ settings: { ...page.settings(), language: 'en' } });
  await wait(20);
  expect(page.root.querySelector('.ball').getAttribute('aria-label')).toBe('Save Markdown');
  expect((await open({ settings: { sites: { nature: false } } })).host).toBeNull();
});
