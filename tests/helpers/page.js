// 在 jsdom 里打开一个扩展页面或网页，配一份假的 chrome
import fs from 'fs';
import path from 'path';

export const src = (file) => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
export const wait = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });

function storageArea(data, name, listeners) {
  const pick = (keys) => {
    if (keys == null) return { ...data };
    if (typeof keys === 'string') return keys in data ? { [keys]: data[keys] } : {};
    if (Array.isArray(keys)) return Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]]));
    return Object.fromEntries(Object.entries(keys).map(([k, fallback]) => [k, k in data ? data[k] : fallback]));
  };
  const tell = (changes) => listeners.forEach((f) => f(changes, name));
  return {
    data,
    get: async (keys, done) => (done ? done(pick(keys)) : pick(keys)),
    set: async (values, done) => { const copy = JSON.parse(JSON.stringify(values)); Object.assign(data, copy); tell(Object.fromEntries(Object.entries(copy).map(([k, newValue]) => [k, { newValue }]))); if (done) done(); },
    remove: async (keys) => { for (const k of [].concat(keys)) delete data[k]; },
  };
}

/** `chrome` 覆盖 chrome 的各个部分；`settings` 是存着的设置 */
export function openPage(html, { url = 'https://www.nature.com/articles/s41586-021-03819-2', hash = '', settings = {}, local = {}, chrome = {}, lang = 'zh' } = {}) {
  window.history.replaceState(null, '', window.location.pathname + hash);
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.querySelectorAll('script').forEach((x) => x.remove());
  document.querySelectorAll('html > :not(head):not(body)').forEach((x) => x.remove());
  document.head.innerHTML = '';
  document.body.innerHTML = parsed.body.innerHTML;
  window.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
  window.close = () => {};
  global.ResizeObserver = class { observe() {} disconnect() {} };
  global.CSS = { escape: (s) => s };
  global.fetch = jest.fn(async () => { throw new Error('offline'); });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
  window.HTMLDialogElement.prototype.close = function close(value) { this.removeAttribute('open'); this.returnValue = value; this.dispatchEvent(new Event('close')); };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: jest.fn(async () => {}) } });
  const listeners = [];
  global.chrome = {
    i18n: { getUILanguage: () => (lang === 'zh' ? 'zh-CN' : 'en'), getMessage: () => '' },
    commands: { getAll: async () => [{ name: 'export-markdown', shortcut: 'Alt+Shift+J' }] },
    downloads: { show: jest.fn() },
    ...chrome,
    scripting: { executeScript: jest.fn(async () => []), ...chrome.scripting },
    tabs: {
      query: async () => [{ id: 1, url, title: 'T', status: 'complete' }], get: async () => ({ id: 1, url, status: 'complete' }), create: jest.fn(async () => {}), update: jest.fn(async () => {}), reload: jest.fn(async () => {}),
      sendMessage: jest.fn(async () => ({})), onUpdated: { addListener: () => {}, removeListener: () => {} }, ...chrome.tabs,
    },
    runtime: { id: 'x', lastError: null, getManifest: () => ({ version: '1.0' }), getURL: (p) => `chrome-extension://x/${p}`, openOptionsPage: jest.fn(), sendMessage: jest.fn(async () => ({})), onMessage: { addListener: jest.fn(), removeListener: () => {} }, ...chrome.runtime },
    storage: {
      sync: storageArea({ settings: { language: lang, ...settings } }, 'sync', listeners), local: storageArea(local, 'local', listeners), session: storageArea({}, 'session', listeners),
      onChanged: { addListener: (f) => listeners.push(f), removeListener: (f) => { listeners.splice(listeners.indexOf(f), 1); } },
    },
  };
  const $ = (id) => document.getElementById(id);
  return {
    $,
    settings: () => global.chrome.storage.sync.data.settings,
    local: global.chrome.storage.local.data,
    click: async (id) => { const el = typeof id === 'string' ? $(id) : id; el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true })); await wait(10); },
    text: (id) => ($(id) && !$(id).closest('[hidden]') ? $(id).textContent : null),
  };
}
