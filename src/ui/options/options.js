// 设置页：改动即时保存（无保存按钮），保存后播报「已保存」。
import { DEFAULT_SETTINGS, loadSettings, saveSettings, applyThemePreference } from '../../config/settings';
import { applyI18n, resolveLanguage, t } from '../../config/i18n';
import { SITES, SITE_STATUS } from '../../core/sites/registry';
import { loadPublisherKeys, savePublisherKeys } from '../../core/elsevier/client';
import {
  buildFrontMatter,
  normalizeFilenameTemplate,
  normalizeFrontMatterStyle,
  renderFilename,
} from '../../core/export-options';
import { createMcpSettingsController } from '../../utils/mcp-panel';
import { createSavePanel } from '../../utils/save-panel';
import { createResetCard, createSettingsTabs, initSegmentedIndicators } from '../../utils/settings-page';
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
const mcpPanel = createMcpSettingsController({
  doc: document,
  lang: () => lang,
  send: (action, extra) => Promise.resolve(chrome.runtime.sendMessage({ action, ...extra })),
  messages: () => ({
    portErr: t(lang, 'optMcpPortErr'),
    subdirErr: t(lang, 'optMcpVaultSubdirErr'),
    tokenErr: t(lang, 'optMcpTokenErr'),
  }),
  onSaved: () => announceSaved(),
  onSaveFailed: (error) => {
    console.warn('[Journal-MD] MCP settings save failed:', error);
    announceSaved(t(lang, 'err_unknown'));
  },
  onCopied: () => announceSaved(t(lang, 'optMcpCopied')),
  onCopyFailed: () => announceSaved(t(lang, 'err_clipboard_failed')),
  onLoadError: (error) => console.warn('[Journal-MD] MCP settings load failed:', error),
});

let syncSegmentedAll = null;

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

const savePanel = createSavePanel({
  root: () => $('save-panel'),
  lang: () => lang,
  example: 'Papers/Journals',
  load: async () => settings,
  save: update,
});

function render() {
  lang = resolveLanguage(settings.language);
  applyI18n(document, lang);
  formatTemplateTokens($('filename-help'));
  renderPdf();
  $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  renderPreview();
  savePanel.render();
  renderSites();
  mcpPanel.renderStatus(null);
  mcpPanel.rerender();
  resetCard.render();
}

/** 把存着的设置填进各个控件 */
function fillFields() {
  applyThemePreference(settings.themePreference);
  $('filename').value = settings.filenameTemplate;
  for (const id of ['preferJats', 'findOpenVersions', 'appendBibtex', 'showFab']) $(id).checked = settings[id];
  $('customTags').value = settings.customTags;
  for (const name of ['frontMatterStyle', 'language', 'themePreference']) {
    document.querySelectorAll(`input[name="${name}"]`).forEach((r) => { r.checked = r.value === settings[name]; });
  }
}

const resetCard = createResetCard({
  root: () => $('reset-card'),
  lang: () => lang,
  reset: async () => {
    // 保存去处留着；Key、配对密钥和记录存在别处，不受影响
    const { saveImages, includeImages, obsidianVault, obsidianFolder } = settings;
    settings = await saveSettings({ ...DEFAULT_SETTINGS, saveImages, includeImages, obsidianVault, obsidianFolder });
    fillFields();
    render();
    if (syncSegmentedAll) syncSegmentedAll();
  },
  onDone: announceSaved,
});

async function main() {
  // 先绑标签再读设置：页面一出来就能点，不用等存储
  createSettingsTabs({
    onShow: (name) => {
      if (name === 'advanced') mcpPanel.refresh();
      if (syncSegmentedAll) requestAnimationFrame(syncSegmentedAll);
    },
  });
  settings = await loadSettings();
  pdfSettings = await loadPdfSettings();
  fillFields();
  render();
  await mcpPanel.load();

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
  $('customTags').addEventListener('input', () => {
    renderPreview();
    clearTimeout(tagsTimer);
    tagsTimer = setTimeout(() => update({ customTags: $('customTags').value.trim() }), 400);
  });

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

  mcpPanel.bind();
  $('open-guide').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') }));

  // 页面上点了「隐藏此按钮」时，设置页同步开关状态
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings && changes.settings.newValue) $('showFab').checked = changes.settings.newValue.showFab !== false;
  });
  syncSegmentedAll = initSegmentedIndicators(document);
  document.querySelectorAll('input[name="language"]').forEach((r) => r.addEventListener('change', async () => {
    await update({ language: r.value });
    render();
    syncSegmentedAll();
  }));
  // 文字填好之后按地址里的 # 再定位一次，窄屏横向滚动的位置才对（点过标签的话，# 已经是那个标签）
  if (window.location.hash) window.dispatchEvent(new Event('hashchange'));
}

main();
