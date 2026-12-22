// popup 的纯展示逻辑（不碰 chrome.*，便于测试）。
import { t } from '../../config/i18n';
import { detectSite } from '../../core/sites/registry';
import { errorText, describeResult, freeVersionLabel } from '../../utils/result-text';

/** 只看 URL 和设置就能判断的失败（不用等 content script） */
export function quickCheck(url, settings) {
  const det = detectSite(url || '');
  if (!det.site) return { ok: false, error: 'unsupported_page' };
  if (!det.supported) return { ok: false, error: 'site_planned', siteName: det.site.name };
  if (settings && settings.sites && settings.sites[det.site.id] === false) return { ok: false, error: 'site_disabled', siteName: det.site.name };
  if (!det.isArticle) return { ok: false, error: 'not_article' };
  return { ok: true, siteId: det.site.id, siteName: det.site.name };
}

export function emptyText(lang, check) {
  return errorText(lang, check.error, check);
}

/**
 * 「JATS：导出时检查 · 页面 ✓」。打开弹窗时不请求 Europe PMC，所以 JATS 只显示「导出时检查」。
 */
export function routeItems(lang, routes) {
  const items = [];
  if (routes.jats) {
    items.push({ text: t(lang, 'routeJatsDeferred'), state: 'deferred', desc: t(lang, 'routeJatsDeferred') });
  }
  items.push({ text: `${t(lang, 'routeDom')} ${routes.dom ? '✓' : '✗'}`, state: routes.dom ? 'yes' : 'no', desc: `${t(lang, 'routeDom')}: ${t(lang, routes.dom ? 'routeYes' : 'routeNo')}` });
  if (!routes.dom) {
    items.push({ text: `${t(lang, 'routeAbstract')} ${routes.abstract ? '✓' : '✗'}`, state: routes.abstract ? 'yes' : 'no', desc: `${t(lang, 'routeAbstract')}: ${t(lang, routes.abstract ? 'routeYes' : 'routeNo')}` });
  }
  return items;
}

/** 页脚 <kbd> 只放导出快捷键（同 arxiv-md / zhihu-md）；完整说明放 title */
export function exportShortcut(lang, commands) {
  return ((commands || []).find((c) => c.name === 'export-markdown') || {}).shortcut || t(lang, 'popupNoShortcut');
}

export function shortcutText(lang, commands) {
  const find = (name) => ((commands || []).find((c) => c.name === name) || {}).shortcut || t(lang, 'popupNoShortcut');
  return t(lang, 'popupShortcuts', { export: find('export-markdown'), copy: find('copy-markdown') });
}

/**
 * 只有摘要时能走的几条路，按可行程度排序，第一条当主按钮。
 * 免费版本不需要权限排最前；填 Key 和解析 PDF 要有机构权限；「导出摘要」永远在最后兜底。
 * @param {object} result pipeline 的 abstract_only 结果
 * @param {{ pdfUrl?: string, provider?: string }} page 本页 PDF 地址；provider 只在填好 Key 时传
 * @returns {{ kind: string, label: string, desc: string, href?: string, pdfUrl?: string }[]}
 */
export function paywallSteps(lang, result, { pdfUrl = '', provider = '' } = {}) {
  const steps = [];
  for (const l of (result.openVersions || []).slice(0, 3)) {
    if (l.kind === 'arxiv') steps.push({ kind: 'open', label: t(lang, 'stepOpenArxiv'), desc: t(lang, 'stepOpenArxivDesc'), href: l.url });
    else if (l.pdfUrl && provider) steps.push({ kind: 'parse', label: t(lang, 'stepParseFree'), desc: freeVersionLabel(lang, l), pdfUrl: l.pdfUrl, href: l.url });
    else steps.push({ kind: 'open', label: t(lang, 'stepOpenFree'), desc: freeVersionLabel(lang, l), href: l.url });
  }
  const elsevier = (result.notices || []).find((n) => n.code === 'elsevier_fallback');
  if (elsevier && elsevier.reason === 'auth') {
    steps.push({ kind: 'key', label: t(lang, 'stepCheckKey'), desc: describeResult({ ok: true, notices: [elsevier] }, lang).notes[0] });
  } else if (!elsevier && /^10\.1016\//i.test((result.meta && result.meta.doi) || '')) {
    steps.push({ kind: 'key', label: t(lang, 'stepFillKey'), desc: t(lang, 'stepFillKeyDesc') });
  }
  if (pdfUrl) steps.push({ kind: 'pdf-fast', label: t(lang, 'btnPdfFast'), desc: t(lang, 'stepPdfFastDesc') });
  if (result.fullTextUrl) steps.push({ kind: 'open', label: t(lang, 'stepOpenPublisher'), desc: t(lang, 'stepOpenPublisherDesc'), href: result.fullTextUrl });
  steps.push({ kind: 'abstract', label: t(lang, 'btnExportAbstract'), desc: '' });
  return steps;
}

/** 标题下面那句「为什么」：Elsevier 接口说过原因就用它的 */
export function paywallReason(lang, result) {
  const elsevier = (result.notices || []).find((n) => n.code === 'elsevier_fallback' && n.reason !== 'auth');
  return elsevier ? describeResult({ ok: true, notices: [elsevier] }, lang).notes[0] : t(lang, 'paywallDesc');
}
