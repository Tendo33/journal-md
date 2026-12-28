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

test('设置里换语言，页面上的按钮跟着换；关掉的站点不放按钮', async () => {
  const page = await open();
  expect(page.root.querySelector('.ball').getAttribute('aria-label')).toBe('保存 Markdown');
  await chrome.storage.sync.set({ settings: { ...page.settings(), language: 'en' } });
  await wait(20);
  expect(page.root.querySelector('.ball').getAttribute('aria-label')).toBe('Save Markdown');
  expect((await open({ settings: { sites: { nature: false } } })).host).toBeNull();
});
