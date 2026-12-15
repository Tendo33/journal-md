/**
 * Local MCP WebSocket Bridge (Extension Side)
 *
 * Opt-in only (disabled by default). Connects strictly to ws://127.0.0.1:<port>
 * with a user-controlled pairing token so local AI agents (via to-md-mcp or mcp/bin.js) can
 * ask the authenticated browser extension to read or export supported journal articles.
 * Requires zero additional browser permissions.
 */

import { detectSite } from '../core/sites/registry.js';
import { normalizeDoi, normalizePmcid } from '../core/ids.js';
import { MSG, ACTIONS } from '../utils/messages.js';
import {
  DEFAULT_MCP_PORT,
  MCP_HEARTBEAT_MS,
  MCP_STORAGE_DEFAULTS,
  buildLoopbackWsUrl,
  normalizeMcpPort,
  normalizeVaultSubdir,
} from '../utils/mcp-protocol.js';

const RECONNECT_DELAYS_MS = [500, 2000, 5000, 10000, 20000];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  heartbeatMs = MCP_HEARTBEAT_MS,
} = {}) {
  let config = { ...MCP_STORAGE_DEFAULTS };
  let ws = null;
  let state = 'disabled'; // 'disabled' | 'connecting' | 'connected' | 'error'
  let lastError = '';
  let connectedAt = null;
  let vaultEnabled = false;
  let vaultDirName = '';
  let retryAttempt = 0;
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let lastPongAt = 0;
  let storageListenerAttached = false;
  let stopped = false;
  let nextClientReqId = 1;
  const pendingClientReqs = new Map();

  const openAndWait = openAndWaitFn || (tabs ? createOpenAndWait({ tabs }) : null);

  function getStatus() {
    return {
      enabled: Boolean(config.mcpEnabled),
      state,
      port: normalizeMcpPort(config.mcpPort).port,
      hasToken: Boolean(config.mcpToken),
      lastError,
      connectedAt,
      vaultEnabled: state === 'connected' && vaultEnabled,
      vaultDirName: state === 'connected' && vaultEnabled ? vaultDirName : '',
      vaultSubdir: normalizeVaultSubdir(config.mcpVaultSubdir).subdir,
    };
  }

  function rejectPendingClientReqs(reason) {
    for (const [id, entry] of pendingClientReqs) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      pendingClientReqs.delete(id);
    }
  }

  function clearTimers() {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  }

  function sendJson(obj) {
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  function disconnect(nextState = 'disabled', errorMsg = '') {
    clearTimers();
    if (ws) {
      const prev = ws;
      ws = null;
      try { prev.onopen = prev.onmessage = prev.onclose = prev.onerror = null; } catch { /* ignore */ }
      try { prev.close(1000, 'disabled'); } catch { /* ignore */ }
    }
    state = nextState;
    lastError = errorMsg;
    if (nextState !== 'connected') {
      connectedAt = null;
      vaultEnabled = false;
      vaultDirName = '';
      rejectPendingClientReqs('Disconnected from local MCP server');
    }
  }

  function scheduleReconnect() {
    if (stopped || !config.mcpEnabled || !config.mcpToken) return;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    const delay = RECONNECT_DELAYS_MS[Math.min(retryAttempt, RECONNECT_DELAYS_MS.length - 1)];
    retryAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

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
        allowAbstract: Boolean(params.allowAbstract),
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
          allowAbstract: Boolean(params.allowAbstract),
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

  function connect() {
    if (stopped || !config.mcpEnabled) {
      disconnect('disabled', '');
      return;
    }
    if (!config.mcpToken) {
      disconnect('error', 'Missing pairing token');
      return;
    }
    if (typeof WebSocketImpl !== 'function') {
      disconnect('error', 'WebSocket unavailable');
      return;
    }

    disconnect('connecting', '');
    const wsUrl = buildLoopbackWsUrl(config.mcpPort || DEFAULT_MCP_PORT);
    let socket;
    try {
      socket = new WebSocketImpl(wsUrl);
    } catch (err) {
      state = 'error';
      lastError = err?.message || 'Failed to open WebSocket';
      scheduleReconnect();
      return;
    }
    ws = socket;

    socket.onopen = () => {
      if (ws !== socket) return;
      const version = (() => {
        try { return runtime?.getManifest?.().version || '0.0.0'; } catch { return '0.0.0'; }
      })();
      sendJson({
        type: 'hello',
        token: config.mcpToken,
        extensionVersion: version,
        capabilities: ['export_url', 'export_active_tab', 'get_active_tab_info'],
      });
    };

    socket.onmessage = (event) => {
      if (ws !== socket) return;
      let msg;
      try {
        msg = JSON.parse(String(event.data || ''));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'welcome') {
        state = 'connected';
        lastError = '';
        connectedAt = Date.now();
        lastPongAt = connectedAt;
        vaultEnabled = Boolean(msg.vaultEnabled);
        vaultDirName = typeof msg.vaultDirName === 'string' ? msg.vaultDirName : '';
        retryAttempt = 0;
        logger.warn?.('[journal-md] MCP Bridge connected:', wsUrl);
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => {
          if (lastPongAt && Date.now() - lastPongAt > heartbeatMs * 2.5) {
            logger.warn?.('[journal-md] MCP Bridge heartbeat timeout; reconnecting...');
            try { ws?.close(4002, 'Heartbeat timeout'); } catch { /* ignore */ }
            return;
          }
          sendJson({ type: 'ping', ts: Date.now() });
        }, heartbeatMs);
        return;
      }

      if (msg.type === 'vault_save_result' && msg.id != null) {
        const entry = pendingClientReqs.get(msg.id);
        if (!entry) return;
        clearTimeout(entry.timer);
        pendingClientReqs.delete(msg.id);
        if (msg.ok) entry.resolve(msg.result);
        else entry.reject(new Error(msg.error || 'Failed to save to vault'));
        return;
      }

      if (msg.type === 'ping') {
        sendJson({ type: 'pong', ts: msg.ts || Date.now() });
        return;
      }

      if (msg.type === 'pong') {
        lastPongAt = Date.now();
        return;
      }

      if (msg.type === 'request' && msg.id != null) {
        Promise.resolve()
          .then(() => handleRpc(msg.method, msg.params || {}))
          .then((result) => {
            if (ws !== socket) return;
            sendJson({ type: 'response', id: msg.id, ok: true, result });
          })
          .catch((error) => {
            if (ws !== socket) return;
            sendJson({
              type: 'response',
              id: msg.id,
              ok: false,
              error: error?.message || 'Bridge RPC failed',
              reason: error?.reason || 'unknown',
            });
          });
      }
    };

    socket.onerror = () => {
      if (ws !== socket) return;
      lastError = 'Local MCP server not reachable';
    };

    socket.onclose = (ev) => {
      if (ws !== socket) return;
      clearTimers();
      ws = null;
      connectedAt = null;
      vaultEnabled = false;
      vaultDirName = '';
      rejectPendingClientReqs('Disconnected from local MCP server');
      if (!config.mcpEnabled || stopped) {
        state = 'disabled';
        return;
      }
      if (ev?.code === 4001) {
        state = 'error';
        lastError = 'Token mismatch';
        return;
      }
      state = 'error';
      lastError = lastError || 'Disconnected from local MCP server';
      scheduleReconnect();
    };
  }

  async function applyConfig(next) {
    config = {
      ...MCP_STORAGE_DEFAULTS,
      ...config,
      ...next,
    };
    retryAttempt = 0;
    if (config.mcpEnabled) {
      connect();
    } else {
      disconnect('disabled', '');
    }
    return getStatus();
  }

  async function start() {
    stopped = false;
    if (!storage?.local?.get) return getStatus();
    try {
      const stored = await storage.local.get({ ...MCP_STORAGE_DEFAULTS });
      await applyConfig(stored || {});
    } catch { /* ignore in mock envs */ }
    if (!storageListenerAttached && storage?.onChanged?.addListener) {
      storageListenerAttached = true;
      storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        const patch = {};
        let touched = false;
        let reconnectNeeded = false;
        for (const key of ['mcpEnabled', 'mcpPort', 'mcpToken', 'mcpVaultSubdir']) {
          if (changes[key]) {
            patch[key] = changes[key].newValue;
            touched = true;
            if (key !== 'mcpVaultSubdir') reconnectNeeded = true;
          }
        }
        if (touched) {
          if (reconnectNeeded) applyConfig(patch);
          else config = { ...config, ...patch };
        }
      });
    }
    return getStatus();
  }

  function stop() {
    stopped = true;
    disconnect('disabled', '');
  }

  function saveToVault(payload, timeoutMs = 30000) {
    if (state !== 'connected' || !ws || ws.readyState !== 1) {
      return Promise.reject(new Error('Local MCP server is not connected'));
    }
    if (!vaultEnabled) {
      return Promise.reject(new Error('Direct Vault Save is not enabled on the local MCP server'));
    }
    const id = nextClientReqId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingClientReqs.delete(id);
        reject(new Error('Vault save request timed out'));
      }, timeoutMs);
      pendingClientReqs.set(id, { resolve, reject, timer });
      const subdir = payload.subdir !== undefined
        ? payload.subdir
        : normalizeVaultSubdir(config.mcpVaultSubdir).subdir;
      const sent = sendJson({
        type: 'vault_save',
        id,
        filename: payload.filename || 'article.md',
        content: payload.content || '',
        images: Array.isArray(payload.images) ? payload.images : [],
        imageDir: payload.imageDir || 'images',
        subdir,
        overwrite: Boolean(payload.overwrite),
      });
      if (!sent) {
        clearTimeout(timer);
        pendingClientReqs.delete(id);
        reject(new Error('Failed to send vault save request'));
      }
    });
  }

  return {
    start,
    stop,
    connect,
    disconnect,
    applyConfig,
    getStatus,
    handleRpc,
    saveToVault,
  };
}
