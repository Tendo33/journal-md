// 设置：存在 chrome.storage.sync 的 settings 键里，改动即时生效（无保存按钮）。
import { DEFAULT_FILENAME_TEMPLATE } from '../core/filename';
import { SUPPORTED_SITE_IDS } from '../core/sites/registry';

export const SETTINGS_KEY = 'settings';
export const LANGUAGES = ['auto', 'en', 'zh'];
export const THEMES = ['auto', 'light', 'dark'];

export const DEFAULT_SETTINGS = Object.freeze({
  language: 'auto',
  themePreference: 'auto',
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
  frontMatterStyle: 'standard',
  customTags: '',
  appendBibtex: false,
  includeImages: true,
  // 图片存到本地：null 是没选过，由保存去处决定（save-panel.js wantsImages）
  saveImages: null,
  obsidianVault: '',
  obsidianFolder: '',
  preferJats: true,
  // 页面上只有摘要时，按 DOI 查 Unpaywall 和 bioRxiv / medRxiv 有没有合法的免费全文
  findOpenVersions: true,
  showFab: true,
  sites: Object.freeze(Object.fromEntries(SUPPORTED_SITE_IDS.map((id) => [id, true]))),
});

export function applyThemePreference(pref, doc = typeof document !== 'undefined' ? document : null) {
  const safe = THEMES.includes(pref) ? pref : 'auto';
  const root = doc && doc.documentElement;
  if (root) {
    if (safe === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', safe);
  }
  return safe;
}

export function normalizeSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const sites = { ...DEFAULT_SETTINGS.sites };
  if (r.sites && typeof r.sites === 'object') {
    for (const id of SUPPORTED_SITE_IDS) if (typeof r.sites[id] === 'boolean') sites[id] = r.sites[id];
  }
  const tpl = typeof r.filenameTemplate === 'string' ? r.filenameTemplate.trim().slice(0, 200) : '';
  const fmStyle = r.frontMatterStyle === 'obsidian' ? 'obsidian' : DEFAULT_SETTINGS.frontMatterStyle;
  const customTags = typeof r.customTags === 'string' ? r.customTags.trim().slice(0, 200) : DEFAULT_SETTINGS.customTags;
  // 以前关过「包含图片」的人不想要图片，新开关保持关着；打开它会同时恢复 includeImages
  const saveImages = typeof r.saveImages === 'boolean' ? r.saveImages : r.includeImages === false ? false : null;
  const text = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  return {
    language: LANGUAGES.includes(r.language) ? r.language : DEFAULT_SETTINGS.language,
    themePreference: THEMES.includes(r.themePreference) ? r.themePreference : DEFAULT_SETTINGS.themePreference,
    filenameTemplate: tpl || DEFAULT_SETTINGS.filenameTemplate,
    frontMatterStyle: fmStyle,
    customTags,
    appendBibtex: typeof r.appendBibtex === 'boolean' ? r.appendBibtex : DEFAULT_SETTINGS.appendBibtex,
    includeImages: saveImages === true || r.includeImages !== false,
    saveImages,
    obsidianVault: text(r.obsidianVault),
    obsidianFolder: text(r.obsidianFolder),
    preferJats: typeof r.preferJats === 'boolean' ? r.preferJats : DEFAULT_SETTINGS.preferJats,
    findOpenVersions: typeof r.findOpenVersions === 'boolean' ? r.findOpenVersions : DEFAULT_SETTINGS.findOpenVersions,
    showFab: typeof r.showFab === 'boolean' ? r.showFab : DEFAULT_SETTINGS.showFab,
    sites,
  };
}

export async function loadSettings(area = chrome.storage.sync) {
  try {
    const got = await area.get(SETTINGS_KEY);
    return normalizeSettings(got && got[SETTINGS_KEY]);
  } catch (_) {
    return normalizeSettings(null);
  }
}

export async function saveSettings(patch, area = chrome.storage.sync) {
  const current = await loadSettings(area);
  const next = normalizeSettings({ ...current, ...patch, sites: { ...current.sites, ...(patch.sites || {}) } });
  await area.set({ [SETTINGS_KEY]: next });
  return next;
}
