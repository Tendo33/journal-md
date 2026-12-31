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
  const ui = openPage('<p>article</p>', { ...options, chrome: { runtime: { sendMessage: async (m) => { sent.push(m); return save; }, onMessage: { addListener: (f) => { hear = f; } } } } });
  require('@/content/index.js');
  await wait(20);
  const host = document.getElementById('journal-md-page-button');
  const root = host && host.shadowRoot;
  const press = async (el, type = 'click') => { const e = new MouseEvent(type, { bubbles: true, cancelable: true }); el.dispatchEvent(e); await wait(20); return e; };
  const card = () => root.querySelector('.card');
  return { ...ui, sent, host, root, press, card, tone: () => (card().hidden ? '' : card().dataset.tone), hear: (message) => new Promise((resolve) => { hear(message, {}, resolve); }), button: (text) => [...card().querySelectorAll('.does button')].find((b) => b.textContent === text) };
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
  expect(page.tone()).toBe('warn'); // 公式只是图片，AI 读不到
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
