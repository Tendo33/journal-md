// 打开着的 PDF：在哪个网站上都能存、复制、提问；从文章页过去时，题录和没问出去的问题跟着过去
import { t } from '@config/i18n';
import { MSG } from '@utils/messages';
import { TRAIL_KEY, doiInText, doiInUrl, leaveTrail, mayBePdf, pdfName, showsPdf, trailOf, trailOfTab } from '@utils/open-pdf';
import { UNASKED_KEY } from '@utils/unasked';
import { isPageReader } from '@/background/message-guards';
import { createActionRunner } from '@/background/run-action';
import { openPage, src, wait } from './helpers/page';

const zh = (key, subs) => t('zh', key, subs);
const PDF = 'https://eprints.example.ac.uk/1/x.pdf';
const META = { title: 'Genomic prediction', authors: [{ name: 'Wei Li' }], year: 2025, journal: 'Nature', doi: '10.1038/x' };
const ARTICLE = 'https://www.nature.com/articles/s41586-1';
const FROM = { meta: META, ids: ['10.1038/x'], from: ARTICLE };

describe('认得出是哪一篇', () => {
  let store;
  beforeEach(() => {
    store = {};
    global.chrome = { storage: { session: { get: async (k) => ({ [k]: store[k] }), set: async (v) => Object.assign(store, v) } }, tabs: {} };
  });
  test('按 PDF 的地址认；登录后换了地址，就按为它打开的标签页认，之后新地址也认得', async () => {
    await leaveTrail([`${PDF}#page=2`], { ...FROM, tab: 7 });
    expect((await trailOf(PDF)).meta).toMatchObject({ title: META.title, url: ARTICLE });
    expect((await trailOf(PDF)).ids).toEqual(['10.1038/x', ARTICLE]);
    const moved = 'https://cdn.example.com/signed.pdf';
    expect(await trailOfTab({ id: 8, url: moved })).toBeNull(); // 别的标签页里的 PDF 不能安上这篇的题目
    expect((await trailOfTab({ id: 7, url: moved })).meta.title).toBe(META.title);
    expect((await trailOf(moved)).meta.title).toBe(META.title);
    store[TRAIL_KEY] = store[TRAIL_KEY].map((x) => ({ ...x, at: Date.now() - 31 * 60 * 1000 }));
    expect(await trailOfTab({ id: 7, url: 'https://other.example.com/y.pdf' })).toBeNull();
  });
  test('只留最近的 20 篇；没有会话存储的浏览器也不出错', async () => {
    for (let i = 0; i < 25; i++) await leaveTrail([`${PDF}?n=${i}`], FROM);
    expect(store[TRAIL_KEY]).toHaveLength(20);
    chrome.storage.session = undefined;
    await leaveTrail([PDF], FROM);
    expect(await trailOf(PDF)).toBeNull();
  });
  test.each([
    ['https://onlinelibrary.wiley.com/doi/pdf/10.1002/ABC.123', '10.1002/abc.123'],
    ['https://www.frontiersin.org/articles/10.3389/fgene.2020.1/pdf', '10.3389/fgene.2020.1'],
    ['https://link.springer.com/content/pdf/10.1186/s1.pdf', '10.1186/s1'],
    [PDF, ''],
  ])('地址里的 DOI %s', (url, doi) => expect(doiInUrl(url)).toBe(doi));
  test('第一页上写着两个 DOI 就不猜', () => {
    expect(doiInText('Published https://doi.org/10.1000/abc.1. All rights')).toBe('10.1000/abc.1');
    expect(doiInText('10.1000/a and 10.1000/b')).toBe('');
  });
  test('没有题录时的名字', () => {
    expect(pdfName({ url: PDF, title: 'Microsoft Word - Final draft.docx' })).toBe('Final draft');
    expect(pdfName({ url: 'https://a.org/My%20paper.pdf', title: 'untitled' })).toBe('My paper');
  });
});

test('问标签页自己是不是 PDF；没有授权的页面算不是', async () => {
  expect(await showsPdf(1, { executeScript: async () => [{ result: 'application/pdf' }] })).toBe(true);
  expect(await showsPdf(1, { executeScript: async () => [{ result: 'text/html' }] })).toBe(false);
  expect(await showsPdf(1, { executeScript: async () => { throw new Error('denied'); } })).toBe(false);
  expect([mayBePdf(PDF, false), mayBePdf('https://a.org/x', false), mayBePdf(ARTICLE, true), mayBePdf('chrome://newtab', false)]).toEqual([true, true, false, false]);
});

test('别的网站上的正文脚本只能要读 PDF 的脚本、报页数', () => {
  const sender = { id: 'ext', url: PDF, tab: { id: 1 } };
  expect(isPageReader(sender, 'ext', { type: MSG.PDF_READER })).toBe(true);
  expect(isPageReader(sender, 'ext', { type: MSG.EXPORT_PROGRESS })).toBe(true);
  for (const type of [MSG.SAVE_NOTE, MSG.EXPORT_PAGE, MSG.FETCH_PDF]) expect(isPageReader(sender, 'ext', { type })).toBe(false);
  expect(isPageReader({ ...sender, id: 'other' }, 'ext', { type: MSG.PDF_READER })).toBe(false);
});

describe('快捷键', () => {
  const run = (contentType, exportPdf = jest.fn(async () => ({ ok: true }))) => {
    const executeScript = jest.fn(async ({ func, args }) => (args ? [] : [{ result: func && contentType }]));
    const action = { setBadgeText: jest.fn(async () => {}), setBadgeBackgroundColor: jest.fn(async () => {}), setBadgeTextColor: jest.fn(async () => {}), setTitle: jest.fn(async () => {}) };
    return { exportPdf, executeScript, runner: createActionRunner({ tabs: {}, scripting: { executeScript }, action, timers: { setTimeout: () => {} }, describeError: async (e) => e, exportPdf }) };
  };
  test('在 PDF 上直接存；不是 PDF 的陌生网页照旧说不支持', async () => {
    const pdf = run('application/pdf');
    expect(await pdf.runner.run({ id: 1, url: PDF }, 'download')).toEqual({ ok: true });
    const html = run('text/html');
    expect((await html.runner.run({ id: 1, url: 'https://a.org/' }, 'download')).error).toBe('unsupported_page');
    expect(html.exportPdf).not.toHaveBeenCalled();
  });
  test('没存成：在页面上说原因', async () => {
    const { runner, executeScript } = run('application/pdf', async () => ({ ok: false, error: 'pdf_no_text' }));
    await runner.run({ id: 1, url: PDF }, 'download');
    expect(executeScript).toHaveBeenLastCalledWith(expect.objectContaining({ args: ['pdf_no_text'] }));
  });
});

describe('弹窗', () => {
  const TEXT = '# Genomic prediction\n\nPDF 里的正文';
  const good = { ok: true, markdown: TEXT, filename: 'a (PDF).md', route: 'pdf-text', notices: [{ code: 'pdf_text', pages: 12 }] };
  async function open({ url = PDF, type = 'application/pdf', session = {}, read = () => good, fast = () => ({}), save = () => ({ ok: true, filename: 'a (PDF).md', notices: good.notices, route: 'pdf-text' }), tab = {}, inspect = () => null, ...options } = {}) {
    jest.resetModules();
    const asked = [];
    const reply = async (m, id = 1) => { asked.push(m); return { [MSG.PING]: () => ({ ok: true }), [MSG.INSPECT]: () => inspect(id), [MSG.EXPORT]: read, [MSG.EXPORT_PAGE]: save, [MSG.PDF_FAST]: fast, [MSG.PDF_START]: () => ({ ok: true }), mcpGetStatus: () => ({ status: { state: 'disabled' } }) }[m.type || m.action]?.(m) ?? {}; };
    const page = { id: 1, index: 0, url, title: 'x.pdf', status: 'complete', active: true, ...tab };
    const ui = openPage(src('ui/popup/popup.html'), { ...options, chrome: {
      scripting: { executeScript: jest.fn(async () => [{ result: type }]) },
      tabs: { query: async () => [page], sendMessage: async (id, m) => reply(m, id), get: async () => ({ id: 5, url: ARTICLE }), update: jest.fn(async () => {}) },
      runtime: { sendMessage: reply },
    } });
    for (const [k, v] of Object.entries(session)) await chrome.storage.session.set({ [k]: v });
    require('@/ui/popup/popup.js');
    await wait(40);
    return { ...ui, asked, label: () => ui.$('save').querySelector('.label').textContent };
  }
  const trail = { [TRAIL_KEY]: [{ urls: [PDF], from: ARTICLE, tab: null, at: Date.now(), ids: ['10.1038/x', ARTICLE], meta: { ...META, url: ARTICLE } }] };
  const copied = () => navigator.clipboard.writeText.mock.calls.at(-1)?.[0];
  const ask = (ui) => ui.click(document.querySelector('[data-ask="trust"]'));

  test('陌生网站上的 PDF：能存、能复制，不显示没用的图片选项', async () => {
    const ui = await open();
    expect(ui.text('title')).toBe('x');
    expect(ui.text('masthead')).toBe('eprints.example.ac.uk');
    expect(ui.text('facts')).toContain(zh('pdfOpenHere'));
    expect(ui.$('images').closest('[hidden]')).toBeTruthy();
    expect(ui.$('pdf-fast')).toBeNull();
    await ui.click('save');
    expect(ui.asked.find((m) => m.type === MSG.EXPORT_PAGE)).toMatchObject({ url: PDF, target: 'download' });
    expect(ui.$('outcome').className).toContain('is-good');
    expect(ui.text('outcome')).toContain('12');
    await ui.click('copy');
    expect(copied()).toBe(TEXT);
  });
  test('陌生网页不是 PDF：照旧说不支持', async () => {
    expect((await open({ type: 'text/html' })).text('note')).toContain(zh('popupUnsupportedTitle'));
  });
  test('从文章页过来：标题、期刊、DOI 都在，没问出去的问题接着问，一下就带着全文打开 AI', async () => {
    const ui = await open({ session: { ...trail, [UNASKED_KEY]: [{ ids: ['10.1038/x'], question: '这篇的结论站得住吗？', preset: 'trust', others: [], why: 'unread', at: Date.now() }] }, local: { askSite: 'claude' } });
    expect(ui.text('title')).toBe(META.title);
    expect(ui.text('masthead')).toBe('Nature');
    expect(document.querySelector('.is-asked').dataset.ask).toBe('trust');
    expect(ui.$('bibtex')).toBeTruthy();
    await ask(ui);
    expect(copied()).toContain('PDF 里的正文');
    expect(chrome.tabs.create.mock.calls.map(([x]) => x.url)).toEqual(['https://claude.ai/new']);
  });
  test('在文章页上点开的 PDF：那一页写的正是这份 PDF 才用它的题录', async () => {
    const inspect = (url) => (id) => (id === 5 ? { ok: true, meta: META, ids: { doi: META.doi }, pdf: { url } } : null);
    expect((await open({ tab: { openerTabId: 5 }, inspect: inspect(PDF) })).text('title')).toBe(META.title);
    expect((await open({ tab: { openerTabId: 5 }, inspect: inspect('https://a.org/other.pdf') })).text('title')).toBe('x');
  });
  test('扫描版：说清楚，把文件交给 AI 时不再开一个一样的标签页；填了 Key 就能识别', async () => {
    const scan = { read: () => ({ ok: false, error: 'pdf_no_text' }), save: () => ({ ok: false, error: 'pdf_no_text' }) };
    let ui = await open({ ...scan, local: { askSite: 'claude' } });
    await ui.click('save');
    expect(ui.text('problem')).toContain(zh('scanTitle'));
    expect(ui.text('problem')).toContain(zh('scanNeedsKey'));
    expect(ui.label()).toBe('打开设置'); // 再试一次也还是没有文字
    await ask(ui);
    expect(ui.text('problem')).toContain('还没问出去');
    expect(ui.label()).toBe(zh('scanGo', { site: 'Claude' }));
    await ui.click('save');
    expect(copied()).toMatch(/^这篇的结论站得住吗[\s\S]*附件/);
    expect(chrome.tabs.create.mock.calls.map(([x]) => x.url)).toEqual(['https://claude.ai/new']);
    ui = await open({ ...scan, local: { pdfSettings: { provider: 'mineru', tokens: { mineru: 'fixture' } } } });
    await ui.click('save');
    expect(ui.label()).toBe(zh('pdfButton', { provider: 'MinerU' }));
    await ui.click('save');
    expect(ui.asked.find((m) => m.type === MSG.PDF_START).request).toMatchObject({ pdfUrl: PDF, pageUrl: PDF, meta: { title: 'x' } });
  });
  test('地址过期：叫人刷新，不说没有权限', async () => {
    const ui = await open({ read: () => ({ ok: false, error: 'pdf_http' }) });
    await ui.click('copy');
    expect(ui.text('problem')).toContain(zh('pdfGone'));
    expect(ui.$('refresh')).toBeTruthy();
  });
  test('文章页的 PDF 是登录页：点「打开 PDF」过去，题录和问题都留着', async () => {
    const info = { ok: true, siteId: 'nature', siteName: 'Nature', title: META.title, ids: { doi: META.doi }, routes: { dom: false, jats: true, open: true }, meta: META, pdf: { url: PDF } };
    const none = { ok: false, error: 'abstract_only', meta: META, notices: [], looked: 'yes', openVersions: [{ kind: 'pdf', url: 'https://a.org/1', pdfUrl: PDF, version: 'acceptedVersion' }] };
    const ui = await open({ url: ARTICLE, type: 'text/html', inspect: () => info, read: () => none, fast: () => ({ ok: false, error: 'pdf_no_text' }) });
    chrome.tabs.create.mockImplementation(async () => ({ id: 9 }));
    await ask(ui);
    expect(ui.label()).toBe(zh('askReadPdf', { site: 'DeepSeek' })); // 本页的 PDF 点一下就能试，先试它
    await ui.click('save');
    expect(ui.label()).toBe(zh('stepOpenFreePdf')); // 它是扫描版，免费的那份还没试过
    await ui.click('save');
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: PDF, active: false, openerTabId: 1, index: 1 });
    expect(chrome.tabs.update).toHaveBeenCalledWith(9, { active: true });
    const kept = await chrome.storage.session.get(null);
    expect(kept[TRAIL_KEY][0]).toMatchObject({ urls: [PDF], tab: 9, meta: { title: META.title } });
    expect(kept[UNASKED_KEY][0]).toMatchObject({ preset: 'trust', why: 'unread' });
  });
});
