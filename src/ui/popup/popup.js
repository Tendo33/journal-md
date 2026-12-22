import { mcpStatusText } from '../../utils/mcp-panel';
import { unlockFolder } from '../../utils/folder-store';
import { watchJob } from '../../utils/export-jobs';
import { buildObsidianNewUri } from '../../utils/obsidian-uri';
import { needsSettings, saveButtonText, saveTarget, saveText, wantsImages } from '../../utils/save-panel';
import { jobResult } from '../../utils/job-result';
import { loadSettings, normalizeSettings, saveSettings, applyThemePreference } from '../../config/settings';
import { applyI18n, resolveLanguage, t } from '../../config/i18n';
import { MSG, ACTIONS } from '../../utils/messages';
import { describeResult, errorText } from '../../utils/result-text';
import { quickCheck, emptyText, routeItems, shortcutText, exportShortcut, paywallSteps, paywallReason } from './popup-view';
import { loadPdfSettings, pdfReady, PDF_TASK_KEY } from '../../pdf/settings';
import { pdfStatusText, providerLabel } from '../shared/pdf-text';
import { renderBibtex } from '../../core/render/bibtex';
import { estimateMarkdownStats, formatTokenCount } from '../../core/export-options';
import { createRecentList } from '../../utils/recent-exports';
import { bindDiagnostics } from '../../utils/diagnostics';

const $ = (id) => document.getElementById(id);
let lang = 'en';
let tab = null;
let busy = false;
let pageInfo = null;
let pdfSettings = null;
/** 保存按钮的去处：folder 笔记文件夹 / mcp 本地服务 / obsidian 链接；kind 为空时不显示 */
let target = { kind: '', name: '' };
let settings = null;
/** 失败后主按钮变成「重试」，点它就重跑这个动作；开始新动作时清掉 */
let retryAction = null;
let ownRequest = false; // 正在等本弹窗发起的导出：结果由它自己显示，不看后台登记的
const JOB_SHOWN_MS = 10 * 60 * 1000;
/** 正在显示的失败，供「复制诊断信息」用；startedAt 是最近一次动作的开始时间 */
let failure = null;
let startedAt = 0;
const recentList = createRecentList({ root: $('recent'), lang: () => lang, rows: () => (failure ? (/^(folder|obsidian)/.test(failure.code) ? 0 : 1) : 3) }); // 弹窗最高 600px
const shared = (key, vars) => saveText(lang)(key, vars);

/** 失败时露出「复制诊断信息」；传 null 收起 */
function setFailure(code, { route = '', ms = Date.now() - startedAt } = {}) {
  failure = code ? { code, route, ms } : null;
  $('diag').hidden = !failure;
  recentList.render().catch(() => {});
}

function show(id, visible) {
  $(id).hidden = !visible;
}

/** 空状态和另外两款插件同一写法：图标 + 标题 + 去哪里 / 为什么 */
function setEmpty(text, titleKey = 'popupReadFailTitle') {
  show('ctx', false);
  show('quick-bar', false);
  // 同另外两款：按钮留在原位置灰，让人知道到了文章页能做什么
  show('actions', true);
  $('actions').querySelectorAll('button').forEach((b) => { b.disabled = true; });
  $('empty-title').textContent = t(lang, titleKey);
  $('empty-desc').textContent = text;
  show('empty', true);
}

function syncQuickBar(next) {
  settings = next;
  $('quick-images').setAttribute('aria-pressed', String(wantsImages(settings.saveImages, target)));
  $('quick-obsidian').setAttribute('aria-pressed', String(settings.frontMatterStyle === 'obsidian'));
}

/**
 * 状态区：先清空、下一帧再写，同一句话也会被读屏重新播报（R15）。
 * 每次调用取消上一次还没执行的写入，并在回调里先清空，避免「正在转换…」残留（设计 MF3）。
 */
let statusSeq = 0;
let statusFrame = 0;
function setStatus(lines) {
  const el = $('status');
  const seq = ++statusSeq;
  cancelAnimationFrame(statusFrame);
  el.textContent = '';
  statusFrame = requestAnimationFrame(() => {
    if (seq !== statusSeq) return;
    el.textContent = '';
    for (const { text, cls, href, linkText, button } of lines) {
      if (!text && !button) continue;
      const p = document.createElement('p');
      p.className = cls;
      p.textContent = text || '';
      if (href) {
        p.append(' ');
        const a = document.createElement('a');
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = linkText || t(lang, 'noticeFullTextLink');
        p.append(a);
      }
      if (button) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-secondary';
        b.textContent = button.label;
        b.addEventListener('click', button.onClick);
        if (text) p.append(document.createElement('br'));
        p.append(b);
      }
      el.append(p);
    }
  });
}

function renderRoutes(routes, jatsState) {
  const dd = $('routes');
  dd.textContent = '';
  for (const item of routeItems(lang, routes, jatsState)) {
    const span = document.createElement('span');
    span.className = 'route';
    span.dataset.state = item.state;
    span.textContent = item.text;
    span.title = item.desc;
    span.setAttribute('aria-label', item.desc);
    dd.append(span);
  }
}

function setRow(id, value) {
  $(id).textContent = value || '';
  show(`row-${id}`, !!value);
}

async function sendToTab(message) {
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch (_) {
    // 安装前已打开的标签页没有 content script：注入一次再试
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    return chrome.tabs.sendMessage(tab.id, message);
  }
}

async function inspect(settings) {
  const quick = quickCheck(tab && tab.url, settings);
  if (!quick.ok) return setEmpty(emptyText(lang, quick), 'popupUnsupportedTitle');
  let info;
  startedAt = Date.now();
  try {
    info = await sendToTab({ type: MSG.INSPECT });
  } catch (_) {
    setFailure('content_unreachable', { route: 'inspect' });
    return setEmpty(errorText(lang, 'content_unreachable'));
  }
  if (!info || !info.ok) {
    setFailure((info && info.error) || 'no_content', { route: 'inspect' });
    return setEmpty(errorText(lang, (info && info.error) || 'no_content', info || {}));
  }
  show('loading', false);
  show('info', true);
  show('quick-bar', true);
  show('actions', true);
  $('ctx-title').textContent = info.title;
  $('ctx-title').title = info.title;
  $('platform').textContent = info.siteName;
  setRow('doi', info.ids.doi);
  setRow('pmcid', info.ids.pmcid);
  setRow('pmid', info.ids.pmid);
  // 打开弹窗不联网（审查 M-1）：JATS 是否可用只在用户点导出 / 复制时才向 Europe PMC 请求
  renderRoutes(info.routes);
  pageInfo = info;
  await setupPdf();
}

// ---- L3 PDF 解析：设置里给所选后端填了 Token 才显示按钮；点了直接发送，不弹确认（Simon 2026-10-30 18:06）----
function setPdfStatus(task) {
  const el = $('pdf-status');
  el.dataset.state = (task && task.state) || '';
  el.textContent = '';
  const text = task && pdfStatusText(lang, task);
  const failed = task && (task.state === 'failed' || task.state === 'fast_failed');
  setFailure(failed ? task.errorCode || task.error : null, { route: task && task.state === 'fast_failed' ? 'pdf-fast' : 'pdf' });
  if (text) requestAnimationFrame(() => { el.textContent = text; });
}

/** 快速解析保存后：和导出一样给「在文件夹中显示」（downloadId 由 pdf-fast.js 带回） */
function setPdfOpen(downloadId) {
  const b = $('pdf-open');
  const can = downloadId != null && !!chrome.downloads && !!chrome.downloads.show;
  b.onclick = can ? () => chrome.downloads.show(downloadId) : null;
  b.hidden = !can;
}

async function setupPdf() {
  pdfSettings = await loadPdfSettings();
  const pdf = pageInfo && pageInfo.pdf;
  // 快速解析（文字层）不需要 Key：本页有 PDF 就显示
  if (pdf && pdf.url) {
    $('pdf-fast').hidden = false;
    show('pdf-row', true);
  }
  if (!pdfReady(pdfSettings)) { $('pdf').hidden = true; return; }
  const name = providerLabel(pdfSettings.provider);
  $('pdf').textContent = t(lang, 'pdfButton', { provider: name });
  $('pdf').title = t(lang, 'pdfButtonTitle', { provider: name });
  // 本页没有 PDF 时不显示按钮；解析别处免费版本的 PDF 时只显示状态行
  $('pdf').hidden = !(pdf && pdf.url);
  // 弹窗重新打开时显示这一页上次任务的状态
  const got = await chrome.storage.local.get(PDF_TASK_KEY);
  const task = got && got[PDF_TASK_KEY];
  show('pdf-row', !$('pdf').hidden || !$('pdf-fast').hidden || !!(task && task.pageUrl === tab.url));
  if (task && task.pageUrl === tab.url) setPdfStatus(task);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[PDF_TASK_KEY] && changes[PDF_TASK_KEY].newValue && changes[PDF_TASK_KEY].newValue.pageUrl === tab.url) setPdfStatus(changes[PDF_TASK_KEY].newValue);
  });
}

/** 快速解析：把 pdf-fast.js 注入文章页，在页面里下载 PDF、读文字层、保存 Markdown（不经过第三方） */
async function startFastPdf() {
  if ($('pdf-fast').getAttribute('aria-disabled') === 'true') return;
  $('pdf-fast').setAttribute('aria-disabled', 'true');
  setPdfOpen(null);
  startedAt = Date.now();
  setPdfStatus({ state: 'fast' });
  let r;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['pdf-fast.js'] });
    r = await chrome.tabs.sendMessage(tab.id, { type: MSG.PDF_FAST, pdfUrl: pageInfo.pdf.url, meta: pageInfo.meta });
  } catch (_) {
    r = { ok: false, error: 'content_unreachable' };
  }
  $('pdf-fast').removeAttribute('aria-disabled');
  setPdfStatus(r && r.ok ? { state: 'fast_done', ...r } : { state: 'fast_failed', error: (r && r.error) || 'pdf_parse', folder: r && r.folder });
  setPdfOpen(r && r.ok ? r.downloadId : null);
}

/** pdfUrl：别处免费版本的 PDF（默认解析本页的 PDF） */
async function startPdf(pdfUrl) {
  const pdf = typeof pdfUrl === 'string' ? { url: pdfUrl, license: '' } : pageInfo.pdf;
  show('pdf-row', true);
  $('pdf').setAttribute('aria-disabled', 'true');
  setPdfOpen(null);
  startedAt = Date.now();
  setPdfStatus({ state: 'checking', provider: pdfSettings.provider });
  let r;
  try {
    r = await chrome.runtime.sendMessage({
      type: MSG.PDF_START,
      request: { pdfUrl: pdf.url, pageUrl: tab.url, license: pdf.license, meta: pageInfo.meta },
    });
  } catch (_) {
    r = { ok: false, code: 'NETWORK' };
  }
  $('pdf').removeAttribute('aria-disabled');
  if (r && r.ok) return;
  // 任务过程中的状态由 storage 变化推送；最后再读一次，没开始就失败（另一个任务在跑、地址不对……）时用返回的错误码
  const got = await chrome.storage.local.get(PDF_TASK_KEY);
  const task = got && got[PDF_TASK_KEY];
  if (task && task.pageUrl === tab.url && task.state === 'failed') setPdfStatus(task);
  else setPdfStatus({ state: 'failed', errorCode: (r && r.code) || 'PROVIDER_FAILED', provider: pdfSettings.provider });
}

function onPdfClick() {
  if ($('pdf').getAttribute('aria-disabled') === 'true') return;
  startPdf();
}

/** 只有摘要：下一步按钮替换掉元数据和导出按钮，不用滚动就能看到（popup.css 的 .is-paywall） */
function setPaywall(on) {
  document.querySelector('.body').classList.toggle('is-paywall', on);
  $('paywall').hidden = !on;
}

/** @param {(allowAbstract:boolean)=>void} exportAgain 点「只导出摘要」时重跑原来那个动作 */
function showPaywall(result, exportAgain) {
  const steps = paywallSteps(lang, result, {
    pdfUrl: pageInfo && pageInfo.pdf && pageInfo.pdf.url,
    provider: pdfSettings && pdfReady(pdfSettings) ? pdfSettings.provider : '',
  });
  const run1 = {
    parse: (step) => startPdf(step.pdfUrl),
    key: () => openOptions('elsevierKey'),
    'pdf-fast': startFastPdf,
    abstract: () => exportAgain(true),
  };
  $('paywall-paper').textContent = pageInfo ? pageInfo.title : '';
  $('paywall-desc').textContent = paywallReason(lang, result);
  const box = $('paywall-steps');
  box.textContent = '';
  steps.forEach((step, i) => {
    const li = document.createElement('li');
    const isLink = step.kind === 'open';
    const btn = document.createElement(isLink ? 'a' : 'button');
    btn.className = `btn ${i === 0 ? 'btn-primary' : 'btn-secondary'}`;
    btn.textContent = step.label;
    if (isLink) Object.assign(btn, { href: step.href, target: '_blank', rel: 'noopener noreferrer' });
    else {
      btn.type = 'button';
      btn.addEventListener('click', () => run1[step.kind](step));
    }
    li.append(btn);
    if (step.desc) {
      const p = document.createElement('p');
      p.id = `paywall-step-${i}`;
      p.textContent = step.desc;
      btn.setAttribute('aria-describedby', p.id);
      if (!isLink && step.href) {
        const a = document.createElement('a');
        Object.assign(a, { href: step.href, target: '_blank', rel: 'noopener noreferrer', textContent: t(lang, 'openLinkOpen') });
        p.append(' ', a);
      }
      li.append(p);
    }
    box.append(li);
  });
  setStatus([]);
  setPaywall(true);
  $('paywall-title').focus();
}

const ACTION_BUTTONS = ['vault', 'export', 'copy'];
const primaryButton = () => $(target.kind ? 'vault' : 'export');

function setBusy(on) {
  busy = on;
  for (const id of ACTION_BUTTONS) {
    if (on) $(id).setAttribute('aria-disabled', 'true');
    else $(id).removeAttribute('aria-disabled');
  }
  if (on) $('actions').setAttribute('aria-busy', 'true');
  else $('actions').removeAttribute('aria-busy');
}

function setRetry(action) {
  retryAction = action || null;
  $('export-label').textContent = t(lang, 'btnExport');
  $('vault-label').textContent = saveButtonText(lang, target).label;
  if (retryAction) $(`${primaryButton().id}-label`).textContent = shared('retry');
}

function startWork() {
  startedAt = Date.now();
  setFailure(null);
  setPaywall(false);
  setRetry(null);
  setBusy(true);
  setStatus([{ text: t(lang, 'statusWorking'), cls: 'alert info run' }]);
}

/** 图片有总数就写「正在下载图片 3/9」；只改文字，不重建那一行，读屏不会每张都从头念 */
function showProgress(progress) {
  const line = $('status').querySelector('.run');
  if (line) line.textContent = progress && progress.stage === 'images' ? shared('images_progress', progress) : t(lang, 'statusWorking');
}

const settingsButton = () => ({ cls: 'note', button: { label: shared('openSettings'), onClick: () => openOptions('save') } });

function showResult(result, action, retry, facts) {
  if (!result.ok && result.error === 'abstract_only') {
    showPaywall(result, retry);
    return;
  }
  const text = describeResult(result, lang, action);
  setFailure(result.ok ? null : result.error || 'unknown', { route: action === ACTIONS.COPY ? 'copy' : 'export', ...facts });
  if (!result.ok) {
    setRetry(needsSettings(result.error) ? null : retry);
    const lines = [{ text: text.status, cls: 'alert err' }];
    // 权限要在能弹询问框的页面里恢复；弹窗弹不出来时，设置页是退路
    if (needsSettings(result.error) || result.error === 'folder_locked') lines.push(settingsButton());
    setStatus(lines);
    return;
  }
  const tokens = result.tokens ? ` · ${formatTokenCount(result.tokens)}` : '';
  const lines = [{ text: `${text.status}${tokens}`, cls: 'alert ok' }, { text: text.route, cls: 'note' }];
  for (const note of text.notes) lines.push({ text: note, cls: 'note' });
  const abs = (result.notices || []).find((n) => n.code === 'abstract_only');
  if (abs && abs.fullTextUrl) lines[lines.length - 1].href = abs.fullTextUrl;
  // 与 arxiv-md / zhihu-md 一致：保存后给出「打开文件」，不用自己去下载目录里翻
  if (result.downloadId != null && chrome.downloads && chrome.downloads.show) {
    lines.push({ cls: 'note', button: { label: t(lang, 'btnOpenFile'), onClick: () => chrome.downloads.show(result.downloadId) } });
  }
  setStatus(lines);
}

/** 让后台导出并保存；弹窗中途关掉不影响，结果由 renderJob 补上 */
async function requestExport(to, allowAbstract = false) {
  if (busy) return;
  startWork();
  ownRequest = true;
  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: MSG.EXPORT_PAGE, tabId: tab.id, url: tab.url, title: pageInfo.title, target: to, allowAbstract });
  } catch (_) { /* 后台被停掉 */ }
  ownRequest = false;
  setBusy(false);
  showResult(result || { ok: false, error: 'interrupted' }, ACTIONS.DOWNLOAD, (abstract) => requestExport(to, abstract || allowAbstract));
}

async function save(allowAbstract = false) {
  if (busy) return;
  if (target.kind === 'obsidian') { await copyTo('obsidian', allowAbstract); return; }
  // 恢复文件夹权限必须在点击里直接发起
  if (target.locked && !(await unlockFolder().catch(() => false))) {
    showResult({ ok: false, error: 'folder_locked', folder: target.name }, ACTIONS.DOWNLOAD, () => save(allowAbstract));
    return;
  }
  target.locked = false;
  await requestExport(target.kind, allowAbstract);
}

/** 复制，或者复制后让 Obsidian 新建笔记；popup 有焦点和用户手势，在这里写剪贴板最稳 */
async function copyTo(where, allowAbstract = false) {
  if (busy) return;
  startWork();
  const retry = (abstract) => copyTo(where, abstract || allowAbstract);
  let result;
  try {
    result = await sendToTab({ type: MSG.EXPORT, action: ACTIONS.NONE, allowAbstract });
  } catch (_) {
    result = { ok: false, error: 'content_unreachable' };
  }
  let sent = null;
  if (result && result.ok) {
    try {
      await navigator.clipboard.writeText(result.markdown);
      result = { ...result, copied: true, tokens: estimateMarkdownStats(result.markdown).estimatedTokens };
      if (where === 'obsidian') {
        sent = buildObsidianNewUri({ vault: settings.obsidianVault, folder: settings.obsidianFolder, filename: result.filename });
        // 外部协议在当前标签页打开：浏览器只弹「打开 Obsidian？」，不会离开文章页
        await chrome.tabs.update(tab.id, { url: sent.uri });
      }
    } catch (_) {
      result = { ok: false, error: where === 'obsidian' ? 'obsidian' : 'clipboard_failed' };
    }
  }
  setBusy(false);
  if (result && result.ok && sent) {
    // 浏览器不告诉扩展 Obsidian 有没有接住链接，所以给出手动粘贴的退路
    setStatus([
      { text: `${shared('obsidianSent')} · ${settings.obsidianVault}/${sent.path}.md`, cls: 'alert ok' },
      { text: shared('obsidianSentHint'), cls: 'note' },
    ]);
  } else showResult(result || { ok: false, error: 'unknown' }, ACTIONS.COPY, retry);
}

/** 后台登记的导出：本弹窗打开之前发起的，也能看到进度和结果 */
function renderJob(job) {
  if (job.state === 'running') {
    if (!busy) startWork();
    // startWork 的那一行下一帧才写进去，进度排在它后面
    requestAnimationFrame(() => showProgress(job.progress));
    return;
  }
  if (ownRequest) return;
  if (busy) setBusy(false);
  if (Date.now() - job.finishedAt > JOB_SHOWN_MS) return;
  showResult(jobResult(job), ACTIONS.DOWNLOAD, runPrimary, { ms: job.finishedAt - job.startedAt });
}

const runPrimary = (allowAbstract) => (target.kind ? save(allowAbstract) : requestExport('download', allowAbstract));

/** 设了保存去处，它就是主操作，「导出 Markdown」退到第二 */
function renderTarget() {
  const exportBtn = $('export');
  const saveBtn = $('vault');
  const on = Boolean(target.kind);
  const acts = $('actions');
  saveBtn.hidden = !on;
  saveBtn.title = saveButtonText(lang, target).title;
  acts.classList.toggle('vault-first', on);
  // 真移动 DOM 而不是 CSS order，让 Tab 与读屏顺序跟视觉一致；位置已对就不动
  if (on && acts.firstElementChild !== saveBtn) acts.prepend(saveBtn);
  else if (!on && acts.lastElementChild !== saveBtn) acts.append(saveBtn);
  exportBtn.classList.toggle('btn-primary', !on);
  exportBtn.classList.toggle('btn-secondary', on);
  saveBtn.classList.toggle('btn-primary', on);
  saveBtn.classList.toggle('btn-secondary', !on);
  setRetry(retryAction);
}

/** 查清楚保存到哪里：笔记文件夹 → 本地服务 → Obsidian；都没有就只有「导出」 */
async function loadTarget() {
  let mcpStatus = null;
  try {
    mcpStatus = (await chrome.runtime.sendMessage({ action: 'mcpGetStatus' })).status;
  } catch (_) { /* 后台还没起来 */ }
  const pill = $('mcp-pill');
  pill.dataset.state = (mcpStatus && mcpStatus.state) || 'disabled';
  pill.hidden = pill.dataset.state === 'disabled'; // 没开 MCP 的人不需要看到它
  const title = `MCP · ${mcpStatusText(mcpStatus, lang).title}`;
  pill.title = title;
  pill.setAttribute('aria-label', title);
  target = await saveTarget({ mcpStatus, obsidianVault: settings.obsidianVault });
  renderTarget();
  syncQuickBar(settings);
}

/** 打开设置页并定位到某个分组或输入框 */
function openOptions(hash) {
  try {
    const url = chrome.runtime.getURL(`options.html#${hash}`);
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url });
      return;
    }
  } catch (_) { /* fallback below */ }
  if (chrome.runtime && chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
}

async function main() {
  settings = await loadSettings();
  applyThemePreference(settings.themePreference);
  lang = resolveLanguage(settings.language);
  applyI18n(document, lang);
  syncQuickBar(settings);
  $('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
  const mcpPill = $('mcp-pill');
  if (mcpPill) mcpPill.addEventListener('click', () => openOptions('advanced'));
  $('quick-images-label').textContent = shared('withImages');
  $('quick-images').title = shared('withImagesTitle');
  $('quick-images').addEventListener('click', async () => {
    syncQuickBar(await saveSettings({ saveImages: !wantsImages(settings.saveImages, target) }));
  });
  $('quick-obsidian-label').textContent = shared('properties');
  $('quick-obsidian').title = shared('propertiesTitle');
  $('quick-obsidian').addEventListener('click', async () => {
    syncQuickBar(await saveSettings({ frontMatterStyle: settings.frontMatterStyle === 'obsidian' ? 'standard' : 'obsidian' }));
  });
  const quickBibtex = $('quick-bibtex');
  if (quickBibtex) {
    quickBibtex.addEventListener('click', async () => {
      if (!pageInfo || !pageInfo.meta) return;
      try {
        await navigator.clipboard.writeText(renderBibtex(pageInfo.meta));
        const label = $('quick-bibtex-label');
        const prev = label ? label.textContent : '';
        quickBibtex.classList.add('is-done');
        if (label) label.textContent = t(lang, 'popupQuickBibtexCopied');
        setTimeout(() => {
          quickBibtex.classList.remove('is-done');
          if (label) label.textContent = prev || t(lang, 'popupQuickBibtex');
        }, 1600);
      } catch (_) { /* clipboard denied */ }
    });
  }
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.settings && changes.settings.newValue) {
        applyThemePreference(changes.settings.newValue.themePreference);
        syncQuickBar(normalizeSettings(changes.settings.newValue));
      }
    });
  }
  // 主按钮写着「重试」时，点它重跑失败的那个动作
  const onClick = (id, action) => $(id).addEventListener('click', () => (retryAction && primaryButton().id === id ? retryAction() : action()));
  onClick('export', () => requestExport('download'));
  onClick('vault', () => save());
  onClick('copy', () => copyTo('clipboard'));
  $('paywall-back').addEventListener('click', () => { setPaywall(false); primaryButton().focus(); });
  $('pdf').addEventListener('click', onPdfClick);
  $('pdf-fast').addEventListener('click', startFastPdf);
  $('footer-version').textContent = `v${chrome.runtime.getManifest().version}`;
  const targetReady = loadTarget();
  recentList.render().catch(() => {});
  bindDiagnostics($('diag'), () => lang, () => ({ app: 'journal-md', page: pageInfo && pageInfo.siteId, ...failure }));
  chrome.commands.getAll().then((cmds) => {
    $('shortcut-kbd').textContent = exportShortcut(lang, cmds);
    $('shortcuts').title = shortcutText(lang, cmds);
  }, () => {});
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await Promise.all([inspect(settings), targetReady]);
  if (pageInfo) watchJob(tab.url, renderJob); // 先知道主按钮是哪个，再显示正在跑的导出
}

main();
