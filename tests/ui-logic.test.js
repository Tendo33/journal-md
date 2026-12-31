import { articleFacts, siblingOf, lackingText, quickCheck, emptyText, paywallSteps, paywallReason } from '@/ui/popup/popup-view';
import { describeResult, errorText } from '@/utils/result-text';
import { t, resolveLanguage, MESSAGES } from '@config/i18n';
import { normalizeSettings, saveSettings, loadSettings, DEFAULT_SETTINGS } from '@config/settings';

describe('i18n', () => {
  test('en and zh_CN have identical keys and no empty messages (R18)', () => {
    expect(Object.keys(MESSAGES.zh).sort()).toEqual(Object.keys(MESSAGES.en).sort());
    for (const loc of ['en', 'zh']) for (const [k, v] of Object.entries(MESSAGES[loc])) expect(v.message.trim()).not.toBe(`${k}`);
  });
  test('messages contain no $ (chrome.i18n placeholder syntax)', () => {
    for (const loc of ['en', 'zh']) for (const v of Object.values(MESSAGES[loc])) expect(v.message).not.toContain('$');
  });
  test('placeholders are the same in both languages', () => {
    const ph = (s) => (s.match(/\{\w+\}/g) || []).sort();
    for (const k of Object.keys(MESSAGES.en)) expect(ph(MESSAGES.zh[k].message)).toEqual(ph(MESSAGES.en[k].message));
  });
  test('language follows the browser by default', () => {
    expect(resolveLanguage('auto', 'zh-CN')).toBe('zh');
    expect(resolveLanguage('auto', 'zh-TW')).toBe('zh');
    expect(resolveLanguage('auto', 'en-US')).toBe('en');
    expect(resolveLanguage('auto', 'de')).toBe('en');
    expect(resolveLanguage('zh', 'en-US')).toBe('zh');
  });
  test('t() substitutes only given placeholders', () => {
    expect(t('en', 'statusSaved')).toContain('{filename}');
    expect(t('zh', 'statusSaved', { filename: 'a.md' })).toBe('已保存 a.md');
    expect(t('en', 'missingKey')).toBe('missingKey');
  });
});

describe('settings', () => {
  test('defaults and validation', () => {
    expect(normalizeSettings(null)).toEqual({ ...DEFAULT_SETTINGS, sites: { pmc: true, europepmc: true, pubmed: true, springer: true, nature: true, frontiers: true, mdpi: true, plos: true, elife: true, wiley: true, cell: true, oup: true, tandf: true, sciencedirect: true } });
    expect(normalizeSettings({ language: 'fr', filenameTemplate: '   ', includeImages: 'yes', sites: { pmc: false, nature: false } }))
      .toMatchObject({ language: 'auto', filenameTemplate: '{title} ({year})', includeImages: true, sites: { pmc: false, europepmc: true, pubmed: true, nature: false } });
  });
  test('save merges site toggles', async () => {
    let stored = {};
    const area = { get: async () => stored, set: async (v) => { stored = v; } };
    await saveSettings({ sites: { pubmed: false } }, area);
    await saveSettings({ includeImages: false }, area);
    expect(await loadSettings(area)).toMatchObject({ includeImages: false, sites: { pmc: true, pubmed: false } });
  });
});

describe('popup view logic', () => {
  test('quickCheck classifies tabs without touching the page', () => {
    expect(quickCheck('chrome://newtab', {})).toEqual({ ok: false, error: 'unsupported_page' });
    expect(quickCheck('https://www.biorxiv.org/content/10.1101/2024.01.01.000001v1', {})).toEqual({ ok: false, error: 'site_planned', siteName: 'bioRxiv / medRxiv' });
    expect(quickCheck('https://www.sciencedirect.com/science/article/pii/S0092867420302294', {})).toEqual({ ok: true, siteId: 'sciencedirect', siteName: 'ScienceDirect' });
    expect(quickCheck('https://www.tandfonline.com/doi/full/10.1080/1', {})).toEqual({ ok: true, siteId: 'tandf', siteName: 'Taylor & Francis Online' });
    expect(quickCheck('https://www.frontiersin.org/journals/genetics', {})).toEqual({ ok: false, error: 'not_article' });
    expect(quickCheck('https://pubmed.ncbi.nlm.nih.gov/1/', { sites: { pubmed: false } })).toMatchObject({ error: 'site_disabled' });
    expect(quickCheck('https://pubmed.ncbi.nlm.nih.gov/?term=x', {})).toEqual({ ok: false, error: 'not_article' });
    expect(quickCheck('https://pubmed.ncbi.nlm.nih.gov/1/', {})).toEqual({ ok: true, siteId: 'pubmed', siteName: 'PubMed' });
  });
  test('failure messages are specific and localized', () => {
    expect(emptyText('en', { error: 'site_planned', siteName: 'MDPI' })).toBe('MDPI is not supported yet; it is planned for a later version.');
    expect(emptyText('zh', { error: 'site_planned', siteName: 'MDPI' })).toBe('暂不支持 MDPI，计划在后续版本加入。');
    expect(errorText('en', 'nonsense')).toBe(t('en', 'err_unknown'));
  });
  test('facts: where the full text comes from; open access is only "tried first" (no request when the popup opens)', () => {
    const facts = (routes) => articleFacts('zh', { ids: { doi: '10.1/x', pmid: '4' }, routes });
    expect(facts({ dom: true, jats: true })).toEqual([[{ code: '10.1/x' }], ['PMID 4'], [t('zh', 'routeHere'), t('zh', 'routeJatsDeferred')]]);
    expect(facts({ abstract: true })).toEqual([[{ code: '10.1/x' }], ['PMID 4']]);
  });
  test.each([
    ['只有摘要，能去找', { doi: '10.1/x' }, { abstract: true, open: true }, 'lackAbstract', 'lackLook', 'lackFind'],
    ['连摘要也没有', { doi: '10.1/x' }, { jats: true }, 'lackNothing', 'lackLook', 'lackFind'],
    ['PubMed Central 上有', { pmcid: 'PMC1' }, { abstract: true, jats: true }, 'lackAbstract', 'lackPmc', 'lackFind'],
    ['没有 DOI', { pmid: '4' }, {}, 'lackNothing', 'lackNoWay', 'lackWays'],
    ['找免费全文关着', { doi: '10.1/x' }, { abstract: true }, 'lackAbstract', 'lackOff', 'lackWays'],
  ])('本页没有全文时点之前就说：%s', (_name, ids, routes, title, text, action) => {
    expect(lackingText('zh', { ids, routes })).toMatchObject({ title: t('zh', title), text: t('zh', text), action: t('zh', action) });
    expect(lackingText('zh', { ids, routes: { ...routes, dom: true } })).toBeNull();
  });
});

test('the name of another open article leaves out the site', () => {
  const name = (title) => siblingOf({ url: 'https://pubmed.ncbi.nlm.nih.gov/31768545/', title }, DEFAULT_SETTINGS).title;
  expect(name('Nitrate - a review - PubMed')).toBe('Nitrate - a review');
  expect(name('')).toBe('https://pubmed.ncbi.nlm.nih.gov/31768545/');
});

describe('describeResult', () => {
  test('download success via JATS', () => {
    expect(describeResult({ ok: true, filename: 'a.md', route: 'jats-europepmc', notices: [] }, 'en', 'download'))
      .toEqual({ status: 'Saved a.md', notes: [], route: 'Text from Europe PMC, a free full-text library.' });
  });
  test('timeout fallback and abstract-only notes', () => {
    const r = describeResult({ ok: true, filename: 'a.md', route: 'dom-pmc', notices: [{ code: 'jats_fallback', reason: 'timeout' }] }, 'en', 'download');
    expect(r.notes).toEqual(['Europe PMC, a free full-text library, did not respond in time. The text of this page was used instead.']);
    const a = describeResult({ ok: true, abstractOnly: true, markdown: 'abc', route: 'dom-pubmed', notices: [{ code: 'jats_fallback', reason: 'not_available' }, { code: 'abstract_only' }] }, 'zh', 'copy');
    expect(a.status).toBe('已复制 3 个字符。');
    expect(a.notes).toEqual(['免费全文库 Europe PMC 没有收这一篇。', '只有摘要，没有正文。']); // 没找过，不说「没有」
    const said = (n) => describeResult({ ok: true, abstractOnly: true, notices: [{ code: 'abstract_only', ...n }] }, 'zh').notes[0];
    expect(said({ looked: 'yes' })).toBe('只有摘要。找过了，没找到免费的全文。');
    expect(said({ looked: 'network' })).toContain('没连上');
    expect(said({ looked: 'yes', openVersions: [{ kind: 'pdf', url: 'https://www.repo.example.edu/x', version: 'acceptedVersion' }] })).toBe('只有摘要。免费的全文在 repo.example.edu · 录用稿（未排版）。');
  });
  test('full text from a free version elsewhere', () => {
    const r = describeResult({ ok: true, filename: 'a.md', route: 'jats-preprint', notices: [{ code: 'open_version', kind: 'preprint', server: 'medrxiv', version: '3' }] }, 'zh', 'download');
    expect(r.route).toBe(''); // 上面那句已经说了来自哪里
    expect(describeResult({ ok: true, filename: 'a.md', route: 'jats-preprint', notices: [] }, 'zh', 'download').route).toBe('内容来自 bioRxiv / medRxiv 预印本。');
    expect(r.notes).toEqual(['本页只有摘要，全文来自 medRxiv 预印本 v3，可能与正式发表的版本不同。']);
    expect(describeResult({ ok: true, filename: 'a.md', route: 'jats-europepmc', notices: [{ code: 'open_version', kind: 'pmc', version: 'acceptedVersion' }] }, 'en', 'download').notes[0]).toContain('accepted manuscript in PubMed Central');
  });
  test('errors', () => {
    expect(describeResult({ ok: false, error: 'download_failed' }, 'en', 'download').status).toBe(t('en', 'err_download_failed'));
  });
});

describe('paywall: next steps, most workable first', () => {
  const kinds = (r, page) => paywallSteps('zh', r, page).map((s) => s.kind);
  const free = { url: 'https://www.repo.example.edu/x', pdfUrl: 'https://repo.example.edu/x.pdf', version: 'acceptedVersion' };
  test('a free version comes before anything that needs access; abstract is last', () => {
    const r = { openVersions: [free], meta: { doi: '10.1016/j.cell.1' }, fullTextUrl: 'https://doi.org/x', notices: [] };
    expect(kinds(r, { pdfUrl: 'https://a/b.pdf' })).toEqual(['visit', 'key', 'pdf-fast', 'open', 'abstract']);
    expect(paywallReason('zh', { ...r, error: 'abstract_only' })).toBe(`repo.example.edu · 录用稿（未排版）。${t('zh', 'paywallDescFreeVisit')}`);
    const pmc = { openVersions: [{ kind: 'pmc', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1/', pdfUrl: '' }], meta: {} };
    expect(paywallSteps('zh', pmc, { provider: 'mineru' })[0]).toMatchObject({ kind: 'open', desc: t('zh', 'stepOpenPmcDesc') });
    expect(paywallReason('zh', pmc)).toBe(t('zh', 'paywallDescPmc')); // 在那里能导出，不说「没法转换」
    // 填好解析 Key 后，免费 PDF 可以直接解析
    expect(paywallSteps('zh', r, { provider: 'mineru' })[0]).toMatchObject({ kind: 'parse', pdfUrl: free.pdfUrl, href: free.url });
  });
  test('Elsevier: asks for a key only when none was tried, and says why the API refused', () => {
    const el = (reason) => ({ meta: { doi: '10.1016/j.cell.1' }, notices: [{ code: 'elsevier_fallback', reason }] });
    expect(kinds(el('auth'))).toEqual(['key', 'abstract']);
    expect(kinds(el('not_entitled'))).toEqual(['abstract']);
    expect(paywallReason('zh', el('not_entitled'))).toBe(t('zh', 'noticeElsevier_not_entitled'));
    expect(kinds({ meta: { doi: '10.1038/x' } })).toEqual(['abstract']);
  });
  test('已经在出版商页面上：不叫人再去打开它，改成刷新；连摘要也没有时不给「只导出摘要」', () => {
    const r = { error: 'no_content', meta: { doi: '10.1038/x' }, fullTextUrl: 'https://doi.org/x' };
    expect(kinds(r, { siteId: 'nature', pdfUrl: 'https://a/b.pdf' })).toEqual(['pdf-fast', 'reload']);
    expect(kinds(r, { siteId: 'pubmed' })).toEqual(['open']);
    expect(paywallReason('zh', r)).toBe(t('zh', 'paywallDescNone'));
  });
});
