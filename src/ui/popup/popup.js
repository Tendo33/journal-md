// 弹窗：期刊这边的事——认文章、向页面要正文、只有摘要时的几条路、PDF。界面和保存流程在共用的 popup-app.js
import { applyThemePreference, loadSettings, saveSettings } from '../../config/settings';
import { resolveLanguage, t } from '../../config/i18n';
import { estimateMarkdownStats } from '../../core/export-options';
import { renderBibtex } from '../../core/render/bibtex';
import { loadPdfSettings, pdfReady } from '../../pdf/settings';
import { askToRead, canceledError, isCanceled, stopIfCanceled } from '../../utils/cancel';
import { writeClipboard } from '../../utils/clipboard';
import { jobResult } from '../../utils/job-result';
import { detectSite, noteIds } from '../../core/sites/registry';
import { ACTIONS, MSG } from '../../utils/messages';
import { pageKey } from '../../utils/export-jobs';
import { startPopup } from '../../utils/popup-app';
import { remedies } from '../../utils/remedy';
import { sentence } from '../../utils/ui-dom';
import { bareNote, describeResult, errorText, fixFor, freeVersionLabel, lacksFullText, lacksText, lookupFailed, noFullTextTitle, openTabText, openVersionText, pdfFailText, somethingMissing } from '../../utils/result-text';
import { saveErrorText, saveText } from '../../utils/save-panel';
import { pdfStatusText, providerLabel } from '../shared/pdf-text';
import { leaveTrail, mayBePdf, showsPdf, trailOfTab, visitPdf, worthOpening } from '../../utils/open-pdf';
import { createPdfRow } from './pdf-row';
import { articleFacts, askSteps, emptyText, lackingText, pdfPage, paywallReason, paywallSteps, quickCheck, siblingOf } from './popup-view';

async function sendToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (_) {
    // 安装前已打开的标签页没有 content script：注入一次再试
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

async function main() {
  const { language, themePreference } = await loadSettings();
  const lang = resolveLanguage(language);
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  applyThemePreference(themePreference);
  const s = saveText(lang);
  let app;
  let pdf;
  /** 填好 Key 的 PDF 服务；没有时为空 */
  let provider = '';

  function tablesStep({ done, total }) {
    const label = t(lang, 'popupTables', { done, total });
    return { label, short: label, say: t(lang, 'popupTablesSay'), value: total ? done / total : null };
  }

  function pagesStep({ done, total }) {
    return { label: t(lang, 'pdfFastPage', { done, total }), short: t(lang, 'pdfReadShort', { done, total }), say: t(lang, 'pdfFastWorking'), value: total ? done / total : null };
  }
  let parsing = false; // 上一个弹窗开始、还在读的 PDF 也会报页数，和现在做的事无关
  const STEPS = { tables: tablesStep, pages: (message) => (parsing || app.page?.type === 'pdf' ? pagesStep(message) : null) };

  /** 听某个标签页里的脚本报进度 */
  function hearSteps(tab, heard) {
    const hear = (message, sender) => { if (message?.type === MSG.EXPORT_PROGRESS && sender?.tab?.id === tab.id) heard(message.stage, message); };
    chrome.runtime.onMessage.addListener(hear);
    return () => chrome.runtime.onMessage.removeListener(hear);
  }

  /** 扩展拿不到的 PDF，用户打开后就读得到：过去时带着题录，问题也在那边等着 */
  const visit = (url, meta = app.page.meta) => async () => {
    await visitPdf(url, { meta, ids: app.page.ids, from: app.tab.url }, app.tab);
    window.close();
  };

  /** 打开着的 PDF 没读出来 */
  function pdfTrouble({ error }, again) {
    const { page, tab } = app;
    const back = { id: 'back', label: t(lang, 'btnBack'), run: () => { app.dropQuestion(); app.show({ problem: null }); } };
    if (error !== 'pdf_no_text') {
      const gone = worthOpening(error); // 地址只能用一次、登录过期：重新载入就有了
      return { ok: false, code: error, title: t(lang, 'pdfReadFailed'), hint: gone ? t(lang, 'pdfGone') : pdfFailText(lang, error), refresh: gone };
    }
    const convert = provider && { id: 'way-parse', label: t(lang, 'pdfButton', { provider: providerLabel(provider) }), desc: t(lang, 'scanConvert'), run: () => { app.show({ problem: null }); pdf.start(page.pdf, page.meta || { title: page.title }, provider); } };
    const told = { ok: false, code: error, tone: 'warn', title: t(lang, 'scanTitle') };
    if (!app.asking) return convert ? { ...told, hint: t(lang, 'scanHint'), replace: convert, ways: [], actions: [back] } : { ...told, hint: t(lang, 'scanNeedsKey'), replace: { label: s('openSettings'), run: () => app.openPage('options.html#pdfToken'), beside: true } };
    const { question, site } = app.asking;
    const { steps } = remedies({ what: 'pdf', urls: [tab.url] }, { lang, text: '', site, open: () => {} });
    return { ...told, hint: t(lang, 'scanAsk'), notes: [t(lang, 'askWaiting', { question })], steps, actions: [back], replace: { label: t(lang, site ? 'scanGo' : 'scanCopy', { site }), run: () => again({ files: [tab.url] }) }, ways: [convert].filter(Boolean) };
  }

  /** 取不到全文：第一条路当主按钮，其余的列在下面 */
  function paywall(result, { page, openPage }, again, copying) {
    const run = {
      parse: (step) => () => { app.show({ problem: null }); pdf.start({ url: step.pdfUrl }, page.meta, provider); },
      key: () => () => openPage('options.html#elsevierKey'),
      'pdf-fast': (step) => (copying ? () => again({ pdf: { url: step.pdfUrl, result } }) : () => parseFast(step.pdfUrl)),
      visit: (step) => visit(step.pdfUrl, result.meta),
      abstract: () => () => again({ allowAbstract: true }),
      reload: () => () => app.refresh(),
    };
    const actions = [
      lookupFailed(result) && { id: 'try-again', label: t(lang, 'lookAgain'), main: true, run: () => again() }, // 找过了没有的，再找也一样
      { id: 'back', label: t(lang, 'btnBack'), run: () => { app.dropQuestion(); app.show({ problem: null }); } },
    ].filter(Boolean);
    const told = { ok: false, code: result.error, tone: 'warn', title: noFullTextTitle(lang, result), actions };
    if (app.asking) {
      const { question, site } = app.asking;
      const steps = askSteps(lang, result, { pdfUrl: page.pdf && page.pdf.url, siteId: page.type, site }).map((step) => {
        if (step.kind === 'hand') {
          const { steps: how, actions: [hand] } = remedies({ what: step.what, urls: step.files }, { lang, text: '', site, open: (files) => again({ allowAbstract: true, files }) });
          return hand && { how, id: `way-hand-${step.what}`, label: hand.label, desc: step.desc, run: hand.run };
        }
        return { id: `way-${step.kind}`, label: step.label, desc: step.desc, href: step.href, run: { visit: step.kind === 'visit' && run.visit(step), read: () => again({ pdf: { url: step.pdfUrl, result } }), abstract: () => again({ allowAbstract: true, files: [] }), key: run.key(), reload: run.reload() }[step.kind] };
      }).filter(Boolean);
      const [replace, ...ways] = steps;
      const waiting = t(lang, 'askWaiting', { question });
      const reason = !result.pdfError && (result.openVersions || []).some((l) => l.kind !== 'pmc') ? (result.openVersions[0].textUrl ? '' : freeVersionLabel(lang, result.openVersions[0])) : paywallReason(lang, result, { asking: true }); // 有免费版本时标题已经说了
      const [hint, note] = result.pdfError ? [reason, waiting] : [waiting, reason];
      return { ...told, hint, notes: [note], steps: replace?.how, replace, ways }; // 别的行自己写明了要做什么
    }
    const [replace, ...ways] = paywallSteps(lang, result, { pdfUrl: page.pdf && page.pdf.url, provider, siteId: page.type, copying }).map((step) => (step.kind === 'open'
      ? { label: step.label, desc: step.desc, href: step.href }
      : { id: `way-${step.kind}`, label: step.label, desc: step.desc, run: run[step.kind](step), more: step.href && { label: t(lang, 'openLinkOpen'), href: step.href } }));
    return { ...told, hint: paywallReason(lang, result), replace, ways };
  }

  const onlyAbstract = (result) => (result.notices || []).find((n) => n.code === 'abstract_only');
  const fullTextLink = (result) => {
    const cut = onlyAbstract(result);
    return cut && cut.fullTextUrl ? [{ label: t(lang, 'noticeFullTextLink'), href: cut.fullTextUrl }] : [];
  };

  /** 只带了摘要、要登录才有全文：给登录的入口 */
  const signInLink = (result) => {
    const { locked, openVersions = [] } = onlyAbstract(result) || {};
    return locked?.signIn && !openVersions.length ? { link: { id: 'sign-in', label: t(lang, 'stepSignIn'), href: locked.signIn } } : {};
  };

  /** 存下来的笔记少了公式、表格或图注：对照 PDF 补 */
  const pdfLink = (result) => {
    const { what, urls: [href] } = fixFor(result, app.page?.pdf?.url);
    return what === 'pdf' && href ? [{ id: 'open-pdf', label: t(lang, 'openPdf'), href }] : [];
  };

  /** 本页没有全文，但从别处取到了：提醒换成好消息，不再说「本页只有摘要」 */
  function found(result) {
    const { page } = app;
    if (!page?.lacking || page.notice.tone === 'good' || onlyAbstract(result)) return;
    const from = (result.notices || []).find((n) => n.code === 'open_version');
    const near = (result.notices || []).find((n) => n.code === 'open_tab');
    const said = describeResult(result, lang);
    app.state.page = { ...page, notice: { tone: 'good', title: t(lang, 'lackFound'), text: near ? openTabText(lang, near) : from ? openVersionText(lang, from) : said.route || said.notes[0] } };
  }

  /** 已撤稿：点保存或提问之前就说，附上期刊的撤稿声明 */
  /** 网站上没有这一页：网址里有 DOI 的，doi.org 知道文章搬去了哪 */
  const elsewhere = (url) => {
    const { doi } = detectSite(url).ids;
    return [doi && { id: 'by-doi', label: t(lang, 'missingByDoi'), href: `https://doi.org/${doi}` }, { id: 'site-home', label: t(lang, 'missingHome'), href: new URL(url).origin }].filter(Boolean);
  };
  const retractedNotice = ({ notice: href }) => ({ tone: 'warn', title: t(lang, 'retractedTitle'), text: t(lang, 'retractedText'), actions: href ? [{ id: 'retraction', label: t(lang, 'retractedLink'), href }] : [] });
  /** 弹窗里已经说过的，结果里不再重复 */
  const unsaid = (result) => (app.page?.retracted && result?.notices ? { ...result, notices: result.notices.filter((n) => n.code !== 'retracted') } : result);

  function notice(info, near) {
    const lack = lackingText(lang, info);
    if (lack && near) return { tone: 'good', title: t(lang, 'lackOpenTab'), text: t(lang, 'lackOpenTabText', { where: near.where }) };
    if (lack && info.retracted) lack.text = `${t(lang, 'retractedTitle')}${lang === 'zh' ? '。' : '. '}${lack.text}`;
    return lack && { tone: lack.known ? 'info' : 'warn', title: lack.title, text: lack.text, actions: [{ id: 'look', label: lack.action, run: lookForText }, lack.signIn && { id: 'sign-in', label: t(lang, 'stepSignIn'), run: () => { chrome.tabs.create({ url: lack.signIn }); window.close(); } }].filter(Boolean) };
  }

  /** 先找全文，不保存也不复制；找到的留在后台缓存里，接着保存或提问不用再等 */
  const lookForText = () => app.run(async () => {
    const result = await askToRead((message) => sendToTab(app.tab.id, message), { type: MSG.EXPORT, action: ACTIONS.NONE }, app.signal)
      .catch((e) => ({ ok: false, error: isCanceled(e) ? e.code : 'content_unreachable' }));
    if (isCanceled({ code: result?.error })) return { ok: false, code: result.error, title: t(lang, 'lackStopped') };
    if (!result || !result.ok) return outcome(result, (more) => (more ? app.main(more) : lookForText()));
    found(result);
    return { quiet: true };
  }, { label: t(lang, 'lackFinding'), route: 'look', again: lookForText, stop: true, aim: t(lang, 'lackAim') });

  function outcome(result, again, copying = false) {
    if (!result) return { ok: false, code: 'interrupted' };
    if (!result.ok) {
      const { error, folder } = result;
      if (app.page.type === 'pdf' && /^pdf_/.test(error)) return pdfTrouble(result, again);
      if (lacksFullText(result)) return paywall(result, app, again, copying);
      if (saveErrorText(lang, error)) return { ok: false, code: error, folder };
      return { ok: false, code: error || 'unknown', ...sentence(errorText(lang, error, result)), refresh: error === 'content_unreachable' };
    }
    found(result);
    const text = describeResult(unsaid(result), lang);
    const cut = onlyAbstract(result);
    return {
      ok: true, filename: result.filename, downloadId: result.downloadId, tone: somethingMissing(result) || cut ? 'warn' : 'good', notes: [...text.notes, text.route].filter(Boolean),
      lost: Boolean(result.failedImages || fixFor(result).again),
      actions: [...fullTextLink(result), ...(somethingMissing(result) ? pdfLink(result) : [])],
    };
  }

  const readBefore = new Map(); // 别的标签页里读过的 PDF：换个问题、重试时不用再读一遍

  /** 几篇一起问时，别的标签页没有全文：读免费版本的 PDF，没有再读那一页自己的。读不出来就照旧只带摘要，并说明原因 */
  async function readOtherPdf(result, { tab, signal, tell }) {
    const info = await sendToTab(tab.id, { type: MSG.INSPECT }).catch(() => null);
    const versions = result.openVersions || onlyAbstract(result)?.openVersions || [];
    const own = info?.locked ? '' : result.pdfUrl || info?.pdf?.url || ''; // 要登录才给全文的，PDF 也打不开
    const free = versions.filter((l) => l.textUrl).map((l) => ({ url: l.textUrl, where: freeVersionLabel(lang, l), differs: ['submittedVersion', 'acceptedVersion'].includes(l.version) }));
    let error = '';
    for (const { url, where, differs } of [...free, own && !free.some((l) => l.url === own) && { url: own }].filter(Boolean)) {
      const name = `${tab.url} ${url}`;
      const got = readBefore.get(name) || await readPdf(url, { keep: true, tab, signal, meta: info?.meta || result.meta || {}, tell });
      tell(null);
      if (got?.ok) {
        readBefore.set(name, got);
        const notes = [t(lang, where ? 'askManyFreePdf' : 'askManyPdf', { where, pages: got.pages || 0 }), differs && t(lang, 'askManyDiffers')].filter(Boolean);
        return { ok: true, markdown: got.markdown, filename: got.filename, tone: 'warn', notes, fix: { what: 'pdf', urls: [url], enough: true } };
      }
      if (isCanceled({ code: got?.error })) throw canceledError();
      error = got?.error || 'pdf_parse';
    }
    return error ? { error, own } : null;
  }

  /** 把 pdf-fast.js 注入文章页，在页面里下载 PDF、读文字层（不经过第三方）；keep 时把文字拿回来，否则由页面保存 */
  async function readPdf(url, { keep = false, tab = app.tab, signal = app.signal, meta = app.page.meta, tell = null } = {}) {
    if (!tell) parsing = true;
    const stopHearing = tell ? hearSteps(tab, (stage, message) => { if (stage === 'pages') tell(pagesStep(message)); }) : () => {};
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['pdf-fast.js'] });
      stopIfCanceled(signal);
      // 等页面自己回话：取消时它可能已经在写文件了，那就照实说存好了
      return await askToRead((message) => chrome.tabs.sendMessage(tab.id, message), { type: MSG.PDF_FAST, pdfUrl: url, meta, ...(keep && { keep }) }, signal, { wait: !keep });
    } catch (e) {
      return { ok: false, error: isCanceled(e) ? e.code : 'content_unreachable' };
    } finally {
      stopHearing();
      if (!tell) parsing = false;
    }
  }

  const parseFast = (url = app.page.pdf.url) => app.run(async () => {
    const { signal } = app;
    const r = await readPdf(url);
    if (r && r.ok) return { ok: true, filename: r.filename, downloadId: r.downloadId, notes: [t(lang, 'pdfFastPages', { pages: r.pages || 0 })] };
    const error = signal.aborted ? 'canceled' : (r && r.error) || 'pdf_parse';
    if (saveErrorText(lang, error)) return { ok: false, code: error, folder: r.folder };
    const told = { ok: false, code: error, ...sentence(pdfStatusText(lang, { state: 'fast_failed', error })) };
    if (!['pdf_not_pdf', 'pdf_http'].includes(error)) return told;
    return { ...told, tone: 'warn', title: t(lang, 'pdfReadFailed'), hint: pdfFailText(lang, error), replace: { label: t(lang, 'openPdf'), desc: t(lang, 'saveVisit'), run: visit(url), beside: true } };
  }, { label: t(lang, 'pdfFastWorking'), route: 'pdf-fast', stays: true, again: () => parseFast(url), stop: true, counted: true });

  async function loadProvider() {
    const pdfSettings = await loadPdfSettings();
    provider = pdfReady(pdfSettings) ? pdfSettings.provider : '';
    pdf.open().catch(() => {});
  }

  /** 这个标签页自己就是一份 PDF，在哪个网站上都行：点了图标就有权读它 */
  async function openedPdf(tab, { siteName }) {
    let trail = await trailOfTab(tab);
    const opener = !trail && tab.openerTabId != null ? await chrome.tabs.get(tab.openerTabId).catch(() => null) : null;
    if (opener?.url && quickCheck(opener.url).ok) { // 在文章页上点开的 PDF 链接：那一页还开着
      const info = await sendToTab(opener.id, { type: MSG.INSPECT }).catch(() => null);
      if (info?.ok && info.pdf?.url && pageKey(info.pdf.url) === pageKey(tab.url)) {
        await leaveTrail([tab.url], { meta: info.meta, ids: noteIds(info.ids), from: opener.url });
        trail = await trailOfTab(tab);
      }
    }
    if (!await sendToTab(tab.id, { type: MSG.PING }).catch(() => null)) return { kind: 'none', type: 'pdf', title: t(lang, 'popupReadFailTitle'), text: errorText(lang, 'content_unreachable'), code: 'content_unreachable', refresh: true };
    await loadProvider();
    return pdfPage(lang, { tab, trail, siteName });
  }

  async function copyBibtex(button) {
    const done = await writeClipboard(renderBibtex(app.page.meta), document);
    if (!done) return;
    button.textContent = t(lang, 'popupQuickBibtexCopied');
    setTimeout(() => { button.textContent = t(lang, 'popupQuickBibtex'); }, 2500);
  }

  app = await startPopup({
    app: 'journal-md',
    name: 'Journal to Markdown',
    icon: 'assets/icon-48.png',
    lang,
    command: 'export-markdown',
    pages: { settings: 'options.html', save: 'options.html#save', mcp: 'options.html#advanced', preview: 'preview.html' },
    mcpMessage: { action: 'mcpGetStatus' },
    async obsidian() {
      const settings = await loadSettings();
      return { vault: settings.obsidianVault, folder: settings.obsidianFolder };
    },
    words: (markdown) => estimateMarkdownStats(markdown).words,
    images: {
      get: async () => (await loadSettings()).saveImages,
      set: (on) => saveSettings({ saveImages: on }),
    },
    toggles: [{
      id: 'obsidian', label: s('properties'), title: s('propertiesTitle'),
      get: async () => (await loadSettings()).frontMatterStyle === 'obsidian',
      set: (on) => saveSettings({ frontMatterStyle: on ? 'obsidian' : 'standard' }),
    }],
    askKind: () => 'article',
    sibling: async (tab) => (app.page?.type === 'pdf' && tab.id === app.tab.id ? { key: app.page.ids[0] || pageKey(tab.url), title: app.page.title } : siblingOf(tab, await loadSettings())),
    async detect(tab, { openPage }) {
      const check = quickCheck(tab && tab.url, await loadSettings());
      if (check.error !== 'site_disabled' && mayBePdf(tab?.url, check.ok) && await showsPdf(tab.id)) return openedPdf(tab, check);
      if (!check.ok) {
        return {
          kind: 'none', title: t(lang, 'popupUnsupportedTitle'), text: emptyText(lang, check),
          actions: check.error === 'site_disabled' ? [{ id: 'sites', label: s('openSettings'), run: () => openPage('options.html#page') }] : [],
        };
      }
      const info = await sendToTab(tab.id, { type: MSG.INSPECT }).catch(() => ({ ok: false, error: 'content_unreachable' }));
      if (!info || !info.ok) {
        const code = (info && info.error) || 'no_content';
        if (code === 'page_missing') { const { title, hint } = sentence(errorText(lang, code)); return { kind: 'none', type: check.siteId, title, text: hint, actions: elsewhere(tab.url) }; } // 刷新也不会有
        return { kind: 'none', type: check.siteId, title: t(lang, 'popupReadFailTitle'), text: errorText(lang, code, info || {}), code, refresh: true };
      }
      await loadProvider();
      if (info.pdf?.url) leaveTrail([info.pdf.url], { meta: info.meta, ids: noteIds(info.ids), from: tab.url }); // 接着去看 PDF 的话，那边认得出是哪一篇
      const near = info.routes.dom ? null : await chrome.runtime.sendMessage({ type: MSG.FIND_OPEN_TAB, doi: info.ids.doi, tabId: tab.id }).catch(() => null);
      return { kind: 'note', type: info.siteId, title: info.title, masthead: info.siteName, facts: articleFacts(lang, info), notice: notice(info, near?.where ? near : null) || (info.retracted ? retractedNotice(info.retracted) : undefined), ids: noteIds(info.ids), meta: info.meta, pdf: info.pdf && info.pdf.url ? info.pdf : null, lacking: !info.routes.dom, retracted: Boolean(info.retracted) };
    },
    async save(target, { allowAbstract = false }, { tab, page }, again) {
      const result = await chrome.runtime.sendMessage({ type: MSG.EXPORT_PAGE, tabId: tab.id, url: tab.url, title: page.title, target, allowAbstract }).catch(() => null); // 后台被停掉
      return outcome(result, again);
    },
    async read({ tab, page, other, signal, tell }, { allowAbstract = false, files, pdf: file }, again) {
      if (files?.length && !other && page.type === 'pdf') return { ok: true, markdown: bareNote({ title: page.title, ...page.meta }), filename: '', notes: [] }; // 扫描版：文件由用户拖进去
      if (file && !allowAbstract) {
        const got = await readPdf(file.url, { keep: true });
        if (got?.ok) return { ok: true, markdown: got.markdown, filename: got.filename, tone: 'info', notes: [t(lang, 'pdfFastPages', { pages: got.pages || 0 })] };
        if (isCanceled({ code: got?.error })) throw canceledError();
        return outcome({ ...file.result, pdfError: got?.error || 'pdf_parse' }, again, true);
      }
      const result = await askToRead((message) => sendToTab(tab.id, message), { type: MSG.EXPORT, action: ACTIONS.NONE, allowAbstract: other && allowAbstract ? 'last' : allowAbstract }, signal).catch((e) => {
        if (isCanceled(e)) throw e;
        return { ok: false, error: 'content_unreachable' };
      });
      if (files?.length && result && lacksFullText(result)) return { ok: true, markdown: bareNote(result.meta), filename: '', notes: [] }; // 全文由用户拖进去
      const lost = other && result && (result.ok ? result.abstractOnly : lacksFullText(result)) ? await readOtherPdf(result, { tab, signal, tell }) : null;
      if (lost?.ok) return lost;
      if (!result || (!result.ok && !lost)) return outcome(result, again, true);
      if (!other) found(result);
      // 几篇的说明要挤在一起：只有摘要时，怎么找的就不细说了
      const { notes } = describeResult(other && result.abstractOnly ? { ...result, notices: [onlyAbstract(result)].filter(Boolean) } : other ? result : unsaid(result), lang);
      if (lost) {
        const why = pdfFailText(lang, lost.error, { asking: true });
        const found = fixFor(result, '');
        const fix = { ...found, again: found.again || ['pdf_network', 'pdf_timeout'].includes(lost.error) }; // 断线、超时，再取一次多半就有
        // 连摘要也没有的，至少留下题目，把 PDF 交给 AI
        return { ok: true, markdown: result.ok ? result.markdown : bareNote(result.meta), filename: result.filename || '', tone: 'warn', notes: [...(result.ok ? notes : []), why], fix: fix.urls?.length || !lost.own || lost.error === 'pdf_http' ? fix : { again: fix.again, what: 'pdf', urls: [lost.own] } }; // 没有权限的，打开也看不到
      }
      return { ok: true, markdown: result.markdown, filename: result.filename, tone: lacksText(result) ? 'warn' : 'info', notes, actions: fullTextLink(result), fix: { ...fixFor(result, other ? '' : page.pdf?.url), ...signInLink(result) } };
    },
    progress: (progress) => (progress.stage === 'tables' ? tablesStep(progress) : progress.stage === 'pages' ? pagesStep(progress) : null),
    /** 复制和提问时没有导出记录可看，直接听页面脚本报的数 */
    steps: ({ tab }, tell) => hearSteps(tab, (stage, message) => { const step = STEPS[stage]?.(message); if (step) tell(step); }),
    fromJob: (job, _app, again) => outcome(jobResult(job), again),
    quiet: ({ page }) => [
      page.meta && { id: 'bibtex', label: t(lang, 'popupQuickBibtex'), title: t(lang, 'popupQuickBibtexTitle'), always: true, run: copyBibtex },
      page.pdf && page.type !== 'pdf' && { id: 'pdf-fast', label: t(lang, 'btnPdfFast'), title: t(lang, 'btnPdfFastTitle'), when: t(lang, page.lacking && page.notice?.tone !== 'good' ? 'pdfFastWhenLack' : 'pdfFastWhen'), run: () => parseFast() },
      page.pdf && provider && {
        id: 'pdf', label: t(lang, 'pdfSmall'), title: t(lang, 'pdfButtonTitle', { provider: providerLabel(provider) }), when: t(lang, 'pdfWhen', { provider: providerLabel(provider) }), always: true,
        run: () => pdf.start(page.pdf, page.meta || { title: page.title }, provider),
      },
    ],
    tasks(shared) {
      app = shared;
      pdf = createPdfRow({ lang, getTab: () => shared.tab, getPage: () => shared.page, onResize: () => shared.show() });
      return pdf.root;
    },
  });
}

main();
