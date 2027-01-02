// 导出流程（PRD §2.2 三级取数；L3 PDF 解析是单独的入口，见 src/background/pdf-task.js）：
//   PMC / Europe PMC 页：有 PMCID 且开启「优先结构化来源」→ Europe PMC fullTextXML；失败或超时 → 当前页 DOM
//   PubMed 页：DOM 取题录和摘要；有 PMCID → Europe PMC 全文；否则「仅摘要」
//   出版商页（Springer/BMC、Nature、Frontiers、MDPI、PLOS、eLife），开启「优先结构化来源」时：
//     出版商自己的 XML（Frontiers 的 citation_xml_url、PLOS 的 Download XML）→ 按 DOI 查 Europe PMC，开放获取就取 fullTextXML → 当前页 DOM
// 只剩摘要、是 Elsevier 的文章（10.1016/ 或 ScienceDirect 的 PII）、用户填了 Elsevier API Key 时：先取 Elsevier 全文接口（正式版，按机构网络判断权限）
// 只剩摘要、开启了「查找免费版本」时：按 DOI 查 Unpaywall 和 bioRxiv / medRxiv（后台），取 PMC 或预印本的 JATS（见 core/oa/open-version.js）
// 最后只剩摘要时默认不导出（返回 ERR.ABSTRACT_ONLY，带全文 / PDF 链接），用户在弹窗里选「仍导出摘要」才传 allowAbstract
// 纯函数 + 注入依赖（fetchJats、services），content script 和测试共用。
import { pmcSiteUrl } from '../assets';
import { readablePdf } from '../oa/open-version';
import { hasBody, hasContent, SOURCE_ROUTES } from '../article-ir';
import { parseJats } from '../parsers/jats';
import { parseElsevier } from '../parsers/elsevier';
import { isElsevierDoi } from '../elsevier/client';
import { extractPmc } from '../adapters/pmc';
import { extractEuropePmc } from '../adapters/europepmc';
import { extractPubmed } from '../adapters/pubmed';
import { PUBLISHER_ADAPTERS, PUBLISHER_CONFIGS } from '../adapters/publishers';
import { addExtraFigures, withOpenCaptions, extractTablePage } from '../adapters/dom-article';
import { detectSite } from '../sites/registry';
import { renderMarkdown } from '../render/markdown';
import { escapeMarkdown, MISSING_FORMULA } from '../render/inline';
import { buildFilename } from '../filename';
import { normalizeExportSettings } from '../export-options';
import { ERR, NOTICE } from '../errors';
import { normalizePmcid } from '../ids';
import { planAssets, assetAlternates } from './zip-plan';
import { signInWall } from '../sign-in-wall';
import { isOpenAccessPdf } from '../oa/open-access';
import { findRetraction, mergeRetraction } from '../retraction';

/** 站点 id → 从页面取文章；to-md-mcp 的离线转换也用 */
export const DOM_ADAPTERS = Object.fromEntries(Object.entries({
  pmc: extractPmc,
  europepmc: extractEuropePmc,
  pubmed: extractPubmed,
  ...PUBLISHER_ADAPTERS,
}).map(([id, extract]) => [id, (doc, url, ids) => {
  const ir = extract(doc, url, ids);
  const retracted = findRetraction(doc, url, ir.meta);
  if (retracted) ir.meta.retracted = retracted;
  return ir;
}]));

function fail(error, extra = {}) {
  return { ok: false, error, ...extra };
}

const VERIFY_TITLE = /^(just a moment|attention required|verify(ing)? (that )?you are (a )?human|are you a (robot|human)|human verification|security (check|verification)|client challenge|请稍候|安全验证)/i;

/** 网站拦下来的人机验证页（Cloudflare 等）：地址还是文章的，内容不是。只在取不到正文时才看 */
export function isVerificationPage(doc) {
  return VERIFY_TITLE.test((doc.title || '').trim())
    || !!doc.querySelector('#challenge-form, #challenge-error-text, #cf-challenge-running, #px-captcha, script[src*="/cdn-cgi/challenge-platform/"][src*="/orchestrate/"]');
}

const MISSING_TITLE = /^\W*(?:(?:error )?404\b|(?:page|article|content|document|doi) (?:not found|unavailable|does not exist|cannot be found)|not found\b|找不到页面)/i;

/** 地址像文章、网站却说没有这一页（撤下、写错的 DOI）。只在取不到正文时才看 */
export function isMissingPage(doc) {
  return !doc.querySelector('meta[name="citation_title" i]') && [doc.title, doc.querySelector('h1')?.textContent].some((x) => MISSING_TITLE.test((x || '').trim()));
}

/** 页面状态检查（不联网）：popup 显示平台、ID、可用通道 */
export function inspectPage(doc, url, rawSettings) {
  const settings = normalizeExportSettings(rawSettings);
  const det = detectSite(url);
  const base = {
    siteId: det.site ? det.site.id : null,
    siteName: det.site ? det.site.name : null,
    supported: det.supported,
    isArticle: det.isArticle,
  };
  if (!det.site) return { ...base, ok: false, error: ERR.UNSUPPORTED_PAGE };
  if (!det.supported) return { ...base, ok: false, error: ERR.SITE_PLANNED };
  if (settings.sites[det.site.id] === false) return { ...base, ok: false, error: ERR.SITE_DISABLED };
  if (!det.isArticle) return { ...base, ok: false, error: ERR.NOT_ARTICLE };
  const ir = DOM_ADAPTERS[det.site.id](doc, url, det.ids);
  const m = ir.meta;
  const domFull = det.site.id !== 'pubmed' && hasBody(ir);
  if (!hasContent(ir) && isVerificationPage(doc)) return { ...base, ok: false, error: ERR.VERIFICATION };
  if (!hasContent(ir) && isMissingPage(doc)) return { ...base, ok: false, error: ERR.PAGE_MISSING };
  return {
    ...base,
    ok: !!m.title,
    error: m.title ? undefined : ERR.NO_CONTENT,
    title: m.title,
    retracted: m.retracted || null,
    ids: { doi: m.doi, pmid: m.pmid, pmcid: m.pmcid },
    locked: domFull ? null : signInWall(doc, url),
    // L3 PDF 解析用：PDF 地址、是否开放获取（只用于显示，不拦截上传），任务文件名和 front matter 用的题录
    pdf: m.pdfUrl ? { url: m.pdfUrl, openAccess: isOpenAccessPdf({ pageUrl: url, pdfUrl: m.pdfUrl, license: m.license }), license: m.license } : null,
    meta: {
      title: m.title,
      year: m.year,
      doi: m.doi,
      pmid: m.pmid,
      pmcid: m.pmcid,
      journal: m.journal,
      volume: m.volume,
      issue: m.issue,
      pages: m.pages,
      url: m.url || url,
      ...(m.retracted ? { retracted: m.retracted } : {}),
      authors: (m.authors || []).slice(0, 50).map((a) => ({ name: a.name })),
    },
    routes: {
      // jats：有 PMCID 才可能；是否真的可用（OA）要由后台探测
      jats: det.site.publisher
        ? settings.preferJats && !!(m.doi || (det.site.siteXml && siteXmlUrl(doc, url, det.site.xmlLink)))
        : !!m.pmcid && (det.site.id === 'pubmed' || settings.preferJats),
      dom: domFull,
      // 别处的免费版本：按 DOI 查，保存或提问时才联网
      open: settings.findOpenVersions && !!m.doi,
      abstract: (ir.abstract || []).length > 0,
    },
  };
}

const FLOAT_KEY = /^\s*(extended data\s+|supplementary\s+)?(fig(?:ure)?|table|box)\.?\s*(S?\d+[A-Za-z]?)\b(?:\s*[-–—]\s*(?:figure|table)\s+supplement\s+(\d+))?/i;

/** 「Fig. 1」「Figure 1」「Extended Data Table 2」→ fig:1 / table:2 / extended:table:2，用来对齐 JATS 和页面上的同一张图 */
export function floatKey(label) {
  const m = String(label || '').match(FLOAT_KEY);
  if (!m) return '';
  const kind = /^fig/i.test(m[2]) ? 'fig' : m[2].toLowerCase();
  return `${m[1] ? 'extended:' : ''}${kind}:${m[3].toUpperCase()}${m[4] ? `:s${m[4]}` : ''}`;
}

const fileStem = (src) => String(src).split(/[?#]/)[0].split('/').pop().replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase();

/**
 * 出版商页面走 Europe PMC JATS 时，图片地址默认是 PMC 的：从别的网站请求时 PMC 返回的 301 没有 CORS 头，
 * 扩展后台请求又会拿到 PMC 的防爬验证页，ZIP 一张都打不进（QA JM-M2-01）。所以按图号换成页面上出版商自己的图片地址
 * （如 eLife 的 iiif），PMC 地址留作备选。
 */
export function preferPageImages(ir, dom) {
  const byKey = new Map();
  const byFile = new Map(); // 没有图号的图（算法、图形摘要）按文件名对：…/41598_2025_2410_Figa_HTML.png
  for (const x of [...dom.figures, ...dom.tables]) {
    const k = floatKey(x.label);
    if (k && x.src && !byKey.has(k)) byKey.set(k, x.src);
    if (x.src) byFile.set(fileStem(x.src), x.src);
  }
  for (const x of [...ir.figures, ...ir.tables]) {
    const key = floatKey(x.label);
    const pageSrc = key ? byKey.get(key) : x.src && fileStem(x.src).length > 3 && byFile.get(fileStem(x.src));
    if (!x.src || !pageSrc || pageSrc === x.src) continue;
    x.altSrc = x.src;
    x.src = pageSrc;
  }
  return ir;
}

function finish(ir, settings, notices, now, format = 'md', looked = {}) {
  // ZIP：图片链接先写成包内路径（images/…），由调用方下载图片并打包
  const plan = format === 'zip' && settings.includeImages ? planAssets(ir) : null;
  const alternates = plan ? assetAlternates(ir) : null;
  const markdown = renderMarkdown(ir, {
    includeImages: settings.includeImages,
    now,
    rewriteAsset: plan ? (src) => plan.get(src) : null,
    frontMatterStyle: settings.frontMatterStyle,
    customTags: settings.customTags,
    appendBibtex: settings.appendBibtex,
  });
  if (ir.meta.retracted) notices.push({ code: NOTICE.RETRACTED });
  if (ir.notices.includes(NOTICE.EQUATION_IMAGE)) notices.push({ code: NOTICE.EQUATION_IMAGE });
  // 缺了什么按最后写出来的内容数，不按解析时的提示数
  const formulas = markdown.split(escapeMarkdown(MISSING_FORMULA)).length + markdown.split(MISSING_FORMULA).length - 2;
  if (formulas) notices.push({ code: NOTICE.FORMULA_MISSING, count: formulas });
  const tables = ir.tables.filter((x) => !x.rows.length && !x.src).length;
  const pictures = ir.tables.filter((x) => !x.rows.length && x.src).map((x) => pmcSiteUrl(x.src) || x.src);
  if (pictures.length) notices.push({ code: NOTICE.TABLE_IMAGE, count: pictures.length, urls: pictures });
  if (ir.notices.includes(NOTICE.FIGURE_CUT)) notices.push({ code: NOTICE.FIGURE_CUT });
  if (tables) notices.push({ code: NOTICE.TABLE_MISSING, count: tables });
  if (ir.meta.abstractOnly) notices.push({ code: NOTICE.ABSTRACT_ONLY, fullTextUrl: ir.meta.fullTextUrl, ...looked });
  return {
    ok: true,
    markdown,
    filename: buildFilename(ir.meta, settings.filenameTemplate),
    route: ir.sourceRoute,
    abstractOnly: !!ir.meta.abstractOnly,
    complete: pageIsComplete(ir),
    notices,
    meta: {
      title: ir.meta.title,
      authors: (ir.meta.authors || []).slice(0, 50).map((a) => ({ name: a.name })),
      journal: ir.meta.journal || '',
      year: ir.meta.year || null,
      doi: ir.meta.doi,
      pmid: ir.meta.pmid,
      pmcid: ir.meta.pmcid,
      license: ir.meta.license,
      pdfUrl: ir.meta.pdfUrl || '',
    },
    ...(plan ? { assets: [...plan].map(([url, path]) => ({ url, path, alts: [pmcSiteUrl(url), ...(alternates.get(url) || []).map((x) => pmcSiteUrl(x) || x)].filter(Boolean) })) } : {}),
  };
}

const same = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * 取回的 JATS 必须是当前这篇文章（QA JM-01）：
 * 页面上的 PMID 或 DOI 与 JATS 一致即通过；两边都有却不一致即拒绝；
 * 没有可比的独立 ID 时，只信任 URL 里直接给出的 PMCID（PMC 页、Europe PMC /article/PMC/ 页）。
 */
export function jatsMatchesPage(jatsMeta, pageMeta, urlIds = {}) {
  if (same(jatsMeta.pmid, pageMeta.pmid) || same(jatsMeta.doi, pageMeta.doi)) return true;
  const comparable = (jatsMeta.pmid && pageMeta.pmid) || (jatsMeta.doi && pageMeta.doi);
  if (comparable) return false;
  return same(urlIds.pmcid, jatsMeta.pmcid);
}

/**
 * URL 和页面都给出了 PMCID / PMID 却不相同。DOI 不比：出版商地址里的 DOI 是按路径推出来的（Nature 的 slug），
 * 推错了会把正常页面也拦下来
 */
export function staleDom(urlIds = {}, pageMeta = {}) {
  return ['pmcid', 'pmid'].some((k) => urlIds[k] && pageMeta[k] && !same(urlIds[k], pageMeta[k]));
}

/** 页面声明的同站 XML（citation_xml_url，或 xmlLink 指的下载链接）；跨站的不用 */
export function siteXmlUrl(doc, url, xmlLink = '') {
  const meta = doc.querySelector('meta[name="citation_xml_url"]');
  const link = xmlLink ? doc.querySelector(xmlLink) : null;
  const href = (meta && meta.getAttribute('content')) || (link && link.getAttribute('href'));
  if (!href) return '';
  try {
    const x = new URL(href, url);
    const page = new URL(url);
    return x.protocol === 'https:' && x.host === page.host ? x.href : '';
  } catch (_) {
    return '';
  }
}

/**
 * 出版商 XML 里的图片是相对文件名（fpsyg-04-00863-g001.tif）或 DOI（info:doi/10.1371/journal.pcbi.1.g001，末尾不是扩展名）：到当前页面上找同名的图片 / 文件链接，找不到就不给地址
 */
export function domAssetResolver(doc, url) {
  const urls = [];
  for (const img of Array.from(doc.querySelectorAll('img'))) {
    for (const a of ['data-large', 'data-original', 'data-src', 'src']) {
      const v = img.getAttribute(a);
      if (v) { try { urls.push(new URL(v, url).href); } catch (_) { /* 忽略 */ } }
    }
  }
  const links = Array.from(doc.querySelectorAll('a[href]')).map((a) => { try { return new URL(a.getAttribute('href'), url).href; } catch (_) { return ''; } }).filter(Boolean);
  return (href, kind) => {
    const name = String(href || '').split(/[?#]/)[0].split('/').pop().toLowerCase();
    const base = /^info:doi\//i.test(href) ? name : name.replace(/\.[a-z0-9]{2,5}$/, '');
    if (!base || base.length < 4) return '';
    const pool = kind === 'image' ? urls : links;
    return pool.find((u) => u.toLowerCase().includes(base)) || '';
  };
}

/**
 * 当前页面的文章。MDPI 总是先用服务器给的 HTML；别的站点只在本页缺了东西时用（eLife：公式画出来后取不到内容、图注被截短又点不开）：
 * 服务器的 HTML 里还是 MathML 或 TeX 原文，图注也是全的；附图在另一页，同时取来。缺的没有变少就用当前页面。
 */
async function extractPage(det, doc, url, services) {
  const extract = (page) => DOM_ADAPTERS[det.site.id](page, url, det.ids);
  const cfg = PUBLISHER_CONFIGS[det.site.id];
  const current = det.site.serverHtml ? null : withOpenCaptions(doc, cfg, () => extract(doc));
  // 点开才全的页面不列补充材料：结构化来源照样值得等，不因为本页看着全了就少等
  if (current && cfg?.cutOpen && doc.querySelector(cfg.cut)) current.worthWaiting = true;
  if ((det.site.serverHtml || current.lost) && services.fetchPageHtml && typeof DOMParser !== 'undefined') {
    const page = url.split(/[?#]/)[0].replace(/\/$/, '');
    const extra = cfg?.extraFigures && services.fetchFiguresPage;
    const [res, figures] = await Promise.all([
      callService(services.fetchPageHtml, url.split('#')[0]),
      extra ? callService(services.fetchFiguresPage, page + cfg.extraFigures.page) : null,
    ]);
    if (res.ok && res.html) {
      try {
        const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
        const parsed = parse(res.html);
        if (figures?.ok) addExtraFigures(parsed, parse(figures.html), cfg);
        if (cfg?.extraFigures) addExtraFigures(parsed, doc, cfg);
        const ir = extract(parsed);
        if (hasBody(ir) && (!current || ir.lost < current.lost)) return { doc: parsed, ir };
      } catch (_) { /* The current page remains available. */ }
    }
  }
  return { doc, ir: current || extract(doc) };
}

const TABLE_REQUESTS = 3;

/** 本页只放了「完整表格」链接的表（Springer / Nature）：到同一篇文章的表格页把内容取回来，取不到的保留链接 */
async function fillTables(ir, url, siteId, services) {
  const cfg = PUBLISHER_CONFIGS[siteId];
  const queue = ir.tables.filter((x) => !x.rows.length && !x.src && x.href);
  if (!queue.length || !cfg || !cfg.tablePage || !services.fetchTablePage || typeof DOMParser === 'undefined') return;
  const total = queue.length;
  let done = 0;
  services.onTables?.(done, total);
  const worker = async () => {
    for (let table = queue.shift(); table; table = queue.shift()) {
      const res = await callService(services.fetchTablePage, table.href);
      services.onTables?.(++done, total);
      if (!res.ok) continue;
      try {
        const got = extractTablePage(new DOMParser().parseFromString(res.html, 'text/html'), url, cfg, ir.refs);
        if (got && got.rows.length) Object.assign(table, { rows: got.rows, foot: got.foot, href: '' });
      } catch (_) { /* 保留链接 */ }
    }
  };
  await Promise.all(Array.from({ length: TABLE_REQUESTS }, worker));
}

async function callService(fn, ...args) {
  try {
    return (await fn(...args)) || { ok: false, reason: 'network' };
  } catch (_) {
    return { ok: false, reason: 'network' };
  }
}

/** 本页正文已经完整时，最多等 Europe PMC 这么久，再等就先用本页 */
export const STRUCTURED_BUDGET_MS = 3000;

/** 本页自己就能给出完整的文章：有正文，每张表都有内容（不是图片或「完整表格」链接），公式都取到了、不是图片 */
export function pageIsComplete(ir) {
  return hasBody(ir) && ir.tables.every((x) => x.rows.length > 0)
    && ![NOTICE.EQUATION_IMAGE, NOTICE.FORMULA_MISSING, NOTICE.FIGURE_CUT].some((n) => ir.notices.includes(n));
}

/**
 * 本页不完整时一直等结构化来源；完整时只等 budgetMs，超过就返回 null（原因 slow）。
 * 后台那次请求不取消，成功后会进缓存，下次导出或复制直接用。
 */
async function withinBudget(load, dom, budgetMs, notices) {
  if (!pageIsComplete(dom) || dom.worthWaiting) return load(notices);
  const own = [];
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve('late'), budgetMs); });
  const got = await Promise.race([load(own), late]);
  clearTimeout(timer);
  if (got === 'late') {
    notices.push({ code: NOTICE.JATS_FALLBACK, reason: 'slow' });
    return null;
  }
  notices.push(...own);
  return got;
}

async function tryJats(pmcid, url, fetchJats, notices, verify) {
  let res;
  try {
    res = await fetchJats(pmcid);
  } catch (_) {
    res = { ok: false, reason: 'network' };
  }
  if (!res || !res.ok) {
    notices.push({ code: NOTICE.JATS_FALLBACK, reason: (res && res.reason) || 'network' });
    return null;
  }
  try {
    const ir = parseJats(res.xml, { pmcid, url });
    if (!hasContent(ir)) throw new Error('empty');
    if (verify && !verify(ir.meta)) {
      notices.push({ code: NOTICE.JATS_FALLBACK, reason: 'mismatch' });
      return null;
    }
    if (!ir.meta.pmcid) ir.meta.pmcid = normalizePmcid(pmcid);
    return ir;
  } catch (_) {
    notices.push({ code: NOTICE.JATS_FALLBACK, reason: 'parse' });
    return null;
  }
}

/**
 * @param {{ doc:Document, url:string, settings?:object, fetchJats:(pmcid:string)=>Promise<object>, now?:Date }} args
 */
/** 出版商页面：出版商自己的 XML → Europe PMC（按 DOI）→ 返回 JATS 的 IR，失败返回 null（原因记进 notices） */
async function publisherJats({ det, dom, doc, url, fetchJats, services, notices }) {
  const sameDoi = (jatsMeta) => !dom.meta.doi || !jatsMeta.doi || same(jatsMeta.doi, dom.meta.doi);
  const xmlUrl = det.site.siteXml ? siteXmlUrl(doc, url, det.site.xmlLink) : '';
  if (xmlUrl && services.fetchSiteXml) {
    const res = await callService(services.fetchSiteXml, xmlUrl);
    if (res.ok) {
      try {
        const ir = parseJats(res.xml, { url, sourceRoute: det.site.xmlRoute, assetUrl: domAssetResolver(doc, url) });
        if (hasContent(ir) && sameDoi(ir.meta)) return ir;
        notices.push({ code: NOTICE.JATS_FALLBACK, reason: hasContent(ir) ? 'mismatch' : 'parse' });
      } catch (_) {
        notices.push({ code: NOTICE.JATS_FALLBACK, reason: 'parse' });
      }
    }
  }
  if (!dom.meta.doi || !services.lookupDoi) return null;
  const look = await callService(services.lookupDoi, dom.meta.doi);
  if (look.retracted) dom.meta.retracted = mergeRetraction(dom.meta.retracted, { notice: '', reason: '' });
  if (!look.ok) {
    notices.push({ code: NOTICE.JATS_FALLBACK, reason: look.reason || 'network' });
    return null;
  }
  // 查到的 PMCID 来自 DOI 检索：JATS 里的 DOI 必须和页面一致
  return tryJats(look.pmcid, url, fetchJats, notices, (jatsMeta) => !!jatsMeta.doi && same(jatsMeta.doi, dom.meta.doi));
}

/** 取不到全文、用户没说要摘要：不生成文件，告诉调用方去哪里找全文（openVersions：别处的免费版本链接）。连摘要也没有的（来信、评论）是 no_content */
function noFullText(ir, notices, openVersions = [], looked = '', locked = null) {
  const m = ir.meta;
  return fail((ir.abstract || []).length ? ERR.ABSTRACT_ONLY : ERR.NO_CONTENT, { notices, fullTextUrl: m.fullTextUrl || '', pdfUrl: m.pdfUrl || '', openVersions, looked, locked, meta: { title: m.title, doi: m.doi, pmid: m.pmid, pmcid: m.pmcid } });
}

/**
 * Elsevier 全文接口（后台带用户的 Key 请求，Key 不经过页面）：拿到正文就用；DOI 必须一致（按 PII 请求时以 PII 为准）
 */
async function elsevierFullText(dom, url, ids, services, notices) {
  const pii = ids.pii || '';
  if (!services.fetchElsevier || !(isElsevierDoi(dom.meta.doi) || pii)) return null;
  const res = await callService(services.fetchElsevier, { doi: dom.meta.doi, pii });
  if (!res.ok) {
    if (res.reason !== 'no_key') notices.push({ code: NOTICE.ELSEVIER_FALLBACK, reason: res.reason || 'network' });
    return null;
  }
  try {
    const ir = parseElsevier(res.xml, { url, pii });
    if (!hasBody(ir)) { notices.push({ code: NOTICE.ELSEVIER_FALLBACK, reason: 'not_entitled' }); return null; }
    if (dom.meta.doi && ir.meta.doi && !same(ir.meta.doi, dom.meta.doi)) { notices.push({ code: NOTICE.ELSEVIER_FALLBACK, reason: 'mismatch' }); return null; }
    ir.meta.url = url;
    if (!ir.meta.title) ir.meta.title = dom.meta.title;
    if (!ir.meta.authors.length) ir.meta.authors = dom.meta.authors;
    if (!ir.meta.journal) ir.meta.journal = dom.meta.journal;
    if (!ir.meta.year) ir.meta.year = dom.meta.year;
    if (!ir.meta.pmid) ir.meta.pmid = dom.meta.pmid;
    ir.meta.mesh = dom.meta.mesh || [];
    notices.push({ code: NOTICE.ELSEVIER_FULLTEXT });
    return ir;
  } catch (_) {
    notices.push({ code: NOTICE.ELSEVIER_FALLBACK, reason: 'parse' });
    return null;
  }
}

/**
 * 本页只有摘要：找别处的免费全文。拿到 JATS 就返回 IR（题录用本页的，全文版本记在 meta.fullTextSource），
 * 否则返回链接。PMC 版本的 JATS 必须是同一篇（DOI 一致）；预印本的对应关系来自 bioRxiv 自己，DOI 本来就不同。
 */
async function openVersion(dom, url, services, notices) {
  if (!dom.meta.doi || !services.findOpenVersion) return { ir: null, links: [], looked: 'no_doi' };
  const res = await callService(services.findOpenVersion, dom.meta.doi);
  const links = Array.isArray(res.links) ? res.links : [];
  const looked = !res.ok && ['network', 'timeout'].includes(res.reason) ? 'network' : 'yes';
  if (!res.ok || !res.xml) return { ir: null, links, looked };
  try {
    const ir = parseJats(res.xml, { url, sourceRoute: res.route, assetUrl: res.route === SOURCE_ROUTES.JATS_PREPRINT ? () => '' : undefined });
    if (!hasBody(ir)) return { ir: null, links, looked };
    if (res.route !== SOURCE_ROUTES.JATS_PREPRINT && !(ir.meta.doi && same(ir.meta.doi, dom.meta.doi))) return { ir: null, links, looked };
    const page = dom.meta;
    // 题录以本页（正式发表版本）为准，正文来自免费版本
    ir.meta = { ...ir.meta, title: page.title || ir.meta.title, authors: page.authors.length ? page.authors : ir.meta.authors, journal: page.journal || ir.meta.journal, year: page.year || ir.meta.year, doi: page.doi, pmid: page.pmid || ir.meta.pmid, license: res.route === SOURCE_ROUTES.JATS_PREPRINT ? '' : ir.meta.license, url, keywords: ir.meta.keywords.length ? ir.meta.keywords : page.keywords, mesh: page.mesh || [], abstractOnly: false, fullTextSource: res.source };
    if (res.route === SOURCE_ROUTES.JATS_PREPRINT) ir.meta.pmcid = page.pmcid || '';
    notices.push({ code: NOTICE.OPEN_VERSION, ...res.source });
    return { ir, links };
  } catch (_) {
    return { ir: null, links, looked };
  }
}

/**
 * @param {{ doc:Document, url:string, settings?:object, fetchJats:(pmcid:string)=>Promise<object>, now?:Date,
 *   services?:{ lookupDoi?:(doi:string)=>Promise<object>, fetchSiteXml?:(url:string)=>Promise<object>, fetchPageHtml?:(url:string)=>Promise<object>, fetchTablePage?:(url:string)=>Promise<object>,
 *     findOpenVersion?:(doi:string)=>Promise<object>, fetchElsevier?:(ids:{doi:string,pii:string})=>Promise<object> },
 *   format?:'md'|'zip', allowAbstract?:boolean|'last', budgetMs?:number }} args  allowAbstract：true 不找全文，直接要摘要；'last' 先找全文，找不到才要摘要
 */
export async function exportArticle({ doc, url, settings: rawSettings, fetchJats, services = {}, now, format = 'md', allowAbstract = false, budgetMs = STRUCTURED_BUDGET_MS }) {
  const settings = normalizeExportSettings(rawSettings);
  const det = detectSite(url);
  if (!det.site) return fail(ERR.UNSUPPORTED_PAGE);
  if (!det.supported) return fail(ERR.SITE_PLANNED, { siteName: det.site.name });
  if (settings.sites[det.site.id] === false) return fail(ERR.SITE_DISABLED, { siteName: det.site.name });
  if (!det.isArticle) return fail(ERR.NOT_ARTICLE);

  const notices = [];
  const page = await extractPage(det, doc, url, services);
  const dom = page.ir;
  /** 全文可能来自别处：本页说已撤稿的，写出来的笔记也要说 */
  const written = (ir, ...rest) => {
    const retracted = mergeRetraction(dom.meta.retracted, ir.meta.retracted);
    if (retracted) ir.meta.retracted = retracted;
    return finish(ir, ...rest);
  };
  doc = page.doc;
  // 单页应用换了文章、DOM 还没更新时，URL 里的 ID 和页面上的对不上：不导出旧文章（审查 N-D）
  if (!hasContent(dom) && isVerificationPage(doc)) return fail(ERR.VERIFICATION);
  if (!hasContent(dom) && isMissingPage(doc)) return fail(ERR.PAGE_MISSING);
  if (staleDom(det.ids, dom.meta)) return fail(ERR.PAGE_CHANGED);
  const pmcid = dom.meta.pmcid || det.ids.pmcid || '';
  /** 本页没有全文：找别处的免费版本；都取不到时，说好了可以只带摘要的就带摘要 */
  const elsewhere = async () => {
    // 同一篇开在别的标签页里、那边有全文：那是用户自己打开的正式版本，最先用
    const near = dom.meta.doi && services.readOpenTab ? await callService(services.readOpenTab, dom.meta.doi) : null;
    if (near?.ok) return { ...near.result, notices: [...(near.result.notices || []), { code: NOTICE.OPEN_TAB, where: near.where }] };
    const locked = signInWall(doc, url);
    const open = settings.findOpenVersions ? await openVersion(dom, url, services, notices) : { ir: null, links: [], looked: 'off' };
    if (open.ir) return written(open.ir, settings, notices, now, format);
    // 本页写着 PMC 编号、接口却不给全文：PMC 的网页免费能看
    if (pmcid && det.site.id !== 'pmc' && !open.links.some((l) => l.kind === 'pmc')) open.links = [{ kind: 'pmc', url: `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`, pdfUrl: '', version: '', repository: 'PubMed Central', license: '' }, ...open.links];
    open.links = open.links.map((l) => ({ ...l, textUrl: readablePdf(l) }));
    if (allowAbstract === 'last' && (dom.abstract || []).length) return written(dom, settings, notices, now, format, { looked: open.looked, openVersions: open.links, locked });
    return noFullText(dom, notices, open.links, open.looked, locked);
  };
  const verify = (jatsMeta) => jatsMatchesPage(jatsMeta, dom.meta, det.ids);

  if (det.site.id === 'pubmed') {
    if (pmcid) {
      const ir = await tryJats(pmcid, url, fetchJats, notices, verify);
      if (ir) {
        // 页面上的 MeSH、PMID 等补进全文版本；url 保持当前页
        ir.meta.url = url;
        ir.meta.mesh = dom.meta.mesh;
        if (!ir.meta.pmid) ir.meta.pmid = dom.meta.pmid;
        if (!ir.meta.keywords.length) ir.meta.keywords = dom.meta.keywords;
        notices.push({ code: NOTICE.PUBMED_FULLTEXT });
        return written(ir, settings, notices, now, format);
      }
    }
    if (!dom.meta.title) return fail(ERR.NO_CONTENT);
    if (allowAbstract === true && dom.abstract.length) return written(dom, settings, notices, now, format);
    const els = await elsevierFullText(dom, url, det.ids, services, notices);
    if (els) return written(els, settings, notices, now, format);
    return elsewhere();
  }

  if (det.site.publisher && settings.preferJats) {
    const ir = await withinBudget((own) => publisherJats({ det, dom, doc, url, fetchJats, services, notices: own }), dom, budgetMs, notices);
    if (ir) {
      ir.meta.url = url;
      preferPageImages(ir, dom);
      if (!ir.meta.license) ir.meta.license = dom.meta.license;
      if (!ir.meta.keywords.length) ir.meta.keywords = dom.meta.keywords;
      return written(ir, settings, notices, now, format);
    }
  } else if (pmcid && settings.preferJats) {
    const ir = await withinBudget((own) => tryJats(pmcid, url, fetchJats, own, verify), dom, budgetMs, notices);
    if (ir) {
      ir.meta.url = url;
      if (!ir.meta.pmid) ir.meta.pmid = dom.meta.pmid;
      return written(ir, settings, notices, now, format);
    }
  }
  if (!dom.meta.title) return fail(ERR.NO_CONTENT);
  if (!hasBody(dom)) {
    dom.meta.abstractOnly = true;
    dom.meta.fullTextUrl = dom.meta.doi ? `https://doi.org/${dom.meta.doi}` : '';
    if (allowAbstract !== true || !(dom.abstract || []).length) {
      const els = await elsevierFullText(dom, url, det.ids, services, notices);
      if (els) return written(els, settings, notices, now, format);
      return elsewhere();
    }
  }
  await fillTables(dom, url, det.site.id, services);
  return written(dom, settings, notices, now, format);
}
