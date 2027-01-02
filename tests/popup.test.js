// 弹窗从打开到出结果的整条路：认文章、保存、复制、只有摘要时的几条路、PDF、失败后的下一步
import { t } from '@config/i18n';
import { MSG } from '@utils/messages';
import { openPage, src, wait } from './helpers/page';

const zh = (key, subs) => t('zh', key, subs);
const META = { title: 'Genomic prediction', authors: [{ name: 'Wei Li' }], year: 2025, journal: 'Nature', doi: '10.1038/x' };
const INFO = { ok: true, siteId: 'nature', siteName: 'Nature', title: META.title, ids: { doi: META.doi, pmid: '4' }, routes: { dom: true, jats: true }, meta: META, pdf: { url: 'https://www.nature.com/articles/s41586-021-03819-2.pdf' } };

async function open({ picked = () => null, info = INFO, save = () => ({ ok: true, filename: 'a.md', downloadId: 9, route: 'dom-nature', notices: [] }), read = () => ({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [] }), start = () => ({ ok: true }), fast = () => ({ ok: true, filename: 'fast.md', pages: 12, downloadId: 3 }), near = null, chrome: extra = {}, ...options } = {}) {
  jest.resetModules();
  const asked = [];
  const answer = {
    [MSG.INSPECT]: () => (typeof info === 'function' ? info() : info), [MSG.EXPORT]: read, [MSG.EXPORT_PAGE]: save, [MSG.PDF_START]: start,
    selectedPassage: picked, [MSG.PDF_FAST]: fast, [MSG.FIND_OPEN_TAB]: () => near, mcpGetStatus: () => ({ success: true, status: { state: 'disabled' } }),
  };
  const reply = async (message) => { asked.push(message); return (answer[message.type || message.action] || (() => ({})))(message); };
  const ui = openPage(src('ui/popup/popup.html'), { ...options, chrome: { ...extra, tabs: { sendMessage: async (_id, m) => reply(m), ...extra.tabs }, runtime: { sendMessage: reply } } });
  require('@/ui/popup/popup.js');
  await wait(30);
  return { ...ui, saves: () => asked.filter((m) => m.type === MSG.EXPORT_PAGE), asked };
}
const label = (ui) => ui.$('save').querySelector('.label').textContent;
const usable = (ui, id) => Boolean(ui.$(id)) && !ui.$(id).closest('[hidden]');

test('网站上没有这一页：给两条去处，不说右键菜单也能导出', async () => {
  const ui = await open({ info: { ok: false, error: 'page_missing' } });
  expect(ui.text('note')).toContain('网站上没有这一页');
  expect(ui.$('by-doi').href).toMatch(/^https:\/\/doi\.org\/10\./);
  expect(ui.$('site-home')).toBeTruthy();
  expect(ui.$('refresh')).toBeNull();
  expect(ui.$('shortcut').hidden).toBe(true);
});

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

test('图片勾选框写明只管导出；存进 Obsidian 时图片只在下载 .md 时有用', async () => {
  expect((await open()).$('images').parentElement.textContent).toBe('导出时下载图片');
  expect((await open({ settings: { obsidianVault: 'Notes' } })).$('images').parentElement.textContent).toBe('下载文件时带上图片');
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

test('复制：写进剪贴板，按钮上告诉多少字；BibTeX 也能直接复制', async () => {
  const ui = await open();
  await ui.click('copy');
  expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith('# 正文');
  expect(ui.text('copy')).toMatch(/已复制 · 约 [\d.]+ (万)?字/);
  await ui.click('bibtex');
  expect(navigator.clipboard.writeText.mock.calls.at(-1)[0]).toContain('@article{li2025genomic');
  expect(ui.text('bibtex')).toBe(zh('popupQuickBibtexCopied'));
});

describe('问 AI', () => {
  const LONG = ['# T', ...['Abstract', '1 Introduction', '2 Method', '3 Results', 'References'].map((x) => `## ${x}\n\n${`About ${x}. `.repeat(1500)}`)].join('\n\n');
  const read = () => ({ ok: true, markdown: LONG, filename: 'a.md', notices: [] });
  const ask = (ui, preset) => ui.click(document.querySelector(`[data-ask="${preset}"]`));
  const copied = () => navigator.clipboard.writeText.mock.calls.at(-1)?.[0];

  test('点一个问题：带上需要的章节和省略说明，再打开选好的网站；网址里没有内容', async () => {
    const ui = await open({ read, local: { askSite: 'claude' } });
    expect(ui.text('ask')).toContain('复制并打开');
    expect(ui.text('ask')).toContain('再粘贴'); // 网站是空着打开的：离开之前就说
    await ask(ui, 'method');
    expect(copied()).toMatch(/^这篇用了什么方法？.*\n\n---\n\n# T/);
    expect(copied()).toContain('About 2 Method');
    expect(copied()).not.toContain('About References');
    expect(copied()).toMatch(/没有带上的部分：.*3 Results；References/);
    expect(chrome.tabs.create).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://claude.ai/new' }));
  });

  describe('页面上选中了一段', () => {
    const picked = (m) => (m.question ? { text: `${m.question}\n\n> 这段\n`, more: '还带上了它所在的一节。' } : { text: 'A passage in English.', kind: 'foreign' });
    const box = () => document.querySelector('.ask-passage');

    test('打开就只问这段；文字向页面要，再打开网站', async () => {
      const ui = await open({ picked });
      expect(box().hidden).toBe(false);
      expect(ui.text('ask-quote')).toBe('A passage in English.');
      await ask(ui, 'translate');
      expect(copied()).toMatch(/译成通顺的中文[\s\S]*> 这段/);
      expect(ui.asked.some((m) => m.type === MSG.EXPORT)).toBe(false);
      expect(chrome.tabs.create).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://chat.deepseek.com/' }));
    });

    test('没选中：提一句可以只问一段；这一页答不上来就不提；问过一段以后不再提', async () => {
      const tip = () => { const p = document.querySelector('.ask-tip'); return p.hidden ? '' : p.textContent; };
      let ui = await open({ read });
      expect(tip()).toContain('只想问一段');
      expect(ui.local.askedAbout).toEqual({ tips: 1 });
      await ask(ui, 'method');
      expect(ui.local.askedAbout.note).toBeGreaterThan(0);
      await open({ picked: () => Promise.reject(new Error('no page script')) });
      expect(tip()).toBe('');
      ui = await open({ picked });
      expect(tip()).toBe('');
      await ask(ui, 'translate');
      expect(ui.local.askedAbout.passage).toBeGreaterThan(0);
      await open({ local: { askedAbout: ui.local.askedAbout } });
      expect(tip()).toBe('');
    });

    test('改问全文：换回平时的问题，带上正文', async () => {
      const ui = await open({ picked, read });
      await ui.click('ask-whole');
      expect(box().hidden).toBe(true);
      await ask(ui, 'method');
      expect(copied()).toContain('About 2 Method');
    });

    test('页面答不上来：只带这段也问得出去，并说清只有这段；只复制时说在被点的问题上', async () => {
      const ui = await open({ picked: (m) => (m.question ? Promise.reject(new Error('gone')) : picked(m)), local: { askSite: 'none' } });
      await ask(ui, 'clear');
      expect(copied()).toMatch(/《Genomic prediction》[\s\S]*> A passage in English\.[\s\S]*只有选中的这段，不是全文/);
      expect(chrome.tabs.create).not.toHaveBeenCalled();
      expect(document.querySelector('.is-asked').textContent).toContain('问题和选中的这段已复制');
    });
  });

  test('自己写的问题；换成「只复制」就不打开网站，选择记得住', async () => {
    const ui = await open({ read });
    await ui.click('ask-site');
    expect(ui.$('question').closest('[hidden]')).toBeTruthy();
    await ui.click(document.querySelector('[data-site="none"]'));
    expect(ui.$('question').closest('[hidden]')).toBe(null);
    expect(ui.$('ask-site').getAttribute('aria-expanded')).toBe('false');
    ui.$('question').value = 'Which method was used?';
    ui.$('question').dispatchEvent(new Event('input'));
    ui.$('ask').dispatchEvent(new Event('submit', { cancelable: true }));
    await wait(20);
    expect(copied()).toMatch(/^Which method was used\?/);
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(ui.text('ask')).toMatch(/已复制.*去 AI 里粘贴/);
    expect(ui.local.askSite).toBe('none');
  });

  test('正文不完整：先说缺什么，不直接跳走；看过后仍能打开', async () => {
    const ui = await open({ read: () => ({ ...read(), abstractOnly: true, notices: [{ code: 'abstract_only' }] }) });
    await ask(ui, 'trust');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(ui.text('problem')).toContain('已复制，但不完整');
    await ui.click('open-ai');
    expect(chrome.tabs.create).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://chat.deepseek.com/' }));
  });

  test('问完了但内容不全：结果排在最前，导出、复制、挑章节收成一排；关掉结果后还原', async () => {
    const ui = await open({ read: () => ({ ...read(), abstractOnly: true, notices: [{ code: 'abstract_only' }] }), local: { askSite: 'claude' } });
    const order = () => [...ui.$('stage').querySelectorAll('#save, #problem')].map((x) => x.id).join();
    expect(order()).toBe('save,problem');
    document.querySelector('[data-ask="method"]').click();
    await wait(40);
    expect(ui.text('problem')).toContain('已复制，但不完整');
    expect(order()).toBe('problem,save');
    expect(['save', 'copy', 'preview'].map((id) => ui.$(id).textContent)).toEqual(['导出', '复制', '挑章节']);
    expect(ui.$('save').title).toBe('导出 Markdown');
    ui.$('save').focus();
    ui.$('save').click();
    await wait(40);
    expect(order()).toBe('save,problem');
    expect(ui.$('copy').textContent).toBe('复制 Markdown');
  });

  describe('弹窗最多 600px：放不下时让位，不用滚动', () => {
    /** 假的高度：每样东西多高，让位后省多少 */
    const crowd = (need) => {
      const main = document.querySelector('main');
      const pop = document.querySelector('.pop');
      const has = (name) => pop.classList.contains(name);
      Object.defineProperty(main, 'clientHeight', { configurable: true, value: 500 });
      Object.defineProperty(main, 'scrollHeight', { configurable: true, get: () => need.px - (document.querySelector('.ask.is-tight') ? 60 : 0) - (document.querySelector('.rest').hidden ? 40 : 0) - (has('is-lean') ? 40 : 0) - (has('is-slim') ? 30 : 0) - (has('is-cut') ? 40 : 0) });
    };
    const redraw = async () => { document.querySelector('#copy').click(); await wait(40); };
    const steps = () => ['is-low', 'is-slim', 'is-lean', 'is-cut'].filter((x) => document.querySelector('.pop').classList.contains(x)).join();

    test.each([[500, false, ''], [560, true, ''], [600, true, 'is-low'], [620, true, 'is-low,is-slim'], [670, true, 'is-low,is-slim,is-lean'], [900, true, 'is-low,is-slim,is-lean,is-cut']])('要 %ipx', async (px, tight, want) => {
      const ui = await open();
      crowd({ px });
      await redraw();
      expect([ui.$('ask').classList.contains('is-tight'), steps()]).toEqual([tight, want]);
      expect(document.querySelector('.foot').contains(ui.$('bibtex'))).toBe(want !== '');
    });

    test('有地方了就还原，焦点不丢', async () => {
      const ui = await open();
      const need = { px: 900 };
      crowd(need);
      await redraw();
      ui.$('bibtex').focus();
      need.px = 500;
      await redraw();
      expect(steps()).toBe('');
      expect(document.querySelector('.rest').contains(ui.$('bibtex'))).toBe(true);
      expect(document.activeElement.id).toBe('bibtex');
    });
  });

  test('进行中：写明会打开哪个网站；会关掉这个小窗的入口先不让点，做完恢复', async () => {
    let finish;
    const ui = await open({ read: () => new Promise((resolve) => { finish = resolve; }), local: { askSite: 'claude' } });
    ui.$('question').value = '样本量多少？';
    ui.$('question').dispatchEvent(new Event('input'));
    ui.$('ask').dispatchEvent(new Event('submit', { cancelable: true }));
    await wait(20);
    expect(ui.text('ask')).toContain('备好后到 Claude 粘贴');
    expect(document.querySelector('.ask-hint').nextElementSibling.contains(ui.$('question'))).toBe(true); // 进度写在这个问题旁边
    expect(ui.$('question').readOnly).toBe(true);
    const away = () => [ui.$('settings').closest('header').inert, [...document.querySelector('.foot').children].every((x) => x.inert || x.contains(ui.$('bibtex'))), !ui.$('change')];
    expect(away()).toEqual([true, true, true]);
    finish({ ok: false, error: 'abstract_only', looked: 'yes' });
    await wait(20);
    expect(away().slice(0, 2)).toEqual([false, false]);
    expect(ui.$('ask').textContent).not.toContain('备好后到');
  });

  test('进行中：进度条画在点的那一行；速度稳定时说大概还要多久，按钮和焦点都不动；做完就收起', async () => {
    let finish;
    const ui = await open({ read: () => new Promise((resolve) => { finish = resolve; }), local: { askSite: 'claude' } });
    const now = jest.spyOn(Date, 'now');
    let at = 1e12;
    now.mockImplementation(() => at);
    const tables = async (done) => { at += 600; chrome.runtime.onMessage.addListener.mock.calls.forEach(([hear]) => hear({ type: MSG.EXPORT_PROGRESS, stage: 'tables', done, total: 30 }, { tab: { id: 1 } })); await wait(1); };
    document.querySelector('[data-ask="method"]').click();
    await wait(20);
    expect(ui.$('ask').classList.contains('is-counted')).toBe(false); // 还不知道有多少：不画
    ui.$('ask-cancel').focus();
    for (let i = 1; i <= 7; i += 1) await tables(i);
    expect(ui.$('ask').classList.contains('is-counted')).toBe(true);
    expect(Number(ui.$('ask').style.getPropertyValue('--done'))).toBeCloseTo(7 / 30);
    expect(document.querySelector('.ask-after').textContent).toMatch(/^约还要 15 秒 · 关掉这个小窗会停下/);
    expect(document.activeElement).toBe(ui.$('ask-cancel'));
    now.mockRestore();
    finish({ ok: false, error: 'unknown' });
    await wait(20);
    expect(ui.$('ask').classList.contains('is-counted')).toBe(false);
    expect(document.querySelector('.ask-after').textContent).not.toContain('约还要');
  });

  describe('没问成的问题，回来还在', () => {
    const ID = '10.1038/x';
    const left = (what) => chrome.storage.session.set({ unasked: [{ ids: [ID], at: Date.now(), others: [], ...what }] });
    const kept = async () => (await chrome.storage.session.get('unasked')).unasked || [];
    /** 弹窗在同一个浏览器里再打开一次；带着另一次留下的问题 */
    const back = async (what, options = {}) => {
      const query = async () => { if (what) await left(what); return [{ id: 1, url: 'https://www.nature.com/articles/s41586-021-03819-2', title: 'T', status: 'complete' }]; };
      const ui = await open({ read, ...options, chrome: { tabs: { query } } });
      await wait(30);
      return ui;
    };

    test('点过的问题：写在那一行，点一下接着问；问出去就不再提', async () => {
      const ui = await back({ question: 'q', preset: 'method', why: 'unread' });
      const row = document.querySelector('.is-asked');
      expect(row.dataset.ask).toBe('method');
      expect(row.textContent).toContain('上次没取到正文，点这里接着问');
      await ask(ui, 'method');
      expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
      expect(await kept()).toEqual([]);
    });

    test('自己写的：放回输入框，光标也在，按回车就问', async () => {
      const ui = await back({ question: '样本量多少？', why: 'typed' });
      expect(ui.$('question').value).toBe('样本量多少？');
      expect(document.activeElement).toBe(ui.$('question'));
      expect(ui.text('ask')).toContain('上次写到这里，按回车接着问');
      expect(document.querySelector('.is-asked')).toBe(null);
    });

    test('边写边留；清空了就不留', async () => {
      const ui = await back();
      const type = async (text) => { ui.$('question').value = text; ui.$('question').dispatchEvent(new Event('input')); await wait(10); };
      await type('为什么');
      expect(await kept()).toEqual([expect.objectContaining({ question: '为什么', why: 'typed', ids: expect.arrayContaining([ID]) })]);
      await type('');
      expect(await kept()).toEqual([]);
    });

    test('没取到全文：留着，点「返回」才算不问了', async () => {
      const ui = await back(null, { read: () => ({ ok: false, error: 'abstract_only', looked: 'yes' }) });
      await ask(ui, 'method');
      expect(await kept()).toEqual([expect.objectContaining({ preset: 'method', why: 'unread' })]);
      await ui.click('back');
      expect(await kept()).toEqual([]);
    });
  });

  test.each([
    ['PubMed 页，全文来自 Europe PMC', { route: 'jats-europepmc', notices: [{ code: 'pubmed_fulltext' }] }],
    ['本页只有摘要，全文是录用稿', { route: 'jats-europepmc', notices: [{ code: 'open_version', kind: 'pmc', version: 'acceptedVersion' }] }],
    ['全文来自 Elsevier 接口', { route: 'xml-elsevier', notices: [{ code: 'elsevier_fulltext' }] }],
    ['出版商自己的 XML', { route: 'jats-plos', notices: [] }],
  ])('只是换了来源、没少内容：直接打开，不说不完整（%s）', async (_name, result) => {
    const ui = await open({ read: () => ({ ...read(), ...result }) });
    await ask(ui, 'trust');
    expect(ui.text('problem')).toBe(null);
    expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
  });

  test('公式或表格只是图片：AI 只看文字会漏掉，先说', async () => {
    const ui = await open({ read: () => ({ ...read(), notices: [{ code: 'table_image', count: 2 }] }) });
    await ask(ui, 'data');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(ui.text('problem')).toMatch(/已复制，但不完整.*有 2 张表格是图片/);
  });

  test('表格只是图片：连图片一起打开', async () => {
    const urls = ['https://pub.test/t1.jpg'];
    const md = '# 题目\n\n## Results\n\n![Table 1](https://pub.test/t1.jpg)\n';
    const ui = await open({ read: () => ({ ...read(), markdown: md, notices: [{ code: 'table_image', count: 1, urls }] }) });
    await ask(ui, 'data');
    await ui.click('open-files');
    expect(chrome.tabs.create.mock.calls.map(([x]) => [x.url, x.active !== false])).toEqual([[urls[0], false], ['https://chat.deepseek.com/', true]]);
  });

  test('没取到的重新取内容，再复制：取齐了就直接打开 AI', async () => {
    let notices = [{ code: 'table_missing', count: 2 }];
    const ui = await open({ read: () => ({ ...read(), notices }) });
    await ask(ui, 'data');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    notices = [];
    await ui.click('read-again');
    expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
  });

  test('只复制时把全文来自哪个版本也说出来，不当成警告', async () => {
    const notices = [{ code: 'open_version', kind: 'pmc', version: 'acceptedVersion' }];
    const ui = await open({ read: () => ({ ...read(), notices }), local: { askSite: 'none' } });
    await ask(ui, 'trust');
    expect(ui.text('ask')).toMatch(/去 AI 里粘贴。本页只有摘要，全文来自 PubMed Central 上的录用稿/);
    expect(ui.text('problem')).toBe(null);
    await ui.click('copy');
    expect(ui.$('problem').className).toContain('is-good');
  });

  test('只有摘要：选「只存摘要」后接着问，不会变成保存文件', async () => {
    const ui = await open({ read: ({ allowAbstract }) => (allowAbstract ? { ...read(), abstractOnly: true, notices: [{ code: 'abstract_only' }] } : { ok: false, error: 'abstract_only', meta: META, notices: [] }) });
    await ask(ui, 'trust');
    expect(ui.text('ask')).toBe(null);
    await ui.click(ui.$('way-abstract') || ui.$('save'));
    expect(copied()).toMatch(/^这篇的结论站得住吗/);
    expect(ui.saves()).toEqual([]);
  });

  test('取不到全文：问题留着，每条路都把它问完；断了网才能再找一次', async () => {
    const none = { ok: false, error: 'abstract_only', meta: META, notices: [], looked: 'yes', fullTextUrl: 'https://doi.org/x' };
    const free = { ...none, openVersions: [{ kind: 'pdf', url: 'https://repo.example.edu/x', pdfUrl: 'https://repo.example.edu/x.pdf', version: 'acceptedVersion' }] };
    let ui = await open({ read: ({ allowAbstract }) => (allowAbstract ? { ...read(), markdown: '# 摘要', abstractOnly: true, notices: [{ code: 'abstract_only' }] } : free) });
    await ask(ui, 'trust');
    expect(label(ui)).toBe(zh('askReadPdf', { site: 'DeepSeek' })); // 本页的 PDF 点一下就能试
    expect(ui.text('way-visit')).toContain(zh('stepOpenFreePdf'));
    expect(ui.text('way-visit')).toContain(zh('askVisit'));
    expect(ui.text('problem')).toContain('repo.example.edu · 录用稿');
    expect(ui.text('way-hand-fulltext')).toContain('打开 DeepSeek 和免费全文');
    expect(ui.text('problem')).toContain('「结论可靠吗」还没问出去');
    expect(ui.text('ways')).not.toContain(zh('btnExportAbstract'));
    await ui.click('way-hand-fulltext');
    expect(copied()).toMatch(/^这篇的结论站得住吗[\s\S]*全文在附件里[\s\S]*# 摘要/);
    expect(chrome.tabs.create.mock.calls.map(([x]) => x.url)).toEqual(['https://repo.example.edu/x.pdf', 'https://chat.deepseek.com/']);

    chrome.tabs.create.mockClear();
    ui = await open({ read: () => ({ ...none, error: 'no_content', openVersions: free.openVersions }), local: { askSite: 'none' } }); // 连摘要也没有，也不打开网站
    await ask(ui, 'trust');
    expect(ui.$('way-abstract')).toBeNull();
    await ui.click('way-hand-fulltext');
    expect(copied()).toContain(`# ${META.title}`);
    expect(chrome.tabs.create.mock.calls.map(([x]) => x.url)).toEqual(['https://repo.example.edu/x.pdf']);

    ui = await open({ read: () => none });
    await ask(ui, 'trust');
    expect(ui.text('problem')).toContain(zh('lookedNone'));
    expect(ui.$('try-again')).toBeNull();
    ui = await open({ read: () => ({ ...none, looked: 'network' }) });
    await ask(ui, 'trust');
    expect(ui.text('problem')).toContain(zh('lookedOffline'));
    expect(ui.$('try-again')).toBeTruthy();
  });

  describe('连同打开的几篇', () => {
    const TABS = [
      { id: 1, url: 'https://www.nature.com/articles/s41586-021-03819-2', title: 'T', status: 'complete' },
      { id: 2, url: 'https://pubmed.ncbi.nlm.nih.gov/123/', title: 'Second', status: 'complete' },
      { id: 3, url: 'https://pubmed.ncbi.nlm.nih.gov/123/#abstract', title: 'Second again', status: 'complete' },
      { id: 4, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC77/', title: 'Third', status: 'complete' },
      { id: 5, url: 'https://example.com/', title: 'Mail', status: 'complete' },
    ];
    const openMany = (byTab = {}, { fast = () => ({ ok: false, error: 'pdf_http' }), inspect = INFO, ...options } = {}) => {
      const said = [];
      const pdfs = [];
      const stops = [];
      return open({ ...options, chrome: { tabs: {
        query: async ({ active }) => (active ? TABS.slice(0, 1) : TABS), get: async (id) => TABS.find((x) => x.id === id),
        sendMessage: async (id, m) => {
          if (m.type === MSG.INSPECT) return inspect;
          if (m.type === MSG.PDF_FAST) { pdfs.push([id, m.pdfUrl, m.keep]); return fast(m, id); }
          if (m.type === 'stopReading') { stops.push(id); return true; }
          said.push([id, m.allowAbstract]);
          return byTab[id] || { ...read(), markdown: LONG.replace('# T', `# Paper ${id}`) };
        },
      } } }).then((ui) => ({ ...ui, said, pdfs, stops }));
    };
    const questions = () => [...document.querySelectorAll('[data-ask]')].map((x) => x.dataset.ask);

    test('勾上：同一篇只算一次，问题换成比较几篇的，合成一份并编号', async () => {
      const ui = await openMany();
      expect(ui.text('ask')).toContain('带上另外 2 个标签页一起问');
      expect(ui.text('ask-with')).toBe(null);
      ui.$('together').click();
      expect(ui.text('ask-with')).toBe(null);
      expect(ui.$('question').placeholder).toContain('问这 3 个标签页');
      expect(questions()).toEqual(['compare', 'first', 'clash']);
      await ask(ui, 'compare');
      await wait(20);
      expect(copied().match(/^=====.*$/gm)).toEqual([1, 2, 4].map((id, i) => `===== 第 ${i + 1} 篇，共 3 篇：Paper ${id} =====`));
      expect(ui.said.filter(([, how]) => how !== undefined)).toEqual([[1, false], [2, 'last'], [4, 'last']]); // 另外几篇：先找全文，找不到才用摘要
      expect(chrome.tabs.create).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://chat.deepseek.com/' }));
    });

    test('可以去掉某一篇；全去掉就变回只问这一篇', async () => {
      const ui = await openMany();
      ui.$('together').click();
      await ui.click('ask-pick');
      expect(ui.text('ask-with')).toBe('SecondThird');
      expect(ui.$('question').closest('[hidden]')).toBeTruthy(); // 清单占问题的位置，弹窗不变高
      const [second, third] = ui.$('ask-with').querySelectorAll('input');
      second.click();
      expect(ui.text('ask')).toContain('带上另外 1/2 个标签页一起问');
      await ui.click('ask-pick');
      expect(ui.$('question').closest('[hidden]')).toBe(null);
      await ask(ui, 'first');
      await wait(20);
      expect(copied()).toContain('第 2 篇，共 2 篇：Paper 4');
      third.click();
      expect(ui.$('together').checked).toBe(false);
      expect(questions()).toEqual(['trust', 'method', 'data']);
    });

    test('另一篇的说明不叫「本页」：本页是弹窗所在的这一篇', async () => {
      const ui = await openMany({ 4: { ok: true, markdown: '# T', filename: 't.md', meta: META, route: 'jats-europepmc', abstractOnly: false, notices: [{ code: 'equation_image', count: 1 }, { code: 'open_version', kind: 'pmc', version: 'acceptedVersion' }] } });
      ui.$('together').click();
      await ask(ui, 'clash');
      await wait(20);
      expect(ui.text('problem')).toContain('那一页只有摘要');
      expect(ui.text('problem')).not.toContain('本页');
    });

    test('有一篇没读到：说清是哪篇、为什么，不直接跳走；全没读到就不算复制好', async () => {
      const lost = { ok: false, error: 'no_content' };
      let ui = await openMany({ 4: lost });
      ui.$('together').click();
      await ask(ui, 'clash');
      await wait(20);
      expect(chrome.tabs.create).not.toHaveBeenCalled();
      expect(ui.text('problem')).toMatch(/已复制，但 3 篇里有 1 篇不完整.*「Third」没带上：/);
      expect(copied()).toContain('第 2 篇，共 2 篇：Paper 2');
      ui = await openMany({ 2: lost, 4: lost });
      ui.$('together').click();
      await ask(ui, 'clash');
      await wait(20);
      expect(ui.text('problem')).toContain('另外几个标签页都没读到');
      expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    });

    describe('别的标签页没有全文，但有 PDF', () => {
      const free = { kind: 'arxiv', url: 'https://arxiv.org/abs/1', pdfUrl: '', textUrl: 'https://arxiv.org/pdf/1', version: 'submittedVersion', repository: 'arXiv' };
      const short = (openVersions = []) => ({ ok: true, markdown: '# Paper 2\n\n只有摘要', filename: 'b.md', abstractOnly: true, notices: [{ code: 'jats_fallback', reason: 'not_found' }, { code: 'abstract_only', looked: 'yes', openVersions }] });
      const nothing = { ok: false, error: 'no_content', meta: META, notices: [], looked: 'yes', openVersions: [], pdfUrl: INFO.pdf.url };
      const pdf = () => ({ ok: true, markdown: '# Paper 2\n\nPDF 里的正文', filename: 'b (PDF).md', pages: 12 });
      const go = async (byTab, options) => {
        const ui = await openMany(byTab, { local: { askSite: 'claude' }, ...options });
        ui.$('together').click();
        await ask(ui, 'compare');
        await wait(30);
        return ui;
      };

      test('免费版本的 PDF 读出来一起带上；说明来历，点一下就去问', async () => {
        const ui = await go({ 2: short([free]) }, { fast: pdf });
        expect(ui.pdfs).toEqual([[2, free.textUrl, true]]);
        expect(chrome.scripting.executeScript).toHaveBeenCalledWith({ target: { tabId: 2 }, files: ['pdf-fast.js'] });
        expect(copied()).toContain('PDF 里的正文');
        expect(copied()).not.toContain('只有摘要');
        expect(ui.text('problem')).toMatch(/问题和 3 篇的文字已复制，粘贴就能问「Second」：公式、表格可能不全，旁边标了在 PDF 第几页，可以对照。用的是免费全文 PDF 里的文字（arXiv · 预印本，12 页）/);
        expect(ui.text('problem')).toContain(zh('askManyDiffers'));
        expect(ui.$('problem').className).toContain('is-good');
        await ui.click('open-ai');
        expect(chrome.tabs.create.mock.calls.map(([x]) => x.url)).toEqual(['https://claude.ai/new']);
      });

      test('没有免费版本就读那一页自己的；连摘要也没有的不再整篇丢掉', async () => {
        for (const result of [short(), nothing]) {
          const ui = await go({ 2: result }, { fast: pdf });
          expect(ui.pdfs).toEqual([[2, INFO.pdf.url, true]]);
          expect(copied()).toContain('PDF 里的正文');
          expect(ui.text('problem')).not.toContain('没带上');
        }
      });

      test('免费版本读不出来，再试那一页自己的', async () => {
        const ui = await go({ 2: short([free]) }, { fast: (m) => (m.pdfUrl === free.textUrl ? { ok: false, error: 'pdf_timeout' } : pdf()) });
        expect(ui.pdfs.map(([, url]) => url)).toEqual([free.textUrl, INFO.pdf.url]);
        expect(copied()).toContain('PDF 里的正文');
      });

      test('都没读出来：照旧带摘要，说原因；扫描版交给 AI，断线先重取，没有权限的不让人白开', async () => {
        const lost = (error) => go({ 2: short() }, { fast: () => ({ ok: false, error }) });
        let ui = await lost('pdf_no_text');
        expect(copied()).toContain('只有摘要');
        expect(ui.text('problem')).toMatch(/已复制，但 3 篇里有 1 篇不完整「Second」：只有摘要。找过了，没找到免费的全文。这份 PDF 里没有文字/);
        expect(ui.$('problem').querySelector('.btn').textContent).toBe('打开 Claude 和 PDF');
        ui = await lost('pdf_network');
        expect(ui.$('problem').querySelector('.btn').textContent).toBe('重新取内容，再复制');
        ui = await lost('pdf_http');
        expect(ui.text('problem')).not.toContain('打开 Claude 和 PDF');
        ui = await go({ 2: nothing }, { fast: () => ({ ok: false, error: 'pdf_no_text' }) });
        expect(copied()).toContain(`# ${META.title}`);
        expect(ui.text('problem')).toContain('打开 Claude 和 PDF');
      });

      test('换个问题再问，读过的 PDF 不用再读', async () => {
        const ui = await go({ 2: short([free]) }, { fast: pdf });
        await ui.click('open-ai');
        await ask(ui, 'first');
        await wait(30);
        expect(ui.pdfs.length).toBe(1);
        expect(copied()).toContain('PDF 里的正文');
      });

      test('读到第几页看得见；取消马上停，那一页里也停', async () => {
        const ui = await go({ 2: short([free]) }, { fast: () => new Promise(() => {}) });
        for (const [f] of chrome.runtime.onMessage.addListener.mock.calls) f({ type: MSG.EXPORT_PROGRESS, stage: 'pages', done: 5, total: 12 }, { tab: { id: 2 } });
        expect(ui.text('ask')).toContain('已读好 2/3 个标签页 · 读 PDF 5/12 页');
        await ui.click('ask-cancel');
        expect(ui.stops).toContain(2);
        expect(ui.text('problem')).toBe(null);
        expect(chrome.tabs.create).not.toHaveBeenCalled();
      });

      test('当前这篇读不到：马上说，不等别的标签页读完 PDF', async () => {
        const ui = await go({ 1: nothing, 2: short([free]) }, { fast: () => new Promise(() => {}) });
        expect(ui.text('problem')).toContain(zh('paywallTitleNone'));
        expect(ui.stops).toContain(2);
      });
    });

    test('只开着这一篇时不多占地方', async () => {
      const ui = await open({ read });
      expect(ui.text('together')).toBe(null);
    });
  });

  test('剪贴板被拒：再点只重写剪贴板，不重新读文章', async () => {
    const readOnce = jest.fn(read);
    const ui = await open({ read: readOnce });
    navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
    await ask(ui, 'method');
    expect(ui.text('problem')).toContain('没有复制成功');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    await ui.click('copy');
    expect(readOnce).toHaveBeenCalledTimes(1);
    expect(copied()).toMatch(/^这篇用了什么方法/);
    expect(chrome.tabs.create).toHaveBeenCalled();
  });
});

describe('只有摘要', () => {
  const abstract = { ok: false, error: 'abstract_only', meta: { doi: '10.1016/j.cell.1' }, fullTextUrl: 'https://doi.org/x', notices: [], openVersions: [{ url: 'https://repo.example.edu/x', pdfUrl: 'https://repo.example.edu/x.pdf', version: 'acceptedVersion' }] };
  test('最可行的一条当主按钮，其余列在下面；点「只存摘要」就存摘要', async () => {
    const ui = await open({ save: ({ allowAbstract }) => (allowAbstract ? { ok: true, filename: 'abs.md', abstractOnly: true, notices: [{ code: 'abstract_only' }] } : abstract) });
    await ui.click('save');
    expect(ui.text('problem')).toContain(zh('paywallTitleFree'));
    expect(ui.$('problem').className).toContain('is-warn');
    expect(label(ui)).toBe(zh('stepOpenFreePdf'));
    for (const id of ['way-key', 'way-pdf-fast', 'way-abstract', 'back']) expect([id, usable(ui, id)]).toEqual([id, true]);
    expect(usable(ui, 'try-again')).toBe(false); // 找过了：再找也一样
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
    expect(chrome.tabs.create).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://repo.example.edu/x.pdf', active: false }));
  });
});

describe('全文要登录才能看', () => {
  const signIn = 'https://wayf.springernature.com/?redirect_uri=x';
  const info = { ...INFO, routes: { dom: false, jats: true, open: true, abstract: true }, locked: { signIn } };
  const none = { ok: false, error: 'abstract_only', meta: META, notices: [], looked: 'yes', openVersions: [], pdfUrl: INFO.pdf.url, locked: { signIn } };
  const opened = () => chrome.tabs.create.mock.calls.map(([x]) => x.url);

  test('打开弹窗就说，能直接去登录', async () => {
    const ui = await open({ info });
    expect(ui.text('note')).toContain(zh('lackAbstractLocked'));
    await ui.click('sign-in');
    expect(opened()).toEqual([signIn]);
  });
  test('提问：主按钮是去登录，不给打不开的 PDF；问题留着', async () => {
    const ui = await open({ info, read: () => none });
    await ui.click(document.querySelector('[data-ask="trust"]'));
    expect(ui.text('problem')).toContain(zh('paywallTitleLocked'));
    expect(ui.text('problem')).toContain('还没问出去');
    expect(label(ui)).toBe(zh('stepSignIn'));
    expect(ui.text('ways')).not.toContain('PDF');
    expect(ui.$('way-abstract')).toBeTruthy();
    await ui.click('save');
    expect(opened()).toEqual([signIn]);
  });
  test('别处有免费版本：先给免费的，登录排后面', async () => {
    const free = { kind: 'arxiv', url: 'https://arxiv.org/abs/1', pdfUrl: '', textUrl: 'https://arxiv.org/pdf/1', version: 'submittedVersion', repository: 'arXiv' };
    const ui = await open({ info, read: () => ({ ...none, openVersions: [free] }) });
    await ui.click(document.querySelector('[data-ask="trust"]'));
    expect(label(ui)).toBe(zh('askReadFree', { site: 'DeepSeek' }));
    expect(ui.text('ways')).toContain(zh('stepSignIn'));
  });
  test('登录好的那一页开在旁边：不再说只有摘要', async () => {
    const ui = await open({ info: { ...info, locked: null }, near: { tabId: 7, where: 'link.springer.com' } });
    expect(ui.text('note')).toContain(zh('lackOpenTab'));
    expect(ui.text('note')).toContain('link.springer.com');
    expect(ui.text('note')).not.toContain(zh('lackAbstract'));
    expect(ui.asked.find((m) => m.type === MSG.FIND_OPEN_TAB)).toMatchObject({ doi: META.doi, tabId: 1 });
  });
});

describe('没有全文但有 PDF：读出文字接着做', () => {
  const none = { ok: false, error: 'no_content', meta: META, notices: [], looked: 'yes', openVersions: [], fullTextUrl: 'https://doi.org/x' };
  const text = '# 从 PDF 读的\n\n正文';
  const ask = (ui) => ui.click(document.querySelector('[data-ask="trust"]'));
  const copied = () => navigator.clipboard.writeText.mock.calls.at(-1)?.[0];
  test('提问：点一下就带着文字打开 AI，不存文件', async () => {
    const ui = await open({ read: () => none, fast: () => ({ ok: true, markdown: text, filename: 'a (PDF).md', pages: 12 }), local: { askSite: 'claude' } });
    await ask(ui);
    expect(label(ui)).toBe(zh('askReadPdf', { site: 'Claude' }));
    expect(ui.text('ways')).toContain('打开 Claude 和 PDF');
    await ui.click('save');
    expect(ui.asked.find((m) => m.type === MSG.PDF_FAST)).toMatchObject({ pdfUrl: INFO.pdf.url, keep: true });
    expect(copied()).toMatch(/^这篇的结论站得住吗[\s\S]*从 PDF 读的/);
    expect(chrome.tabs.create.mock.calls.map(([x]) => x.url)).toEqual(['https://claude.ai/new']);
    expect(ui.saves()).toEqual([]);
  });
  test('没读出来：说原因，不再给同一条路，还能把 PDF 交给 AI；扫描版另有说法', async () => {
    let error = 'pdf_not_pdf';
    const ui = await open({ read: () => none, fast: () => ({ ok: false, error }) });
    await ask(ui);
    await ui.click('save');
    expect(ui.text('problem')).toContain(zh('pdfReadFailed'));
    expect(ui.text('problem')).toContain(zh('pdfFastErr_pdf_not_pdf'));
    expect(ui.text('problem')).toContain('还没问出去');
    expect(label(ui)).toBe(zh('openPdf'));
    expect(ui.text('way-hand-pdf')).toContain('打开 DeepSeek 和 PDF');
    expect(ui.$('way-read')).toBeNull();
    await ui.click('back');
    error = 'pdf_no_text';
    await ask(ui);
    await ui.click('save');
    expect(ui.text('problem')).toContain(zh('askScanned'));
  });
  test('读到一半取消：马上停，不打开网站', async () => {
    const ui = await open({ read: () => none, fast: () => new Promise(() => {}) });
    await ask(ui);
    await ui.click('save');
    await ui.click(document.querySelector('.ask .cancel, .ask [data-act="cancel"], #ask-cancel') || 'cancel');
    const { read } = ui.asked.find((m) => m.type === MSG.PDF_FAST);
    expect(ui.asked).toContainEqual(expect.objectContaining({ type: 'stopReading', read }));
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });
  test('免费版本读得到就先给它；读不到的仓库照旧打开', async () => {
    const free = { kind: 'arxiv', url: 'https://arxiv.org/abs/1', pdfUrl: '', textUrl: 'https://arxiv.org/pdf/1', version: 'submittedVersion', repository: 'arXiv' };
    const ui = await open({ read: () => ({ ...none, openVersions: [free] }), fast: () => ({ ok: true, markdown: text, filename: 'a.md', pages: 3 }) });
    await ask(ui);
    expect(label(ui)).toBe(zh('askReadFree', { site: 'DeepSeek' }));
    await ui.click('save');
    expect(ui.asked.find((m) => m.type === MSG.PDF_FAST).pdfUrl).toBe(free.textUrl);
  });
  test('复制：读出的文字进剪贴板，不存成文件', async () => {
    const ui = await open({ read: () => none, fast: () => ({ ok: true, markdown: text, filename: 'a.md', pages: 12 }) });
    await ui.click('copy');
    expect(label(ui)).toBe(zh('stepUsePdf'));
    await ui.click('save');
    expect(copied()).toBe(text);
    expect(ui.text('problem')).toContain('12');
  });
});

describe('本页没有全文，点之前就说清楚', () => {
  const lacking = { ...INFO, siteId: 'pubmed', routes: { dom: false, jats: false, open: true, abstract: true } };
  test('有全文的页面不显示', async () => {
    expect((await open()).text('notice')).toBeFalsy();
  });
  test('提醒写在主按钮上面，打开弹窗不联网；「先找找看」找到了就变成好消息，不保存、不碰剪贴板', async () => {
    const ui = await open({ info: lacking, read: () => ({ ok: true, markdown: '# 正文', filename: 'a.md', route: 'jats-europepmc', notices: [{ code: 'open_version', kind: 'pmc' }] }) });
    expect(ui.text('notice')).toContain(zh('lackAbstract'));
    expect(ui.$('notice').className).toContain('is-warn');
    expect(ui.text('facts')).not.toContain('摘要');
    expect(ui.asked.some((m) => m.type === MSG.EXPORT)).toBe(false);
    ui.$('look').focus();
    await ui.click('look');
    expect(ui.$('notice').className).toContain('is-good');
    expect(ui.text('notice')).toContain('PubMed Central');
    expect(document.activeElement).toBe(ui.$('save'));
    expect(ui.saves()).toEqual([]);
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    expect(label(ui)).toBe('导出 Markdown');
  });
  test('没找到：直接给别的办法，返回后提醒还在；直接保存成功也不再说「只有摘要」', async () => {
    const none = { ok: false, error: 'no_content', meta: META, fullTextUrl: 'https://doi.org/x', notices: [], openVersions: [] };
    const ui = await open({ info: { ...lacking, routes: { open: true } }, read: () => none });
    expect(ui.text('notice')).toContain(zh('lackNothing'));
    await ui.click('look');
    expect(ui.text('problem')).toContain(zh('paywallTitleNone'));
    expect(label(ui)).toBe(zh('btnPdfFast'));
    expect(usable(ui, 'way-abstract')).toBe(false);
    await ui.click('back');
    expect(ui.$('notice').className).toContain('is-warn');
    await ui.click('save');
    expect(ui.$('notice').className).toContain('is-good');
  });
});

test('「只存 PDF 里的文字」旁边写明什么时候用：有全文时一般不用，没有时是退路', async () => {
  const pdf = { url: 'https://example.org/a.pdf' };
  const beside = async (info) => (await open({ info: { ...INFO, pdf, ...info } })).$('pdf-fast').nextSibling.textContent;
  expect(await beside({ routes: { dom: true } })).toBe(zh('pdfFastWhen'));
  expect(await beside({ siteId: 'pubmed', routes: { open: true, abstract: true } })).toBe(zh('pdfFastWhenLack'));
});

test('「先找找看」能取消：马上停，说的是没有再找；写明这一步不保存', async () => {
  const ui = await open({ info: { ...INFO, siteId: 'pubmed', routes: { open: true, abstract: true } }, read: () => new Promise(() => {}) });
  await ui.click('look');
  expect(ui.text('where')).toContain(zh('lackAim'));
  await ui.click('cancel');
  expect(ui.text('problem')).toContain(zh('lackStopped'));
  const { read } = ui.asked.find((m) => m.type === MSG.EXPORT);
  expect(ui.asked).toContainEqual(expect.objectContaining({ type: 'stopReading', read }));
  expect(ui.$('notice').className).toContain('is-warn');
  expect(label(ui)).toBe('导出 Markdown');
});

describe('PDF', () => {
  test('快速解析能取消：等页面停下再说没有保存', async () => {
    let answer;
    const ui = await open({ fast: () => new Promise((resolve) => { answer = resolve; }) });
    await ui.click('pdf-fast');
    await ui.click('cancel');
    expect(ui.text('where')).toContain('正在取消');
    const { read } = ui.asked.find((m) => m.type === MSG.PDF_FAST);
    expect(ui.asked).toContainEqual(expect.objectContaining({ type: 'stopReading', read }));
    answer({ ok: false, error: 'canceled' });
    await wait(10);
    expect(ui.text('problem')).toContain('已取消，没有保存');
  });
  test('取消得太晚，文件已经写好了：照实说存好了', async () => {
    let answer;
    const ui = await open({ fast: () => new Promise((resolve) => { answer = resolve; }) });
    await ui.click('pdf-fast');
    await ui.click('cancel');
    answer({ ok: true, filename: 'fast.md', pages: 12, downloadId: 3 });
    await wait(10);
    expect(ui.text('outcome')).toContain('fast.md');
  });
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

test('取表格页时写明取到第几张：保存看主按钮，复制看复制按钮', async () => {
  let hear; let done;
  const slow = () => new Promise((r) => { done = r; });
  const ui = await open({ read: slow });
  chrome.runtime.onMessage.addListener.mock.calls.forEach(([f]) => { hear = f; });
  await ui.click('copy');
  hear({ type: MSG.EXPORT_PROGRESS, stage: 'images', done: 1, total: 2 }, { tab: { id: 1 } });
  hear({ type: MSG.EXPORT_PROGRESS, stage: 'tables', done: 9, total: 9 }, { tab: { id: 2 } });
  expect(ui.text('copy')).toBe('正在复制…');
  hear({ type: MSG.EXPORT_PROGRESS, stage: 'tables', done: 3, total: 8 }, { tab: { id: 1 } });
  expect(ui.text('copy')).toBe('正在取表格 3/8');
  done({ ok: true, markdown: '# 正文', filename: 'a.md', notices: [] });
  await wait(30);
  expect(ui.text('copy')).toContain('已复制');
});
