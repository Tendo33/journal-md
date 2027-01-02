/** @jest-environment jsdom */
// 装好后的引导页：问一次 AI、存一篇、选位置；做完一步勾一步
import { ASKED_KEY } from '@utils/first-asks';
import { JOBS_KEY } from '@utils/export-jobs';
import { renderWelcome } from '@utils/welcome';
import { openPage, wait } from './helpers/page';

async function open({ vault = '', ...options } = {}) {
  const ui = openPage('<main></main>', options);
  await renderWelcome({ lang: options.lang || 'zh', name: 'X', icon: '', example: { url: 'https://x.test/', desc: '例子' }, shortcut: 'Alt+J', folderExample: 'Papers', load: async () => ({ obsidianVault: vault }), save: async () => {} });
  const done = () => [1, 2, 3, 4].filter((n) => ui.$(`step-${n}`).classList.contains('is-done'));
  const now = () => document.querySelector('[aria-current]')?.id;
  return { ...ui, done, now, site: () => document.querySelector('#sites [aria-pressed="true"]')?.dataset.site };
}

test('第二步就是问 AI：能先选好常用的网站，和弹窗里的是同一个选择', async () => {
  const ui = await open({ local: { askSite: 'kimi' } });
  expect(ui.text('step-2')).toMatch(/问一次 AI[\s\S]*只想问一段/);
  expect(ui.site()).toBe('kimi');
  await ui.click(document.querySelector('[data-site="claude"]'));
  expect([ui.site(), ui.local.askSite]).toEqual(['claude', 'claude']);
  await chrome.storage.local.set({ askSite: 'doubao' }); // 在弹窗里改了
  expect(ui.site()).toBe('doubao');
});

test('没选过时，中文页默认 DeepSeek，英文页默认 ChatGPT', async () => {
  expect((await open()).site()).toBe('deepseek');
  expect((await open({ lang: 'en' })).site()).toBe('chatgpt');
});

test('问过就勾上，说的是刚问的那种；引导打开之前问的不算', async () => {
  const ui = await open();
  await chrome.storage.local.set({ [ASKED_KEY]: { note: Date.now() - 1e6 } });
  expect(ui.done()).toEqual([]);
  await chrome.storage.local.set({ [ASKED_KEY]: { note: Date.now() } });
  expect(ui.done()).toEqual([1, 2]);
  expect(ui.now()).toBe('step-3');
  expect(ui.text('asked')).toContain('问题和正文已复制');
  await wait(3);
  await chrome.storage.local.set({ [ASKED_KEY]: { note: 1, passage: Date.now() } });
  expect(ui.text('asked')).toContain('选中的那段');
});

test('不问 AI 也能走完', async () => {
  const ui = await open({ vault: 'Notes' });
  expect(ui.done()).toEqual([4]);
  await chrome.storage.local.set({ [JOBS_KEY]: { a: { state: 'done', startedAt: Date.now(), updatedAt: Date.now(), result: { filename: 'a.md' } } } });
  expect(ui.done()).toEqual([1, 3, 4]);
  expect(ui.text('finish')).toContain('都好了');
});
