/** @jest-environment jsdom */
// 设置页：设置还没读完时点标签也要有反应；弹窗带 # 打开某一项仍然定位得到
const fs = require('fs');
const path = require('path');

const HTML = fs.readFileSync(path.join(__dirname, '../src/ui/options/options.html'), 'utf8');
const settle = () => new Promise((resolve) => { setTimeout(resolve, 60); });

async function open(hash = '') {
  jest.resetModules();
  window.history.replaceState(null, '', `/${hash}`);
  document.body.innerHTML = new DOMParser().parseFromString(HTML, 'text/html').body.innerHTML;
  let release;
  const ready = new Promise((resolve) => { release = resolve; });
  const read = async (keys) => { await ready; return keys && typeof keys === 'object' && !Array.isArray(keys) ? { ...keys } : {}; };
  const area = { get: (keys, done) => (done ? read(keys).then(done) : read(keys)), set: async () => {}, remove: async () => {} };
  global.chrome = {
    storage: { local: area, sync: area, onChanged: { addListener: () => {} } },
    runtime: { sendMessage: async () => ({}), getURL: (x) => x, getManifest: () => ({ version: '0' }), onMessage: { addListener: () => {} } },
    tabs: { create: () => {} },
  };
  window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
  require('../src/ui/options/options.js');
  await settle();
  return { active: () => document.querySelector('.panel.is-active').dataset.panel, finish: async () => { release(); await settle(); } };
}

afterAll(() => { delete global.chrome; });

test('a tab clicked before the settings are read opens, and stays open afterwards', async () => {
  const page = await open();
  const tab = document.querySelector('.nav-item[data-tab="advanced"]');
  tab.click();
  expect(page.active()).toBe('advanced');
  await page.finish();
  expect(document.getElementById('version').textContent).toBe('v0');
  expect(page.active()).toBe('advanced');
});

test.each(['elsevierKey', 'reset-settings'])('a link to #%s opens its tab and focuses it', async (id) => {
  const page = await open(`#${id}`);
  await page.finish();
  const field = document.getElementById(id);
  expect(page.active()).toBe(field.closest('[data-panel]').dataset.panel);
  expect(page.active()).not.toBe('save');
  expect(document.activeElement).toBe(field);
});
