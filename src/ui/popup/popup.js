import { loadSettings, saveSettings, applyThemePreference } from '../../config/settings';
import { applyI18n, resolveLanguage, t } from '../../config/i18n';
import { MSG, ACTIONS } from '../../utils/messages';
import { describeResult, errorText, openLinkText } from '../shared/result-text';
import { quickCheck, emptyText, routeItems, shortcutText, exportShortcut } from './popup-view';
import { loadPdfSettings, pdfReady, PDF_TASK_KEY } from '../../pdf/settings';
import { pdfStatusText, providerLabel } from '../shared/pdf-text';
import { renderBibtex } from '../../core/render/bibtex';
import { estimateMarkdownStats, formatTokenCount } from '../../core/export-options';
import { loadRecentExports, recordRecentExport, clearRecentExports } from '../shared/recent-exports';

const $ = (id) => document.getElementById(id);
let lang = 'en';
let tab = null;
let busy = false;
let pageInfo = null;
let pdfSettings = null;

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

function syncQuickBar(settings) {
  const imgBtn = $('quick-images');
  const obsBtn = $('quick-obsidian');
  if (imgBtn) imgBtn.setAttribute('aria-pressed', settings.includeImages ? 'true' : 'false');
  if (obsBtn) obsBtn.setAttribute('aria-pressed', settings.frontMatterStyle === 'obsidian' ? 'true' : 'false');
}

async function renderRecent() {
  const list = await loadRecentExports();
  const box = $('recent');
  const container = $('recent-list');
  if (!box || !container) return;
  container.textContent = '';
  if (!list.length) {
    box.hidden = true;
    return;
  }
  const canShow = !!(chrome.downloads && chrome.downloads.show);
  for (const item of list) {
    const row = document.createElement('div');
    row.className = 'recent-row';
    const name = document.createElement('span');
    name.className = 'recent-name';
    name.textContent = item.filename || item.title;
    name.title = item.title || item.filename;
    row.append(name);
    if (canShow && item.downloadId != null) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-xs';
      btn.textContent = t(lang, 'btnOpenFile');
      btn.addEventListener('click', () => chrome.downloads.show(item.downloadId));
      row.append(btn);
    }
    container.append(row);
  }
  box.hidden = false;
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
      // 带 grouped 的行（只有摘要时获取全文的途径）收进同一个 .note-group
      if (/\bgrouped\b/.test(cls || '')) {
        let box = el.lastElementChild;
        if (!box || !box.classList.contains('note-group')) {
          box = document.createElement('div');
          box.className = 'note-group';
          el.append(box);
        }
        box.append(p);
      } else {
        el.append(p);
      }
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
  try {
    info = await sendToTab({ type: MSG.INSPECT });
  } catch (_) {
    return setEmpty(errorText(lang, 'content_unreachable'));
  }
  if (!info || !info.ok) return setEmpty(errorText(lang, (info && info.error) || 'no_content', info || {}));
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
  setPdfStatus({ state: 'fast' });
  let r;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['pdf-fast.js'] });
    r = await chrome.tabs.sendMessage(tab.id, { type: MSG.PDF_FAST, pdfUrl: pageInfo.pdf.url, meta: pageInfo.meta });
  } catch (_) {
    r = { ok: false, error: 'content_unreachable' };
  }
  $('pdf-fast').removeAttribute('aria-disabled');
  setPdfStatus(r && r.ok ? { state: 'fast_done', ...r } : { state: 'fast_failed', error: (r && r.error) || 'pdf_parse' });
  setPdfOpen(r && r.ok ? r.downloadId : null);
}

/** pdfUrl：别处免费版本的 PDF（默认解析本页的 PDF） */
async function startPdf(pdfUrl) {
  const pdf = typeof pdfUrl === 'string' ? { url: pdfUrl, license: '' } : pageInfo.pdf;
  show('pdf-row', true);
  $('pdf').setAttribute('aria-disabled', 'true');
  setPdfOpen(null);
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

/** 只有摘要：说明原因，给全文链接；有 PDF 时提示用 PDF 解析；最后是「仍导出摘要」按钮 */
function abstractOnlyLines(result, action) {
  const lines = [{ text: errorText(lang, 'abstract_only'), cls: 'alert err' }];
  if (result.fullTextUrl) lines.push({ text: t(lang, 'abstractOnlyPublisher'), cls: 'note', href: result.fullTextUrl });
  // 别处的免费版本（Unpaywall、bioRxiv / medRxiv）：链接；PDF 在填了 Key 时可以直接解析
  const open = (result.openVersions || []).slice(0, 4);
  if (open.length) lines.push({ text: t(lang, 'openVersionsTitle'), cls: 'note' });
  for (const l of open) {
    const canParse = l.pdfUrl && pdfSettings && pdfReady(pdfSettings);
    lines.push({ text: openLinkText(lang, l), cls: 'note', href: l.url, linkText: t(lang, 'openLinkOpen'), button: canParse ? { label: t(lang, 'btnParseThisPdf'), onClick: () => startPdf(l.pdfUrl) } : null });
  }
  if (pageInfo && pageInfo.pdf && pageInfo.pdf.url) {
    lines.push({ text: t(lang, 'abstractOnlyPdfReady'), cls: 'note' });
  }
  // Elsevier 的文章、还没填 Key（接口那一步什么也没说）：提示可以在设置里填 Elsevier API Key
  const notes = result.notices || [];
  if (/^10\.1016\//i.test((result.meta && result.meta.doi) || '') && !notes.some((n) => n.code === 'elsevier_fallback')) {
    lines.push({ text: t(lang, 'abstractOnlyElsevierKey'), cls: 'note' });
  }
  for (const n of notes.filter((x) => x.code === 'elsevier_fallback')) lines.push({ text: describeResult({ ok: true, notices: [n] }, lang, action).notes[0], cls: 'note' });
  // 开头的错误条和最后的「仍导出摘要」按钮之外，获取全文的几条途径收进同一个 .note-group（setStatus 按 grouped 归组）
  for (const l of lines.slice(1)) l.cls = `${l.cls} grouped`;
  const titleLine = lines.find((l) => l.text === t(lang, 'openVersionsTitle'));
  if (titleLine) titleLine.cls += ' note-title';
  lines.push({ cls: 'note', button: { label: t(lang, 'btnExportAbstract'), onClick: () => (action === 'vault' ? runVaultSave(true) : run(action, true)) } });
  return lines;
}

async function runVaultSave(allowAbstract = false) {
  if (busy) return;
  busy = true;
  const buttons = [$('export'), $('copy'), $('zip'), $('vault')].filter(Boolean);
  buttons.forEach((b) => b.setAttribute('aria-disabled', 'true'));
  $('actions').setAttribute('aria-busy', 'true');
  setStatus([{ text: t(lang, 'statusVaultSaving'), cls: 'alert info run' }]);
  let result;
  try {
    const settings = await loadSettings();
    result = await sendToTab({
      type: MSG.EXPORT,
      action: ACTIONS.NONE,
      allowAbstract,
      downloadImages: Boolean(settings.includeImages),
    });
    if (result && result.ok) {
      const res = await chrome.runtime.sendMessage({
        action: 'mcpSaveToVault',
        payload: {
          filename: result.filename,
          content: result.markdown,
          images: Array.isArray(result.images) ? result.images : [],
          imageDir: 'images',
          overwrite: false,
        },
      });
      if (!res || !res.ok) {
        result = { ok: false, error: 'vault_save_failed', detail: res && res.error };
      } else {
        result = { ...result, vaultSaved: true, vaultResult: res.result };
      }
    }
  } catch (e) {
    result = { ok: false, error: 'vault_save_failed', detail: e && e.message };
  }
  let lines;
  if (result && !result.ok && result.error === 'abstract_only') {
    lines = abstractOnlyLines(result, 'vault');
  } else if (result && result.ok && result.vaultSaved) {
    const info = result.vaultResult || {};
    const target = info.vaultDirName && info.relativePath
      ? `${info.vaultDirName}/${info.relativePath}`
      : (info.relativePath || result.filename);
    const tokenHint = result.markdown ? ` · ${formatTokenCount(estimateMarkdownStats(result.markdown).estimatedTokens)}` : '';
    lines = [{ text: `${t(lang, 'statusVaultSaved', { path: target })}${tokenHint}`, cls: 'alert ok' }];
    if (info.savedImages > 0) {
      lines.push({ text: t(lang, 'statusVaultImages', { count: info.savedImages }), cls: 'note' });
    }
    recordRecentExport({
      title: (pageInfo && pageInfo.title) || result.filename,
      filename: target,
      downloadId: null,
    }).then(renderRecent).catch(() => {});
  } else if (result && result.error === 'vault_save_failed') {
    lines = [{ text: t(lang, 'statusVaultFailed', { error: result.detail || '' }), cls: 'alert err' }];
  } else {
    const text = describeResult(result, lang, ACTIONS.DOWNLOAD);
    lines = [{ text: text.status, cls: 'alert err' }];
  }
  setStatus(lines);
  buttons.forEach((b) => b.removeAttribute('aria-disabled'));
  $('actions').removeAttribute('aria-busy');
  busy = false;
}

async function run(action, allowAbstract = false) {
  if (busy) return;
  busy = true;
  const buttons = [$('export'), $('copy'), $('zip'), $('vault')].filter(Boolean);
  buttons.forEach((b) => b.setAttribute('aria-disabled', 'true'));
  $('actions').setAttribute('aria-busy', 'true');
  setStatus([{ text: t(lang, 'statusWorking'), cls: 'alert info run' }]);
  let result;
  try {
    result = await sendToTab({ type: MSG.EXPORT, action: action === ACTIONS.COPY ? ACTIONS.NONE : action, allowAbstract });
    if (result && result.ok && action === ACTIONS.COPY) {
      // popup 有焦点和用户手势，在这里写剪贴板最稳
      await navigator.clipboard.writeText(result.markdown);
      result = { ...result, copied: true };
    }
  } catch (e) {
    result = { ok: false, error: action === ACTIONS.COPY && result && result.ok ? 'clipboard_failed' : 'content_unreachable' };
  }
  const text = describeResult(result, lang, action);
  const tokenHint = result && result.ok && typeof result.markdown === 'string' && result.markdown
    ? ` · ${formatTokenCount(estimateMarkdownStats(result.markdown).estimatedTokens)}`
    : '';
  let lines = [{ text: `${text.status}${tokenHint}`, cls: result && result.ok ? 'alert ok' : 'alert err' }];
  if (result && !result.ok && result.error === 'abstract_only') lines = abstractOnlyLines(result, action);
  if (result && result.ok) {
    lines.push({ text: text.route, cls: 'note' });
    for (const n of text.notes) lines.push({ text: n, cls: 'note' });
    const abs = (result.notices || []).find((n) => n.code === 'abstract_only');
    if (abs && abs.fullTextUrl) lines[lines.length - 1].href = abs.fullTextUrl;
    // 与 arxiv-md / zhihu-md 一致：保存后给出「打开文件」，不用自己去下载目录里翻
    if (result.saved && result.downloadId != null && chrome.downloads && chrome.downloads.show) {
      const downloadId = result.downloadId;
      lines.push({ cls: 'note', button: { label: t(lang, 'btnOpenFile'), onClick: () => chrome.downloads.show(downloadId) } });
    }
  }
  setStatus(lines);
  if (result && result.ok && result.saved) {
    recordRecentExport({
      title: (pageInfo && pageInfo.title) || result.filename,
      filename: result.filename,
      downloadId: result.downloadId != null ? result.downloadId : null,
    }).then(renderRecent).catch(() => {});
  }
  buttons.forEach((b) => b.removeAttribute('aria-disabled'));
  $('actions').removeAttribute('aria-busy');
  busy = false;
}

/** Vault connected → the vault is where this user saves, so it becomes the primary action and Export steps down. */
function setVaultFirst(on) {
  const exportBtn = $('export');
  const vaultBtn = $('vault');
  if (!exportBtn || !vaultBtn) return;
  const acts = exportBtn.closest('.acts');
  if (acts) {
    acts.classList.toggle('vault-first', on);
    // 真移动 DOM 而不是 CSS order，让 Tab 与读屏顺序跟视觉一致；位置已对就不动
    if (on && acts.firstElementChild !== vaultBtn) acts.insertBefore(vaultBtn, acts.firstElementChild);
    else if (!on && acts.lastElementChild !== vaultBtn) acts.appendChild(vaultBtn);
  }
  exportBtn.classList.toggle('btn-primary', !on);
  exportBtn.classList.toggle('btn-secondary', on);
  vaultBtn.classList.toggle('btn-primary', on);
  vaultBtn.classList.toggle('btn-secondary', !on);
}

function renderMcpPill(status) {
  const pill = $('mcp-pill');
  if (!pill) return;
  const st = status && status.state ? status.state : 'disabled';
  pill.dataset.state = st;
  const port = (status && status.port) || 17391;
  let title;
  if (st === 'connected') title = t(lang, 'mcpStateConnected', { port });
  else if (st === 'connecting') title = t(lang, 'mcpStateConnecting', { port });
  else if (st === 'error') title = t(lang, 'mcpStateError');
  else title = t(lang, 'mcpStateDisabled');
  pill.title = title;
  pill.setAttribute('aria-label', title);
  const vaultBtn = $('vault');
  if (vaultBtn) {
    const vaultReady = st === 'connected' && Boolean(status && status.vaultEnabled);
    vaultBtn.hidden = !vaultReady;
    if (vaultReady && status.vaultDirName) {
      vaultBtn.title = t(lang, 'btnSaveVaultTitle', { dir: status.vaultDirName });
    }
    setVaultFirst(vaultReady);
  }
}

function pollMcpStatus() {
  if (!chrome.runtime || !chrome.runtime.sendMessage) return;
  try {
    Promise.resolve(chrome.runtime.sendMessage({ action: 'mcpGetStatus' }))
      .then((res) => { if (res && res.status) renderMcpPill(res.status); })
      .catch(() => {});
  } catch (_) { /* ignore */ }
}

function openMcpSettings() {
  try {
    const url = chrome.runtime.getURL('options.html#mcp');
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url });
      return;
    }
  } catch (_) { /* fallback below */ }
  if (chrome.runtime && chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
}

async function main() {
  const settings = await loadSettings();
  applyThemePreference(settings.themePreference);
  lang = resolveLanguage(settings.language);
  applyI18n(document, lang);
  syncQuickBar(settings);
  $('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
  const mcpPill = $('mcp-pill');
  if (mcpPill) mcpPill.addEventListener('click', openMcpSettings);
  const quickImages = $('quick-images');
  if (quickImages) {
    quickImages.addEventListener('click', async () => {
      const next = quickImages.getAttribute('aria-pressed') !== 'true';
      quickImages.setAttribute('aria-pressed', next ? 'true' : 'false');
      await saveSettings({ includeImages: next });
    });
  }
  const quickObsidian = $('quick-obsidian');
  if (quickObsidian) {
    quickObsidian.addEventListener('click', async () => {
      const next = quickObsidian.getAttribute('aria-pressed') !== 'true';
      quickObsidian.setAttribute('aria-pressed', next ? 'true' : 'false');
      await saveSettings({ frontMatterStyle: next ? 'obsidian' : 'standard' });
    });
  }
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
  const recentClear = $('recent-clear');
  if (recentClear) {
    recentClear.addEventListener('click', async () => {
      await clearRecentExports();
      renderRecent();
    });
  }
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.settings && changes.settings.newValue) {
        applyThemePreference(changes.settings.newValue.themePreference);
        syncQuickBar(changes.settings.newValue);
      }
    });
  }
  $('export').addEventListener('click', () => run(ACTIONS.DOWNLOAD));
  $('copy').addEventListener('click', () => run(ACTIONS.COPY));
  $('zip').addEventListener('click', () => run(ACTIONS.ZIP));
  if ($('vault')) $('vault').addEventListener('click', () => runVaultSave(false));
  $('pdf').addEventListener('click', onPdfClick);
  $('pdf-fast').addEventListener('click', startFastPdf);
  $('footer-version').textContent = `v${chrome.runtime.getManifest().version}`;
  pollMcpStatus();
  renderRecent();
  chrome.commands.getAll().then((cmds) => {
    $('shortcut-kbd').textContent = exportShortcut(lang, cmds);
    $('shortcuts').title = shortcutText(lang, cmds);
  }, () => {});
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await inspect(settings);
}

main();
