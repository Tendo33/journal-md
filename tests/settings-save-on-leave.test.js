/** @jest-environment jsdom */
// 设置页：填完输入框直接关标签页、或刚贴完就切换后端，内容不能丢，也不能存错地方
const fs = require('fs');
const path = require('path');

const HTML = fs.readFileSync(path.join(__dirname, '../src/ui/options/options.html'), 'utf8');
const settle = (ms = 30) => new Promise((resolve) => { setTimeout(resolve, ms); });
let stored;

beforeEach(async () => {
  jest.resetModules();
  stored = { local: {}, sync: {} };
  const area = (name) => ({
    get: async (keys) => (keys && typeof keys === 'object' && !Array.isArray(keys) ? { ...keys, ...stored[name] } : { ...stored[name] }),
    set: async (values) => { Object.assign(stored[name], JSON.parse(JSON.stringify(values))); },
    remove: async () => {},
  });
  document.body.innerHTML = new DOMParser().parseFromString(HTML, 'text/html').body.innerHTML;
  global.chrome = {
    storage: { local: area('local'), sync: area('sync'), onChanged: { addListener: () => {} } },
    runtime: { sendMessage: async () => ({}), getURL: (x) => x, getManifest: () => ({ version: '0' }), onMessage: { addListener: () => {} } },
    tabs: { create: () => {} },
  };
  window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
  require('../src/ui/options/options.js');
  await settle(60);
});
afterEach(() => { Reflect.deleteProperty(document, 'visibilityState'); delete global.chrome; });

function type(id, value, inputType = 'insertText') {
  const field = document.getElementById(id);
  field.focus();
  field.value = value;
  field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }));
}
async function closeTab() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
}

test('closing the tab saves the field the cursor is still in', async () => {
  type('obsidianVault', 'My Notes');
  await closeTab();
  expect(stored.sync.settings.obsidianVault).toBe('My Notes');
});

test('closing the tab right after typing does not wait for the typing pause', async () => {
  type('customTags', 'paper');
  await closeTab();
  expect(stored.sync.settings.customTags).toBe('paper');
});

test('a pasted key is stored at once, under the provider it was pasted for', async () => {
  const [other] = [...document.querySelectorAll('input[name="pdfProvider"]')].filter((r) => !r.checked);
  const { value: current } = document.querySelector('input[name="pdfProvider"]:checked');
  type('pdfToken', 'test-key', 'insertFromPaste');
  await settle();
  other.checked = true;
  other.dispatchEvent(new Event('change', { bubbles: true }));
  await settle(450);
  expect(stored.local.pdfSettings).toEqual({ provider: other.value, tokens: { [current]: 'test-key' } });
});

test('pasting text that ends in a space leaves the field alone while you type on', async () => {
  type('obsidianVault', 'My ', 'insertFromPaste');
  await settle();
  expect(document.getElementById('obsidianVault').value).toBe('My ');
  type('obsidianVault', 'My Vault');
  await closeTab();
  expect(stored.sync.settings.obsidianVault).toBe('My Vault');
});
