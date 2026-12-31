/**
 * Local MCP WebSocket Bridge (Extension Side)
 *
 * Opt-in only (disabled by default). Connects strictly to ws://127.0.0.1:<port>
 * with a user-controlled pairing token so local AI agents (via to-md-mcp) can
 * ask the authenticated browser extension to read or export supported journal articles.
 * Requires zero additional browser permissions.
 *
 * Connection lifecycle (pairing, reconnect, heartbeat, Vault saves) lives in the shared
 * mcp-connection.js; this file only maps bridge requests onto this extension's exporters.
 */

import { detectSite } from '../core/sites/registry.js';
import { normalizeDoi, normalizePmcid } from '../core/ids.js';
import { MSG, ACTIONS } from '../utils/messages.js';
import { createMcpConnection, sleep } from '../utils/mcp-connection.js';

/**
 * Resolve a journal URL, bare PMCID (PMC7095418), bare PMID (PMID:32284562),
 * or DOI (10.xxxx/...) into a supported journal article URL.
 * @param {string} input
 * @param {Function} [lookupDoiFn]
 * @returns {Promise<string>}
 */
export async function resolveJournalInputUrl(input, lookupDoiFn) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) && !/^https?:\/\/(?:dx\.)?doi\.org\//i.test(raw)) {
    return raw;
  }
  const pmcMatch = raw.match(/^(?:pmcid\s*:\s*)?(PMC\d+)$/i);
  if (pmcMatch) {
    const id = normalizePmcid(pmcMatch[1]);
    return id ? `https://pmc.ncbi.nlm.nih.gov/articles/${id}/` : '';
  }
  const pmidMatch = raw.match(/^pmid\s*:\s*(\d{4,10})$/i);
  if (pmidMatch) {
    return `https://pubmed.ncbi.nlm.nih.gov/${pmidMatch[1]}/`;
  }
  const doiCandidate = raw
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi\s*:\s*/i, '')
    .trim();
  const doi = normalizeDoi(doiCandidate);
  if (doi && typeof lookupDoiFn === 'function') {
    try {
      const look = await lookupDoiFn(doi);
      if (look && look.pmcid) {
        const pmcid = normalizePmcid(look.pmcid);
        if (pmcid) return `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`;
      }
    } catch { /* fall through */ }
  }
  return raw;
}

/**
 * Default helper to open a background tab and wait for initial load completion.
 */
export function createOpenAndWait({ tabs = globalThis.chrome?.tabs, timeoutMs = 25000 } = {}) {
  return async function openAndWait({ url, active = false }) {
    const created = await tabs.create({ url, active });
    const tabId = created?.id;
    if (tabId == null) throw new Error('Failed to open background tab');
    if (created.status === 'complete') return { id: tabId, timedOut: false };

    return new Promise((resolve) => {
      let settled = false;
      const done = (timedOut) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { tabs.onUpdated?.removeListener(onUpdated); } catch { /* ignore */ }
        try { tabs.onRemoved?.removeListener(onRemoved); } catch { /* ignore */ }
        resolve({ id: tabId, timedOut });
      };
      const onUpdated = (id, changeInfo) => {
        if (id === tabId && changeInfo.status === 'complete') done(false);
      };
      const onRemoved = (id) => {
        if (id === tabId) done(true);
      };
      const timer = setTimeout(() => done(true), timeoutMs);
      tabs.onUpdated?.addListener(onUpdated);
      tabs.onRemoved?.addListener(onRemoved);
    });
  };
}

/**
 * Create the extension-side MCP bridge controller.
 * All external APIs are injectable for deterministic Node/Jest testing.
 */
export function createMcpBridge({
  logger = console,
  tabs = globalThis.chrome?.tabs,
  scripting = globalThis.chrome?.scripting,
  storage = globalThis.chrome?.storage,
  runtime = globalThis.chrome?.runtime,
  openAndWaitFn,
  lookupDoiFn,
  WebSocketImpl = globalThis.WebSocket,
  heartbeatMs,
} = {}) {
  const openAndWait = openAndWaitFn || (tabs ? createOpenAndWait({ tabs }) : null);

  async function sendToTabWithRetry(tabId, message, attempts = 6, delayMs = 450) {
    let lastErr;
    let injected = false;
    for (let i = 0; i < attempts; i += 1) {
      try {
        const res = await tabs.sendMessage(tabId, message);
        if (res && res.ok) return res;
        if (res && (res.error === 'no_content' || res.error === 'page_changed') && i < attempts - 1) {
          await sleep(delayMs);
          continue;
        }
        return res;
      } catch (err) {
        lastErr = err;
        if (!injected && scripting && typeof scripting.executeScript === 'function') {
          injected = true;
          try {
            await scripting.executeScript({ target: { tabId }, files: ['content.js'] });
          } catch { /* ignore injection error and retry */ }
        }
        if (i < attempts - 1) await sleep(delayMs);
      }
    }
    throw lastErr || new Error('Could not reach content script');
  }

  function formatExportResult(res, url, siteName = '') {
    const meta = res.meta || {};
    return {
      filename: res.filename || 'article.md',
      title: meta.title || '',
      authors: Array.isArray(meta.authors) ? meta.authors.map((a) => a.name).filter(Boolean) : [],
      journal: meta.journal || '',
      year: meta.year || null,
      doi: meta.doi || '',
      pmid: meta.pmid || '',
      pmcid: meta.pmcid || '',
      route: res.route || '',
      site: siteName,
      abstractOnly: Boolean(res.abstractOnly),
      content: res.markdown || '',
      imageDir: 'images',
      images: Array.isArray(res.images) ? res.images : [],
      failedImages: res.failedImages || 0,
      keptImages: res.keptImages || 0,
      notices: Array.isArray(res.notices) ? res.notices : [],
      url,
    };
  }

  async function handleRpc(method, params = {}) {
    if (method === 'get_active_tab_info') {
      const [tab] = await tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab || !tab.url) return { supported: false, url: '', title: '' };
      const det = detectSite(tab.url);
      if (!det.supported || !det.isArticle) {
        return {
          supported: false,
          url: tab.url,
          title: tab.title || '',
          siteId: det.site ? det.site.id : null,
          siteName: det.site ? det.site.name : '',
        };
      }
      let info = null;
      try {
        const res = await sendToTabWithRetry(tab.id, { type: MSG.INSPECT }, 3, 250);
        if (res?.ok) info = res;
      } catch { /* fallback to tab metadata */ }
      return {
        supported: true,
        url: tab.url,
        siteId: det.site.id,
        siteName: det.site.name,
        title: info?.title || tab.title || '',
        ids: info?.ids || det.ids || {},
        routes: info?.routes || null,
      };
    }

    if (method === 'export_active_tab') {
      const [tab] = await tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab || !tab.id || !tab.url) {
        const err = new Error('No active browser tab found');
        err.reason = 'no_tab';
        throw err;
      }
      const det = detectSite(tab.url);
      if (!det.supported || !det.isArticle) {
        const err = new Error(`Active tab is not a supported journal article page: ${tab.url}`);
        err.reason = 'unsupported';
        throw err;
      }
      const res = await sendToTabWithRetry(tab.id, {
        type: MSG.EXPORT,
        action: ACTIONS.NONE,
        toast: false,
        allowAbstract: params.allowAbstract ? 'last' : false,
        downloadImages: Boolean(params.downloadImages),
        options: params.options || null,
      });
      if (!res || !res.ok) {
        const err = new Error(res?.error || 'Export failed');
        err.reason = res?.error || 'export_failed';
        throw err;
      }
      return formatExportResult(res, tab.url, det.site.name);
    }

    if (method === 'export_url') {
      const rawInput = String(params.url || params.article || '').trim();
      const url = await resolveJournalInputUrl(rawInput, lookupDoiFn);
      const det = detectSite(url);
      if (!det.supported || !det.isArticle) {
        const err = new Error(`Unsupported journal article URL or identifier: ${rawInput}`);
        err.reason = 'unsupported';
        throw err;
      }
      if (!openAndWait) {
        throw new Error('openAndWaitFn is not configured');
      }

      let createdTabId = null;
      let targetTabId = null;
      try {
        const matchUrl = url.split('#')[0];
        let existingTabs = [];
        if (typeof tabs.query === 'function' && matchUrl && !matchUrl.includes('*')) {
          try {
            existingTabs = await tabs.query({ url: matchUrl }) || [];
          } catch {
            existingTabs = [];
          }
        }
        if (existingTabs && existingTabs.length > 0 && existingTabs[0].id != null) {
          targetTabId = existingTabs[0].id;
        } else {
          const opened = await openAndWait({ url, active: false });
          if (opened?.timedOut) {
            if (opened.id != null && typeof tabs.remove === 'function') {
              tabs.remove(opened.id).catch?.(() => {});
            }
            const err = new Error('Timed out loading journal article page');
            err.reason = 'timeout';
            throw err;
          }
          createdTabId = opened.id;
          targetTabId = opened.id;
          await sleep(500);
        }

        const res = await sendToTabWithRetry(targetTabId, {
          type: MSG.EXPORT,
          action: ACTIONS.NONE,
          toast: false,
          allowAbstract: params.allowAbstract ? 'last' : false,
          downloadImages: Boolean(params.downloadImages),
          options: params.options || null,
        });
        if (!res || !res.ok) {
          const err = new Error(res?.error || 'Export failed');
          err.reason = res?.error || 'export_failed';
          throw err;
        }
        return formatExportResult(res, url, det.site.name);
      } finally {
        if (createdTabId != null && typeof tabs.remove === 'function') {
          try { await tabs.remove(createdTabId); } catch { /* tab may already be closed */ }
        }
      }
    }

    const err = new Error(`Unknown bridge method: ${method}`);
    err.reason = 'unknown_method';
    throw err;
  }

  const connection = createMcpConnection({
    handleRpc,
    logger,
    storage,
    runtime,
    WebSocketImpl,
    heartbeatMs,
  });

  return {
    ...connection,
    handleRpc,
  };
}
