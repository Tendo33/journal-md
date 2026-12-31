// 全文要登录才给：认得出、不乱认；登录好的那一页开在旁边时直接用
import { signInWall } from '@core/sign-in-wall';
import { exportArticle, inspectPage } from '@core/export/pipeline';
import { createOpenTabs } from '@/background/open-tab';
import { describeResult } from '@utils/result-text';
import { MSG } from '@utils/messages';
import fs from 'fs';
import path from 'path';

const page = (html) => new DOMParser().parseFromString(html, 'text/html');
const fixture = (name) => page(fs.readFileSync(path.join(__dirname, 'fixtures/html', name), 'utf8'));
const URL_ = 'https://link.springer.com/article/10.1007/x1';
const LINK = '<a href="//wayf.springernature.com?redirect_uri=x"><span>Log in via an\n institution</span></a>';
const PAID = '<script type="application/ld+json">{"isAccessibleForFree":false}</script>';

describe('认出要登录的页面', () => {
  const wall = (html) => signInWall(page(html), URL_);
  test('页面写明没有权限，或者收费又给了机构登录', () => {
    expect(wall(`<meta name="access" content="No"><main>${LINK}</main>`)).toEqual({ signIn: 'https://wayf.springernature.com/?redirect_uri=x' });
    expect(wall(`${PAID}<main><a href="https://x.org/i">Access through your institution</a></main>`)).toEqual({ signIn: 'https://x.org/i' });
    expect(wall('<meta name="access" content="No">')).toEqual({ signIn: '' });
  });
  test('页眉里的登录、别的话、不安全的地址都不算', () => {
    expect(wall(`<main>${LINK}</main>`)).toBeNull();
    expect(wall(`${PAID}<header>${LINK}</header><main><a href="/x">Learn about institutional subscriptions</a></main>`)).toBeNull();
    expect(wall(`${PAID}<main><a href="javascript:alert(1)">Log in via an institution</a></main>`)).toBeNull();
    expect(wall('<meta name="access" content="Yes">')).toBeNull();
  });
  test('有全文的页面不提登录', () => {
    expect(inspectPage(fixture('nature-alphafold.html'), 'https://www.nature.com/articles/s41586-021-03819-2').locked).toBeNull();
  });
});

describe('同一篇开在另一个标签页里', () => {
  const url = 'https://pubmed.ncbi.nlm.nih.gov/31768545/';
  const full = { ok: true, markdown: '# 全文', filename: 'a.md', notices: [], abstractOnly: false };
  const read = (services, extra) => exportArticle({ doc: fixture('pubmed-abstract-only.html'), url, fetchJats: async () => ({ ok: false }), services, ...extra });

  test('先用那一页的，不再去网上找；说清来自哪里', async () => {
    const findOpenVersion = jest.fn();
    const r = await read({ readOpenTab: async (doi) => ({ ok: doi === '10.1093/jas/skz370', result: full, where: 'link.springer.com' }), findOpenVersion });
    expect(r).toMatchObject({ ok: true, markdown: '# 全文' });
    expect(findOpenVersion).not.toHaveBeenCalled();
    const said = describeResult(r, 'zh');
    expect([...said.notes, said.route]).toEqual(['全文来自你打开的另一个标签页（link.springer.com）。', '']);
  });
  test('没有、或者出错：照旧去网上找；自己选了只要摘要就不看', async () => {
    for (const readOpenTab of [async () => ({ ok: false }), async () => { throw new Error('gone'); }]) {
      const findOpenVersion = jest.fn(async () => ({ ok: true, links: [] }));
      expect(await read({ readOpenTab, findOpenVersion })).toMatchObject({ ok: false, error: 'abstract_only', locked: null });
      expect(findOpenVersion).toHaveBeenCalled();
    }
    const readOpenTab = jest.fn();
    expect(await read({ readOpenTab }, { allowAbstract: true })).toMatchObject({ ok: true, abstractOnly: true });
    expect(readOpenTab).not.toHaveBeenCalled();
  });

  const doi = '10.1007/x1';
  const tabs = (list, answers) => ({ query: async () => list, sendMessage: jest.fn((id, m) => Promise.resolve(answers[id]?.(m))) });
  const info = (dom = true, own = doi) => (m) => (m.type === MSG.INSPECT ? { ok: true, routes: { dom }, ids: { doi: own } } : full);
  test('只认编号一样、那边真有全文的；别的 DOI、不是文章、睡着的都不去打扰', async () => {
    const list = [
      { id: 1, url: 'https://pubmed.ncbi.nlm.nih.gov/1/' }, { id: 2, url: 'https://link.springer.com/article/10.1007/other' }, { id: 3, url: 'https://example.com/' },
      { id: 4, url: URL_, discarded: true }, { id: 5, url: 'https://www.cell.com/cell/fulltext/S0092-8674(20)30229-4' }, { id: 6, url: URL_ },
    ];
    const t = tabs(list, { 5: info(true, '10.1016/no'), 6: info() });
    const open = createOpenTabs({ tabs: t });
    expect(await open.find(doi.toUpperCase(), 1)).toEqual({ tabId: 6, where: 'link.springer.com' });
    expect(t.sendMessage.mock.calls.map(([id]) => id)).toEqual([5, 6]);
    expect(await open.read({ doi, downloadImages: true }, 1)).toEqual({ ok: true, result: full, where: 'link.springer.com' });
    expect(t.sendMessage.mock.calls.at(-1)).toEqual([6, expect.objectContaining({ type: MSG.EXPORT, allowAbstract: false, downloadImages: true, planOnly: false })]);
    expect(await open.find('', 1)).toBeNull();
  });
  test('那边也没登录、没有回应、或者没转出来：当没有', async () => {
    const list = [{ id: 6, url: URL_ }];
    expect(await createOpenTabs({ tabs: tabs(list, { 6: info(false) }) }).read({ doi }, 1)).toEqual({ ok: false });
    expect(await createOpenTabs({ tabs: tabs(list, { 6: () => new Promise(() => {}) }), answerMs: 20 }).find(doi, 1)).toBeNull();
    expect(await createOpenTabs({ tabs: tabs(list, { 6: (m) => (m.type === MSG.INSPECT ? info()(m) : { ok: true, abstractOnly: true }) }) }).read({ doi }, 1)).toEqual({ ok: false });
  });
});
