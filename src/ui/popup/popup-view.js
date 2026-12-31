// popup 的纯展示逻辑（不碰 chrome.*，便于测试）。
import { t } from '../../config/i18n';
import { SITES, detectSite, noteIds } from '../../core/sites/registry';
import { errorText, describeResult, fileOf, freeVersionLabel, lookedText, pdfFailText, readPdfLabel } from '../../utils/result-text';
import { doiInUrl, pdfName, worthOpening } from '../../utils/open-pdf';

/** 只看 URL 和设置就能判断的失败（不用等 content script） */
export function quickCheck(url, settings) {
  const det = detectSite(url || '');
  if (!det.site) return { ok: false, error: 'unsupported_page' };
  if (!det.supported) return { ok: false, error: 'site_planned', siteName: det.site.name };
  if (settings && settings.sites && settings.sites[det.site.id] === false) return { ok: false, error: 'site_disabled', siteName: det.site.name };
  if (!det.isArticle) return { ok: false, error: 'not_article' };
  return { ok: true, siteId: det.site.id, siteName: det.site.name };
}

/** 能和别的文章一起问的标签页；同一篇文章的编号一样就只算一次 */
export function siblingOf(tab, settings) {
  const url = (tab && tab.url) || '';
  if (!quickCheck(url, settings).ok) return null;
  const { ids = {} } = detectSite(url);
  const key = String(ids.doi || ids.pmcid || ids.pmid || JSON.stringify(ids)).toLowerCase();
  const title = String(tab.title || '').replace(/(?: - Abstract)? - (?:PubMed|PMC|Europe PMC)\s*$/, '').trim(); // 网站名占地方，不说明是哪一篇
  return { key, title: title || url };
}

/** 打开着的 PDF：题录从文章页带过来的就写上，没有就只说这是 PDF */
export function pdfPage(lang, { tab, trail, siteName = '' }) {
  const meta = trail?.meta || {};
  const doi = meta.doi || doiInUrl(tab.url);
  let host = '';
  try { host = new URL(tab.url).hostname.replace(/^www\./, ''); } catch (_) { /* 不写 */ }
  return {
    kind: 'note', type: 'pdf', title: meta.title || pdfName(tab), masthead: meta.journal || siteName || host,
    facts: [doi && [{ code: doi }], [t(lang, 'pdfOpenHere')]].filter(Boolean),
    ids: [...new Set([...(trail?.ids || []), ...noteIds({ ...meta, doi })])],
    meta: meta.title ? meta : null, images: false, pdf: { url: tab.url },
  };
}

export function emptyText(lang, check) {
  return errorText(lang, check.error, check);
}

/** 文章的编号，和全文从哪来。本页没有全文时不写在这里，另有一块提醒（见 lackingText） */
export function articleFacts(lang, { ids, routes }) {
  return [
    [ids.doi && { code: ids.doi }],
    [ids.pmcid, ids.pmid && `PMID ${ids.pmid}`],
    routes.dom ? [t(lang, 'routeHere'), routes.jats && t(lang, 'routeJatsDeferred')] : [],
  ].map((line) => line.filter(Boolean)).filter((line) => line.length);
}

/** 本页没有全文：点保存或提问之前就说清楚，再说接下来会发生什么。打开弹窗时不联网，所以只说会去找 */
export function lackingText(lang, { ids, routes, locked }) {
  if (routes.dom) return null;
  const next = routes.jats && ids.pmcid ? 'lackPmc' : routes.jats || routes.open ? 'lackLook' : ids.doi ? 'lackOff' : 'lackNoWay';
  return {
    title: t(lang, `${routes.abstract ? 'lackAbstract' : 'lackNothing'}${locked ? 'Locked' : ''}`),
    text: t(lang, next),
    action: t(lang, routes.jats || routes.open ? 'lackFind' : 'lackWays'),
    known: next === 'lackPmc',
    signIn: (locked && locked.signIn) || '',
  };
}

/**
 * 只有摘要时能走的几条路，按可行程度排序，第一条当主按钮。
 * 免费版本不需要权限排最前；填 Key 和解析 PDF 要有机构权限；「导出摘要」在最后兜底，连摘要也没有时不给。
 * 已经在出版商页面上时不再叫人去打开它，改成连上机构网络后刷新。
 * @param {object} result pipeline 的 abstract_only 结果
 * @param {{ pdfUrl?: string, provider?: string, siteId?: string }} page 本页 PDF 地址；provider 只在填好 Key 时传；copying：正在复制，读出的文字也进剪贴板
 * @returns {{ kind: string, label: string, desc: string, href?: string, pdfUrl?: string }[]}
 */
export function paywallSteps(lang, result, { pdfUrl = '', provider = '', siteId = '', copying = false } = {}) {
  const steps = [];
  for (const l of (result.openVersions || []).slice(0, 3)) {
    if (l.kind === 'arxiv') steps.push({ kind: 'open', label: t(lang, 'stepOpenArxiv'), desc: t(lang, 'stepOpenArxivDesc'), href: l.url });
    else if (l.kind === 'pmc') steps.push({ kind: 'open', label: `${t(lang, 'stepOpenFree')} · PubMed Central`, desc: t(lang, 'stepOpenPmcDesc'), href: l.url });
    else if (l.pdfUrl && provider) steps.push({ kind: 'parse', label: t(lang, 'stepParseFree'), desc: freeVersionLabel(lang, l), pdfUrl: l.pdfUrl, href: l.url });
    else if (l.textUrl && !result.pdfError) steps.push({ kind: 'pdf-fast', label: t(lang, 'stepReadFree'), desc: freeVersionLabel(lang, l), pdfUrl: l.textUrl, href: l.url });
    else if (l.pdfUrl && (!l.textUrl || worthOpening(result.pdfError))) steps.push({ kind: 'visit', label: t(lang, 'stepOpenFreePdf'), desc: t(lang, copying ? 'copyVisit' : 'saveVisit'), pdfUrl: l.pdfUrl, href: l.url });
    else steps.push({ kind: 'open', label: t(lang, 'stepOpenFree'), desc: freeVersionLabel(lang, l), href: l.url });
  }
  const { locked } = result;
  if (locked && locked.signIn) steps.push({ kind: 'open', label: t(lang, 'stepSignIn'), desc: t(lang, 'stepSignInDesc'), href: locked.signIn, signIn: true });
  const elsevier = (result.notices || []).find((n) => n.code === 'elsevier_fallback');
  if (elsevier && elsevier.reason === 'auth') {
    steps.push({ kind: 'key', label: t(lang, 'stepCheckKey'), desc: describeResult({ ok: true, notices: [elsevier] }, lang).notes[0] });
  } else if (!elsevier && /^10\.1016\//i.test((result.meta && result.meta.doi) || '')) {
    steps.push({ kind: 'key', label: t(lang, 'stepFillKey'), desc: t(lang, 'stepFillKeyDesc') });
  }
  if (pdfUrl && !locked && !result.pdfError) steps.push({ kind: 'pdf-fast', label: t(lang, copying ? 'stepUsePdf' : 'btnPdfFast'), desc: t(lang, 'stepPdfFastDesc'), pdfUrl });
  else if (pdfUrl && !locked && worthOpening(result.pdfError)) steps.push({ kind: 'visit', label: t(lang, 'openPdf'), desc: t(lang, copying ? 'copyVisit' : 'saveVisit'), pdfUrl });
  if ((SITES.find((x) => x.id === siteId) || {}).publisher) steps.push({ kind: 'reload', label: t(lang, 'stepReload'), desc: t(lang, 'stepReloadDesc') });
  else if (result.fullTextUrl) steps.push({ kind: 'open', label: t(lang, 'stepOpenPublisher'), desc: t(lang, 'stepOpenPublisherDesc'), href: result.fullTextUrl });
  if (result.error !== 'no_content') steps.push({ kind: 'abstract', label: t(lang, 'btnExportAbstract'), desc: '' });
  return steps;
}

/**
 * 提问时取不到全文：每条路都把这个问题接着问完。read 在页面里读出 PDF 的文字，读过没读成就不再给；带 files 的会复制问题、打开 AI，再打开这些；PMC 的网页上能带着全文再问一次
 * @returns {{ kind: string, label?: string, desc: string, href?: string, files?: string[], what?: string }[]}
 */
export function askSteps(lang, result, { pdfUrl = '', siteId = '', site = '' } = {}) {
  const versions = (result.openVersions || []).slice(0, 2);
  const steps = versions.flatMap((l) => {
    if (l.kind === 'pmc') return [{ kind: 'open', label: `${t(lang, 'stepOpenFree')} · PubMed Central`, desc: t(lang, 'askInPmc'), href: l.url }];
    const url = result.pdfError ? '' : l.textUrl;
    const where = freeVersionLabel(lang, l);
    const file = !url && (l.pdfUrl || l.kind === 'arxiv') && (!l.textUrl || worthOpening(result.pdfError)) && fileOf(l);
    return [
      file && { kind: 'visit', label: t(lang, 'stepOpenFreePdf'), desc: t(lang, 'askVisit'), pdfUrl: file },
      url && { kind: 'read', label: readPdfLabel(lang, site, true), desc: t(lang, 'askReadFreeDesc', { where }), pdfUrl: url },
      { kind: 'hand', what: 'fulltext', files: [fileOf(l)], desc: url ? t(lang, 'askHandToo') : file ? t(lang, 'askHandSelf') : where },
    ].filter(Boolean);
  });
  const signIn = paywallSteps(lang, { ...result, openVersions: [] }, { siteId }).find((step) => step.signIn);
  if (signIn) steps.push({ ...signIn, desc: t(lang, 'askAfterSignIn') });
  if (result.locked) pdfUrl = ''; // 要登录才给全文的，PDF 也打不开
  const readable = pdfUrl && !result.pdfError;
  const read = readable && { kind: 'read', label: readPdfLabel(lang, site, false), desc: t(lang, 'askReadPdfDesc'), pdfUrl };
  if (read && steps[0]?.kind === 'visit') steps.unshift(read); // 免费版本要换一页去点图标，本页的 PDF 点一下就能试
  else if (read) steps.push(read);
  else if (pdfUrl && !versions.length && worthOpening(result.pdfError)) steps.push({ kind: 'visit', label: t(lang, 'openPdf'), desc: t(lang, 'askVisit'), pdfUrl });
  // 免费版本已经能交给 AI 时，不再多给一份可能打不开的
  if (pdfUrl && !(readable && steps.some((step) => step.kind === 'hand'))) steps.push({ kind: 'hand', what: 'pdf', files: [pdfUrl], desc: t(lang, readable ? 'askHandToo' : worthOpening(result.pdfError) ? 'askHandSelf' : 'askPdfDesc') });
  if (result.error !== 'no_content') steps.push({ kind: 'abstract', label: t(lang, 'askAbstract'), desc: t(lang, 'askAbstractDesc') });
  for (const step of paywallSteps(lang, { ...result, openVersions: [] }, { siteId })) {
    if (step.kind === 'key') steps.push(step);
    else if (step.kind === 'reload') steps.push({ ...step, desc: t(lang, 'askAfterReload') });
    else if (step.kind === 'open' && !step.signIn) steps.push({ ...step, desc: t(lang, 'askAtPublisher') });
  }
  return steps;
}

/** 标题下面那句「为什么」：Elsevier 接口说过原因就用它的 */
export function paywallReason(lang, result, how = {}) {
  if (result.pdfError) return pdfFailText(lang, result.pdfError, how);
  const elsevier = (result.notices || []).find((n) => n.code === 'elsevier_fallback' && n.reason !== 'auth');
  if (elsevier) return describeResult({ ok: true, notices: [elsevier] }, lang).notes[0];
  const free = result.openVersions || [];
  if (free[0]?.pdfUrl && !free[0].textUrl && !free.some((l) => l.kind === 'pmc')) return `${freeVersionLabel(lang, free[0])}${lang === 'zh' ? '。' : '. '}${t(lang, 'paywallDescFreeVisit')}`;
  if (free.length) return t(lang, free.some((l) => l.kind === 'pmc') ? 'paywallDescPmc' : free[0].textUrl ? 'paywallDescFreePdf' : 'paywallDescFree');
  const why = t(lang, result.locked ? 'paywallDescLocked' : result.error === 'no_content' ? 'paywallDescNone' : 'paywallDesc');
  return result.looked === 'network' ? lookedText(lang, result) : [lookedText(lang, result), why].filter(Boolean).join(lang === 'zh' ? '' : ' ');
}
