// Recent exports ring buffer (last 3 exports) stored in chrome.storage.local.
export const RECENT_EXPORTS_KEY = 'recentExports';
export const MAX_RECENT_EXPORTS = 3;

export async function loadRecentExports(area = chrome.storage.local) {
  try {
    const got = await area.get(RECENT_EXPORTS_KEY);
    const list = got && got[RECENT_EXPORTS_KEY];
    return Array.isArray(list) ? list.slice(0, MAX_RECENT_EXPORTS) : [];
  } catch (_) {
    return [];
  }
}

export async function recordRecentExport(entry, area = chrome.storage.local) {
  if (!entry || (!entry.title && !entry.filename)) return [];
  const prev = await loadRecentExports(area);
  const item = {
    title: String(entry.title || entry.filename || '').trim().slice(0, 140),
    filename: String(entry.filename || '').trim().slice(0, 160),
    downloadId: entry.downloadId != null ? entry.downloadId : null,
    at: entry.at || Date.now(),
  };
  const deduped = prev.filter((x) => !(x.filename && item.filename && x.filename === item.filename && x.title === item.title));
  const next = [item, ...deduped].slice(0, MAX_RECENT_EXPORTS);
  try {
    await area.set({ [RECENT_EXPORTS_KEY]: next });
  } catch (_) { /* ignore storage errors */ }
  return next;
}

export async function clearRecentExports(area = chrome.storage.local) {
  try {
    await area.remove(RECENT_EXPORTS_KEY);
  } catch (_) { /* ignore */ }
  return [];
}
