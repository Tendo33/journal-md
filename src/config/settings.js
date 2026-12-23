// 设置：存在 chrome.storage.sync 的 settings 键里，改动即时生效（无保存按钮）。
import { DEFAULT_EXPORT_SETTINGS, normalizeExportSettings } from '../core/export-options';

export const SETTINGS_KEY = 'settings';
export const LANGUAGES = ['auto', 'en', 'zh'];
export const THEMES = ['auto', 'light', 'dark'];

export const DEFAULT_SETTINGS = Object.freeze({
  language: 'auto',
  themePreference: 'auto',
  ...DEFAULT_EXPORT_SETTINGS,
  obsidianVault: '',
  obsidianFolder: '',
  showFab: true,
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
  const text = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  return {
    language: LANGUAGES.includes(r.language) ? r.language : DEFAULT_SETTINGS.language,
    themePreference: THEMES.includes(r.themePreference) ? r.themePreference : DEFAULT_SETTINGS.themePreference,
    ...normalizeExportSettings(r),
    obsidianVault: text(r.obsidianVault),
    obsidianFolder: text(r.obsidianFolder),
    showFab: typeof r.showFab === 'boolean' ? r.showFab : DEFAULT_SETTINGS.showFab,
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
