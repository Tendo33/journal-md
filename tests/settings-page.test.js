// 设置页：改了就存、关页面也存、Key 存在本机且不会存错服务、链接能指到某一项、重置只动该动的
import { SITES, SITE_STATUS } from '@core/sites/registry';
import { openPage, src, wait } from './helpers/page';

async function open(options = {}) {
  jest.resetModules();
  const ui = openPage(src('ui/options/options.html'), options);
  require('@/ui/options/options.js');
  await wait(options.pause ?? 60);
  const change = async (el, value) => { if (typeof value === 'boolean') el.checked = value; else if (el.type === 'radio') el.checked = true; else el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); await wait(20); };
  const type = async (id, value, inputType = 'insertText') => { const field = ui.$(id); field.focus(); field.value = value; field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType })); await wait(10); };
  const leave = async () => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); await wait(20); };
  return { ...ui, change, type, leave, active: () => [...document.querySelectorAll('[data-panel]')].filter((p) => !p.hidden).map((p) => p.dataset.panel) };
}
afterEach(() => { Reflect.deleteProperty(document, 'visibilityState'); });

test('每项设置都在，每个支持的站点都有开关', async () => {
  const ui = await open();
  for (const id of ['saveImages', 'showFab', 'findOpenVersions', 'preferJats', 'appendBibtex', 'pdfToken', 'elsevierKey', 'obsidianVault', 'obsidianFolder', 'customTags', 'filenameTemplate', 'reset-settings', 'destination', 'row-language', 'row-themePreference', 'row-frontMatterStyle', 'row-pdfProvider']) expect([id, Boolean(ui.$(id))]).toEqual([id, true]);
  for (const site of SITES.filter((x) => x.status === SITE_STATUS.SUPPORTED)) expect([site.id, Boolean(ui.$(`site-${site.id}`))]).toEqual([site.id, true]);
});

test('改了就存；关一个站点不影响别的', async () => {
  const ui = await open();
  await ui.change(ui.$('site-pubmed'), false);
  await ui.change(ui.$('showFab'), false);
  expect(ui.settings()).toMatchObject({ showFab: false, sites: { pubmed: false, nature: true } });
  expect(ui.text('save-state')).toContain('已保存');
});

test('光标还在框里就关掉标签页，也会存', async () => {
  for (const id of ['obsidianVault', 'customTags']) {
    const ui = await open();
    await ui.type(id, 'My Notes');
    await ui.leave();
    expect(ui.settings()[id]).toBe('My Notes');
    Reflect.deleteProperty(document, 'visibilityState');
  }
});

test('贴进来的 Key 马上存，存在贴的那个服务名下，只在本机；平时看不见', async () => {
  const ui = await open();
  const { value: current } = document.querySelector('input[name="pdfProvider"]:checked');
  const other = document.querySelector('input[name="pdfProvider"]:not(:checked)');
  expect(ui.$('pdfToken').type).toBe('password');
  await ui.type('pdfToken', 'test-key', 'insertFromPaste');
  await ui.change(other, other.value);
  expect(ui.local.pdfSettings).toEqual({ provider: other.value, tokens: { [current]: 'test-key' } });
  expect(JSON.stringify(ui.settings())).not.toContain('test-key');
  expect(ui.$('pdfToken').value).toBe('');
  await ui.change(ui.$('elsevierKey'), 'els-key');
  expect(JSON.stringify(ui.local)).toContain('els-key');
});

test.each(['elsevierKey', 'reset-settings'])('链接指到 #%s：打开它所在的栏，光标放上去', async (id) => {
  const ui = await open({ hash: `#${id}` });
  expect(ui.active()).toEqual([ui.$(id).closest('[data-panel]').dataset.panel]);
  expect(ui.active()).not.toEqual(['save']);
  expect(document.activeElement).toBe(ui.$(id));
});

test('设置还没读完时点了别的栏，读完后留在那一栏', async () => {
  const ui = await open({ pause: 0 });
  for (let i = 0; i < 50 && !document.querySelector('[data-tab="advanced"]'); i++) await wait(2);
  document.querySelector('[data-tab="advanced"]').click();
  await wait(60);
  expect(ui.active()).toEqual(['advanced']);
});

test('重置：先确认；保存去处和 Key 留着，其他回到默认', async () => {
  const ui = await open({ settings: { obsidianVault: 'Notes', saveImages: true, customTags: 'ai', preferJats: false }, local: { pdfSettings: { provider: 'mineru', tokens: { mineru: 'k' } }, recentExports: [{ title: 'x' }] } });
  await ui.click('reset-settings');
  expect(ui.settings().customTags).toBe('ai');
  await ui.click([...document.querySelectorAll('dialog[open] button')].at(-1));
  await wait(30);
  expect(ui.settings()).toMatchObject({ obsidianVault: 'Notes', saveImages: true, customTags: '', preferJats: true });
  expect(ui.local).toMatchObject({ pdfSettings: { provider: 'mineru', tokens: { mineru: 'k' } }, recentExports: [{ title: 'x' }] });
});

test('英文界面里没有中文', async () => {
  await open({ lang: 'en' });
  const copy = document.body.cloneNode(true);
  copy.querySelectorAll('#row-language').forEach((x) => x.remove());
  expect(copy.textContent).not.toMatch(/\p{Script=Han}/u);
});
