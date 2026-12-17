// 设置页：改动即时保存（无保存按钮），保存后播报「已保存」。
import { loadSettings, saveSettings, applyThemePreference } from '../../config/settings';
import { applyI18n, resolveLanguage, t } from '../../config/i18n';
import { SITES, SITE_STATUS } from '../../core/sites/registry';
import { loadPublisherKeys, savePublisherKeys } from '../../core/elsevier/client';
import {
  buildFrontMatter,
  normalizeFilenameTemplate,
  normalizeFrontMatterStyle,
  renderFilename,
} from '../../core/export-options';
import {
  DEFAULT_MCP_PORT,
  MCP_STORAGE_DEFAULTS,
  buildUnifiedMcpClientConfig,
  generateMcpToken,
  normalizeMcpPort,
  normalizeMcpToken,
  resolveMcpTokenInput,
  normalizeVaultSubdir,
} from '../../utils/mcp-protocol';
import { loadPdfSettings, savePdfSettings } from '../../pdf/settings';
import { createPdfRegistry } from '../../pdf/providers';
import { pdfErrorText, providerLabel } from '../shared/pdf-text';
import { MSG } from '../../utils/messages';

const $ = (id) => document.getElementById(id);
const SAMPLE_META = {
  title: 'Genomic prediction of egg weight in laying hens',
  year: 2025,
  journal: 'Genetics Selection Evolution',
  authors: [{ name: 'Wei Li' }],
  doi: '10.1186/s12711-025-00001-2',
  pmid: '40000001',
  pmcid: 'PMC11000001',
  license: 'CC-BY-4.0',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11000001/',
};

let settings;
let pdfSettings;
let lang = 'en';
let lastMcpStatus = null;
const pdfRegistry = createPdfRegistry();
let savedTimer = null;

function announceSaved(customText) {
  const el = $('saved');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = customText || t(lang, 'optSaved'); });
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => { el.textContent = ''; }, 2500);
}

async function update(patch) {
  settings = await saveSettings(patch);
  announceSaved();
}

function getSelectedFrontMatterStyle() {
  const checked = document.querySelector('input[name="frontMatterStyle"]:checked');
  return normalizeFrontMatterStyle(checked && checked.value);
}

function renderPreview() {
  const fnEl = $('filename-preview');
  const fnInput = $('filename');
  if (fnEl && fnInput) {
    fnEl.textContent = renderFilename(fnInput.value, SAMPLE_META);
  }
  const fmEl = $('frontmatter-preview');
  if (fmEl) {
    const style = getSelectedFrontMatterStyle();
    const customTags = ($('customTags') && $('customTags').value) || '';
    fmEl.textContent = buildFrontMatter(SAMPLE_META, {
      frontMatterStyle: style,
      customTags,
      sourceRoute: 'jats-europepmc',
      exported: '2026-12-06T14:00+08:00',
      savedAt: '2026-12-06T06:00:00.000Z',
    });
  }
}

function renderSites() {
  const ul = $('sites');
  if (!ul) return;
  ul.textContent = '';
  // 还不支持的站点不占开关行，在列表下面合成一行说明（设置页只放能改的东西）
  const planned = [];
  for (const site of SITES) {
    if (site.status !== SITE_STATUS.SUPPORTED) { planned.push(site.name); continue; }
    const li = document.createElement('li');
    const id = `site-${site.id}`;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = site.name;
    li.append(label);
    const sw = document.createElement('input');
    sw.type = 'checkbox';
    sw.id = id;
    sw.setAttribute('role', 'switch');
    sw.checked = settings.sites[site.id] !== false;
    sw.addEventListener('change', () => update({ sites: { [site.id]: sw.checked } }));
    // ui-v3 开关结构：<span class="switch"><input><span class="slider"></span></span>
    const wrap = document.createElement('span');
    wrap.className = 'switch';
    const track = document.createElement('span');
    track.className = 'slider';
    track.setAttribute('aria-hidden', 'true');
    wrap.append(sw, track);
    li.append(wrap);
    ul.append(li);
  }
  $('sites-planned').textContent = planned.length ? t(lang, 'optSitesPlanned', { sites: planned.join(lang === 'zh' ? '、' : ', ') }) : '';
}

// ---- PDF 解析 ----
function pdfStatus(text, state = '') {
  const el = $('pdf-status');
  el.dataset.state = state;
  el.textContent = '';
  if (text) requestAnimationFrame(() => { el.textContent = text; });
}

function renderPdf() {
  const id = pdfSettings.provider;
  const provider = pdfRegistry.get(id);
  document.querySelectorAll('input[name="pdfProvider"]').forEach((r) => { r.checked = r.value === id; });
  $('pdf-provider-note').textContent = t(lang, `optPdfNote_${id}`);
  $('pdfToken-label').textContent = t(lang, 'optPdfToken', { provider: providerLabel(id) });
  $('pdfToken').value = pdfSettings.tokens[id] || '';
  $('pdfKeyLink').href = provider.keyUrl;
}

// 密码框的显示 / 隐藏：按钮名称固定（「显示密钥」），当前是否在显示由 aria-pressed 表达
function onSecretToggle(e) {
  const btn = e.currentTarget;
  const input = $(btn.dataset.secretFor);
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.setAttribute('aria-pressed', String(show));
}

function elsevierStatus(text, state = '') {
  const el = $('elsevier-status');
  el.dataset.state = state;
  el.textContent = '';
  if (text) requestAnimationFrame(() => { el.textContent = text; });
}

// data-state 只用 options.css 里有样式的三个值：ok / err / running
async function onElsevierTest() {
  const key = $('elsevierKey').value.trim();
  if (!key) return elsevierStatus(t(lang, 'optElsevierNoKey'), 'err');
  await savePublisherKeys({ elsevier: key });
  elsevierStatus(t(lang, 'optPdfTesting'), 'running');
  let r;
  try { r = await chrome.runtime.sendMessage({ type: MSG.ELSEVIER_TEST, key }); } catch (_) { r = { ok: false, reason: 'network' }; }
  if (r && r.ok) return elsevierStatus(t(lang, 'optElsevierOk'), 'ok');
  const key2 = `optElsevierErr_${(r && r.reason) || 'network'}`;
  const text = t(lang, key2);
  return elsevierStatus(text === key2 ? t(lang, 'optElsevierErr_network') : text, 'err');
}

async function onPdfProvider(e) {
  const id = e.target.value;
  pdfSettings = await savePdfSettings({ provider: id });
  renderPdf();
  pdfStatus('');
  announceSaved();
}

async function onPdfTest() {
  const id = pdfSettings.provider;
  const token = $('pdfToken').value.trim();
  if (!token) { pdfStatus(t(lang, 'optPdfNeedToken'), 'err'); return; }
  pdfStatus(t(lang, 'optPdfTesting'), 'running');
  let r;
  try {
    r = await chrome.runtime.sendMessage({ type: MSG.PDF_TEST, provider: id, token });
  } catch (_) {
    r = { ok: false, errorCode: 'NETWORK' };
  }
  if (r && r.ok) pdfStatus(t(lang, 'optPdfTestOk'), 'ok');
  else pdfStatus(pdfErrorText(lang, { ...(r || {}), provider: id }), 'err');
}

// ---- Local MCP Bridge (stored in chrome.storage.local, never synced across devices) ----
function updateMcpConfigPreview() {
  const codeEl = $('mcp-config-json');
  if (!codeEl) return;
  const port = normalizeMcpPort($('mcpPort') && $('mcpPort').value).port;
  const { token } = normalizeMcpToken($('mcpToken') && $('mcpToken').value);
  codeEl.textContent = buildUnifiedMcpClientConfig({ port, token });
}

function renderMcpStatus(status) {
  lastMcpStatus = status || lastMcpStatus;
  const st = (status && status.state) || 'disabled';
  const banner = $('mcp-status-banner');
  const titleEl = $('mcp-status-title');
  const descEl = $('mcp-status-desc');
  const dot = $('sidebar-mcp-dot');
  if (banner) banner.dataset.state = st;
  if (dot) dot.dataset.state = st;
  if (!titleEl || !descEl) return;

  const port = (status && status.port) || DEFAULT_MCP_PORT;
  if (st === 'connected') {
    titleEl.textContent = t(lang, 'optMcpStateConnected');
    const baseDesc = t(lang, 'optMcpStateConnectedDesc', { port });
    descEl.textContent = status && status.vaultEnabled && status.vaultDirName
      ? `${baseDesc} · ${t(lang, 'optMcpVaultLabel', { dir: status.vaultDirName })}`
      : baseDesc;
  } else if (st === 'connecting') {
    titleEl.textContent = t(lang, 'optMcpStateConnecting');
    descEl.textContent = `ws://127.0.0.1:${port}`;
  } else if (st === 'error') {
    titleEl.textContent = t(lang, 'optMcpStateError');
    descEl.textContent = (status && status.lastError) || t(lang, 'optMcpStateErrorDesc');
  } else {
    titleEl.textContent = t(lang, 'optMcpStateDisabled');
    descEl.textContent = t(lang, 'optMcpStateDisabledDesc');
  }
}

function pollMcpStatus() {
  if (!chrome.runtime || !chrome.runtime.sendMessage) return;
  try {
    Promise.resolve(chrome.runtime.sendMessage({ action: 'mcpGetStatus' }))
      .then((res) => { if (res && res.status) renderMcpStatus(res.status); })
      .catch(() => {});
  } catch (_) { /* ignore */ }
}

async function saveMcpOptions({ regenToken = false } = {}) {
  if (!chrome.storage || !chrome.storage.local || !chrome.storage.local.set) return;
  const enabled = Boolean($('mcpEnabled') && $('mcpEnabled').checked);
  const portInput = $('mcpPort');
  const portNote = $('note-mcpPort');
  const tokenInput = $('mcpToken');
  const subdirInput = $('mcpVaultSubdir');
  const subdirNote = $('note-mcpVaultSubdir');
  const parsedPort = normalizeMcpPort(portInput && portInput.value);

  if (parsedPort.error) {
    if (portNote) portNote.textContent = t(lang, 'optMcpPortErr');
  } else if (portNote) {
    portNote.textContent = '';
  }
  if (portInput) portInput.value = parsedPort.port;

  const parsedSubdir = normalizeVaultSubdir(subdirInput && subdirInput.value);
  if (subdirNote) {
    subdirNote.textContent = parsedSubdir.error ? t(lang, 'optMcpVaultSubdirErr') : '';
  }
  if (subdirInput) {
    subdirInput.classList.toggle('is-invalid', Boolean(parsedSubdir.error));
    if (!parsedSubdir.error) subdirInput.value = parsedSubdir.subdir;
  }

  // 可粘贴 `npx to-md-mcp init` 生成的共享 Token；格式不对时保留原 Token 并提示
  const { token, invalid: tokenInvalid } = resolveMcpTokenInput({
    raw: tokenInput && tokenInput.value,
    regen: regenToken,
    enabled,
  });
  const tokenNote = $('note-mcpToken');
  if (tokenNote) tokenNote.textContent = tokenInvalid ? t(lang, 'optMcpTokenErr') : '';
  if (tokenInput) {
    tokenInput.classList.toggle('is-invalid', tokenInvalid);
    if (!tokenInvalid) tokenInput.value = token;
  }

  updateMcpConfigPreview();
  await chrome.storage.local.set({
    mcpEnabled: enabled,
    mcpPort: parsedPort.port,
    ...(tokenInvalid ? {} : { mcpToken: token }),
    ...(parsedSubdir.error ? {} : { mcpVaultSubdir: parsedSubdir.subdir }),
  });
  announceSaved();
  setTimeout(pollMcpStatus, 250);
}

async function restoreMcpOptions() {
  if (!chrome.storage || !chrome.storage.local || !chrome.storage.local.get) {
    updateMcpConfigPreview();
    return;
  }
  try {
    const items = await chrome.storage.local.get({ ...MCP_STORAGE_DEFAULTS });
    const enabledEl = $('mcpEnabled');
    const portEl = $('mcpPort');
    const tokenEl = $('mcpToken');
    const subdirEl = $('mcpVaultSubdir');
    if (enabledEl) enabledEl.checked = Boolean(items.mcpEnabled);
    if (portEl) portEl.value = normalizeMcpPort(items.mcpPort).port;
    if (subdirEl) subdirEl.value = normalizeVaultSubdir(items.mcpVaultSubdir).subdir;
    let token = items.mcpToken || '';
    if (!token) {
      token = generateMcpToken();
      await chrome.storage.local.set({ mcpToken: token });
    }
    if (tokenEl) tokenEl.value = token;
    updateMcpConfigPreview();
    pollMcpStatus();
  } catch (_) {
    updateMcpConfigPreview();
  }
}

// ---- Sidebar tabs, WAI-ARIA keyboard nav & hash deep-linking ----
const VALID_TABS = ['general', 'export', 'pdf', 'mcp', 'about'];
let syncSegmentedAll = null;

function activateTab(tabName) {
  const target = VALID_TABS.includes(tabName) ? tabName : 'general';
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.tab === target;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.setAttribute('tabindex', active ? '0' : '-1');
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('is-active', panel.dataset.panel === target);
  });
  if (target === 'mcp') pollMcpStatus();
  if (typeof syncSegmentedAll === 'function') {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(syncSegmentedAll);
    else syncSegmentedAll();
  }
}

function initTabs() {
  const tabs = Array.from(document.querySelectorAll('.nav-item'));
  tabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      activateTab(tab);
      try { history.replaceState(null, '', `#${tab}`); } catch (_) { /* ignore */ }
    });
    btn.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        const targetBtn = tabs[nextIdx];
        activateTab(targetBtn.dataset.tab);
        targetBtn.focus();
        try { history.replaceState(null, '', `#${targetBtn.dataset.tab}`); } catch (_) { /* ignore */ }
      }
    });
  });
  const syncFromHash = () => {
    const hash = String(location.hash || '').replace(/^#/, '');
    if (hash) activateTab(hash);
  };
  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();
}

function saveFilenameField() {
  const input = $('filename');
  const note = $('note-filename');
  if (!input) return;
  const res = normalizeFilenameTemplate(input.value);
  if (res.error) {
    const errKey = res.error === 'slash' ? 'optTplErrSlash' : 'optTplErrTooLong';
    if (note) note.textContent = t(lang, errKey);
    input.classList.add('is-invalid');
    return;
  }
  input.classList.remove('is-invalid');
  if (note) note.textContent = '';
  update({ filenameTemplate: res.template });
}

function formatTemplateTokens(el) {
  if (!el) return;
  const text = el.textContent || '';
  if (!/\{[a-zA-Z]+\}/.test(text)) return;
  const parts = text.split(/(\{[a-zA-Z]+\})/g);
  const frag = document.createDocumentFragment();
  for (const part of parts) {
    if (!part) continue;
    if (/^\{[a-zA-Z]+\}$/.test(part)) {
      const code = document.createElement('code');
      code.textContent = part;
      frag.appendChild(code);
    } else {
      frag.appendChild(document.createTextNode(part));
    }
  }
  el.replaceChildren(frag);
}

function render() {
  lang = resolveLanguage(settings.language);
  applyI18n(document, lang);
  formatTemplateTokens($('filename-help'));
  renderPdf();
  $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  renderPreview();
  renderSites();
  renderMcpStatus(lastMcpStatus);
}

async function main() {
  initTabs();
  settings = await loadSettings();
  pdfSettings = await loadPdfSettings();
  $('welcome').hidden = new URLSearchParams(location.search).get('welcome') !== '1';
  applyThemePreference(settings.themePreference);
  $('filename').value = settings.filenameTemplate;
  $('includeImages').checked = settings.includeImages;
  $('preferJats').checked = settings.preferJats;
  $('findOpenVersions').checked = settings.findOpenVersions;
  if ($('appendBibtex')) $('appendBibtex').checked = Boolean(settings.appendBibtex);
  $('showFab').checked = settings.showFab;
  const tagsEl = $('customTags');
  if (tagsEl) tagsEl.value = settings.customTags || '';
  document.querySelectorAll('input[name="frontMatterStyle"]').forEach((r) => {
    r.checked = r.value === normalizeFrontMatterStyle(settings.frontMatterStyle);
  });
  document.querySelectorAll('input[name="language"]').forEach((r) => { r.checked = r.value === settings.language; });
  document.querySelectorAll('input[name="themePreference"]').forEach((r) => { r.checked = r.value === settings.themePreference; });
  render();
  await restoreMcpOptions();

  let typing = null;
  $('filename').addEventListener('input', () => {
    renderPreview();
    clearTimeout(typing);
    typing = setTimeout(saveFilenameField, 400);
  });
  document.querySelectorAll('.preset-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('filename').value = btn.dataset.tpl || '{title} ({year})';
      renderPreview();
      saveFilenameField();
    });
  });

  document.querySelectorAll('input[name="frontMatterStyle"]').forEach((r) => {
    r.addEventListener('change', () => {
      renderPreview();
      update({ frontMatterStyle: getSelectedFrontMatterStyle() });
    });
  });
  let tagsTimer = null;
  if (tagsEl) {
    tagsEl.addEventListener('input', () => {
      renderPreview();
      clearTimeout(tagsTimer);
      tagsTimer = setTimeout(() => update({ customTags: tagsEl.value.trim() }), 400);
    });
  }

  $('includeImages').addEventListener('change', (e) => update({ includeImages: e.target.checked }));
  $('preferJats').addEventListener('change', (e) => update({ preferJats: e.target.checked }));
  $('findOpenVersions').addEventListener('change', (e) => update({ findOpenVersions: e.target.checked }));
  if ($('appendBibtex')) $('appendBibtex').addEventListener('change', (e) => update({ appendBibtex: e.target.checked }));
  $('showFab').addEventListener('change', (e) => update({ showFab: e.target.checked }));
  document.querySelectorAll('input[name="themePreference"]').forEach((r) => r.addEventListener('change', async () => {
    applyThemePreference(r.value);
    await update({ themePreference: r.value });
  }));
  document.querySelectorAll('input[name="pdfProvider"]').forEach((r) => r.addEventListener('change', onPdfProvider));
  let tokenTimer = null;
  $('pdfToken').addEventListener('input', () => {
    clearTimeout(tokenTimer);
    const id = pdfSettings.provider;
    tokenTimer = setTimeout(async () => {
      pdfSettings = await savePdfSettings({ tokens: { [id]: $('pdfToken').value } });
      announceSaved();
    }, 400);
  });
  $('pdfTest').addEventListener('click', onPdfTest);
  // Elsevier 全文接口的 Key：只存本浏览器，只发给 api.elsevier.com
  loadPublisherKeys().then((keys) => { $('elsevierKey').value = keys.elsevier; });
  let elsevierTimer = null;
  $('elsevierKey').addEventListener('input', () => {
    clearTimeout(elsevierTimer);
    elsevierTimer = setTimeout(async () => { await savePublisherKeys({ elsevier: $('elsevierKey').value }); announceSaved(); }, 400);
  });
  $('elsevierTest').addEventListener('click', onElsevierTest);
  document.querySelectorAll('[data-secret-for]').forEach((b) => b.addEventListener('click', onSecretToggle));

  // MCP Bridge bindings
  $('mcpEnabled').addEventListener('change', () => saveMcpOptions());
  $('mcpPort').addEventListener('change', () => saveMcpOptions());
  $('mcpToken').addEventListener('change', () => saveMcpOptions());
  $('mcp-regen-token').addEventListener('click', () => saveMcpOptions({ regenToken: true }));
  $('mcp-copy-token').addEventListener('click', async () => {
    const val = $('mcpToken').value || '';
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      announceSaved(t(lang, 'optMcpCopied'));
    } catch (_) {
      announceSaved(t(lang, 'err_clipboard_failed'));
    }
  });
  $('mcp-copy-config').addEventListener('click', async () => {
    const text = $('mcp-config-json').textContent || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      announceSaved(t(lang, 'optMcpCopied'));
    } catch (_) {
      announceSaved(t(lang, 'err_clipboard_failed'));
    }
  });
  $('mcp-reconnect-btn').addEventListener('click', () => {
    if (!chrome.runtime || !chrome.runtime.sendMessage) return;
    Promise.resolve(chrome.runtime.sendMessage({ action: 'mcpReconnect' }))
      .then((res) => { if (res && res.status) renderMcpStatus(res.status); })
      .catch(() => {});
  });
  if ($('mcpVaultSubdir')) $('mcpVaultSubdir').addEventListener('change', () => saveMcpOptions());

  // 页面上点了「隐藏此按钮」时，设置页同步开关状态
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings && changes.settings.newValue) $('showFab').checked = changes.settings.newValue.showFab !== false;
  });
  syncSegmentedAll = initSegmentedIndicators();
  document.querySelectorAll('input[name="language"]').forEach((r) => r.addEventListener('change', async () => {
    await update({ language: r.value });
    render();
    syncSegmentedAll();
  }));
  window.addEventListener('resize', syncSegmentedAll);
  syncSegmentedAll();
}

function initSegmentedIndicators() {
  const groups = Array.from(document.querySelectorAll('.segmented'));
  const syncGroup = (group) => {
    const checked = group.querySelector('input:checked');
    const label = checked && checked.closest('label');
    if (!label || !label.offsetWidth) return;
    group.style.setProperty('--seg-x', `${label.offsetLeft}px`);
    group.style.setProperty('--seg-w', `${label.offsetWidth}px`);
    group.classList.add('has-indicator');
  };
  const syncAll = () => groups.forEach(syncGroup);
  groups.forEach((group) => {
    group.addEventListener('change', () => syncGroup(group));
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => syncGroup(group)).observe(group);
    }
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncAll).catch(() => {});
  }
  return syncAll;
}

main();
