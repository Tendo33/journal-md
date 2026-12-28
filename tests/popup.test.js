// 弹窗从打开到出结果的整条路：认文章、保存、复制、只有摘要时的几条路、PDF、失败后的下一步
import { t } from '@config/i18n';
import { MSG } from '@utils/messages';
import { openPage, src, wait } from './helpers/page';

const zh = (key, subs) => t('zh', key, subs);
const META = { title: 'Genomic prediction', authors: [{ name: 'Wei Li' }], year: 2025, journal: 'Nature', doi: '10.1038/x' };
const INFO = { ok: true, siteId: 'nature', siteName: 'Nature', title: META.title, ids: { doi: META.doi, pmid: '4' }, routes: { dom: true, jats: true }, meta: META, pdf: { url: 'https://www.nature.com/articles/s41586-021-03819-2.pdf' } };

async function open({ info = INFO, save = () => ({ ok: true, filename: 'a.md', downloadId: 9, route: 'dom-nature', notices: [] }), read = () => ({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [] }), start = () => ({ ok: true }), chrome: extra = {}, ...options } = {}) {
  jest.resetModules();
  const asked = [];
  const answer = {
    [MSG.INSPECT]: () => (typeof info === 'function' ? info() : info), [MSG.EXPORT]: read, [MSG.EXPORT_PAGE]: save, [MSG.PDF_START]: start,
    [MSG.PDF_FAST]: () => ({ ok: true, filename: 'fast.md', pages: 12, downloadId: 3 }), mcpGetStatus: () => ({ success: true, status: { state: 'disabled' } }),
  };
  const reply = async (message) => { asked.push(message); return (answer[message.type || message.action] || (() => ({})))(message); };
  const ui = openPage(src('ui/popup/popup.html'), { ...options, chrome: { ...extra, tabs: { sendMessage: async (_id, m) => reply(m), ...extra.tabs }, runtime: { sendMessage: reply } } });
  require('@/ui/popup/popup.js');
  await wait(30);
  return { ...ui, saves: () => asked.filter((m) => m.type === MSG.EXPORT_PAGE), asked };
}
const label = (ui) => ui.$('save').querySelector('.label').textContent;
const usable = (ui, id) => Boolean(ui.$(id)) && !ui.$(id).closest('[hidden]');

test('文章页：期刊名、标题、编号、全文从哪来，一个主按钮；次要操作都在', async () => {
  const ui = await open();
  expect(ui.text('masthead')).toBe('Nature');
  expect(ui.text('note')).toContain(META.title);
  expect(ui.text('facts')).toContain('10.1038/x');
  for (const id of ['save', 'copy', 'preview', 'images', 'obsidian', 'bibtex', 'pdf-fast', 'settings', 'change']) expect([id, usable(ui, id)]).toEqual([id, true]);
  expect(usable(ui, 'pdf')).toBe(false); // 没填 Key 时不给第三方解析
  expect(ui.$('save').querySelector('kbd').textContent).toContain('Alt+Shift+J');
  expect(ui.asked.some((m) => m.type === MSG.FETCH_JATS)).toBe(false); // 打开弹窗不联网
});

test('保存：一次点击，结果就在按钮的位置，带文件名', async () => {
  const ui = await open();
  await ui.click('save');
  expect(ui.saves()).toEqual([expect.objectContaining({ target: 'download', tabId: 1, allowAbstract: false })]);
  expect(ui.text('outcome')).toContain('已保存');
  expect(ui.text('outcome')).toContain('a.md');
  await ui.click('open');
  expect(chrome.downloads.show).toHaveBeenCalledWith(9);
});

test('复制：写进剪贴板，按钮上告诉多少 token；BibTeX 也能直接复制', async () => {
  const ui = await open();
  await ui.click('copy');
  expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith('# 正文');
  expect(ui.text('copy')).toMatch(/已复制.*token/);
  await ui.click('bibtex');
  expect(navigator.clipboard.writeText.mock.calls.at(-1)[0]).toContain('@article{li2025genomic');
  expect(ui.text('bibtex')).toBe(zh('popupQuickBibtexCopied'));
});

describe('只有摘要', () => {
  const abstract = { ok: false, error: 'abstract_only', meta: { doi: '10.1016/j.cell.1' }, fullTextUrl: 'https://doi.org/x', notices: [], openVersions: [{ url: 'https://repo.example.edu/x', pdfUrl: 'https://repo.example.edu/x.pdf', version: 'acceptedVersion' }] };
  test('最可行的一条当主按钮，其余列在下面；点「只存摘要」就存摘要', async () => {
    const ui = await open({ save: ({ allowAbstract }) => (allowAbstract ? { ok: true, filename: 'abs.md', abstractOnly: true, notices: [{ code: 'abstract_only' }] } : abstract) });
    await ui.click('save');
    expect(ui.text('problem')).toContain(zh('paywallTitle'));
    expect(ui.$('problem').className).toContain('is-warn');
    expect(label(ui)).toBe(zh('stepOpenFree'));
    for (const id of ['way-key', 'way-pdf-fast', 'way-abstract', 'try-again', 'back']) expect([id, usable(ui, id)]).toEqual([id, true]);
    await ui.click('way-abstract');
    expect(ui.saves().at(-1).allowAbstract).toBe(true);
    expect(ui.$('outcome').className).toContain('is-warn');
    expect(ui.text('outcome')).toContain('abs.md');
  });
  test('点主按钮打开免费版本；「返回」回到文章', async () => {
    const ui = await open({ save: () => abstract });
    await ui.click('save');
    await ui.click('back');
    expect(ui.text('problem')).toBeNull();
    await ui.click('save');
    await ui.click('save');
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'https://repo.example.edu/x' });
  });
});

describe('PDF', () => {
  const key = { pdfSettings: { provider: 'mineru', tokens: { mineru: 'fixture' } } };
  test('本机快速解析：不经过第三方，结果写页数', async () => {
    const ui = await open();
    await ui.click('pdf-fast');
    expect(chrome.scripting.executeScript).toHaveBeenCalledWith({ target: { tabId: 1 }, files: ['pdf-fast.js'] });
    expect(ui.text('outcome')).toContain('fast.md');
    expect(ui.text('outcome')).toContain('12');
  });
  test('填好 Key 才有第三方解析；进度单独一行，不耽误保存', async () => {
    const ui = await open({ local: key });
    await ui.click('pdf');
    expect(ui.asked.find((m) => m.type === MSG.PDF_START).request.pdfUrl).toBe(INFO.pdf.url);
    expect(usable(ui, 'pdf-task')).toBe(true);
    await ui.click('save');
    expect(ui.text('outcome')).toContain('a.md');
  });
  test('没开始就失败：说原因，能重试', async () => {
    const ui = await open({ local: key, start: () => ({ ok: false, code: 'NETWORK' }) });
    await ui.click('pdf');
    expect(ui.$('pdf-task').querySelector('.bad')).toBeTruthy();
    await ui.click('pdf-again');
    expect(ui.asked.filter((m) => m.type === MSG.PDF_START)).toHaveLength(2);
  });
});

test('失败：主按钮变成「重试」，不显示内部错误码；成功后换成结果', async () => {
  let fail = true;
  const ui = await open({ save: () => (fail ? { ok: false, error: 'no_content' } : { ok: true, filename: 'a.md', notices: [] }) });
  await ui.click('save');
  expect(label(ui)).toBe('重试');
  expect(ui.text('problem')).not.toContain('no_content');
  expect(usable(ui, 'diagnostics')).toBe(true);
  fail = false;
  await ui.click('save');
  expect(ui.text('outcome')).toContain('a.md');
});

test('页面读不到：给刷新按钮；安装前就开着的页面先补注入一次', async () => {
  let calls = 0;
  const late = await open({ info: () => { calls += 1; if (calls === 1) throw new Error('Receiving end does not exist'); return INFO; } });
  expect(chrome.scripting.executeScript).toHaveBeenCalledWith({ target: { tabId: 1 }, files: ['content.js'] });
  expect(usable(late, 'save')).toBe(true);
  const ui = await open({ info: () => { throw new Error('x'); } });
  expect(usable(ui, 'save')).toBe(false);
  await ui.click('refresh');
  expect(chrome.tabs.reload).toHaveBeenCalled();
});

test('不支持的页面、关掉的站点：说清楚，站点关了带去设置', async () => {
  let ui = await open({ url: 'https://example.com/' });
  expect(ui.text('note')).toContain(zh('popupUnsupportedTitle'));
  expect(usable(ui, 'save')).toBe(false);
  ui = await open({ settings: { sites: { nature: false } } });
  await ui.click('sites');
  expect(chrome.tabs.create.mock.calls[0][0].url).toContain('options.html#page');
});

test('英文界面里没有中文', async () => {
  const ui = await open({ lang: 'en', save: () => ({ ok: false, error: 'abstract_only', meta: META, fullTextUrl: 'https://doi.org/x', notices: [] }) });
  await ui.click('save');
  expect(document.body.textContent).not.toMatch(/\p{Script=Han}/u);
});
