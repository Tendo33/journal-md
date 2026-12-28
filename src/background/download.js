// 下载适配层（思路移植自 arxiv-md pdf-parse-core/src/output/save.js，见 cross-browser-plan §1）：
// Chrome MV3 service worker 没有 URL.createObjectURL → data URL；Firefox 后台（event page）有 → blob URL。
// 文件名保留 Unicode，只在 filename.js 里去掉非法字符。
import { downloadFilename } from '../utils/blob-download';

export function canUseBlobUrl(env = globalThis) {
  return !!(env.URL && typeof env.URL.createObjectURL === 'function' && typeof env.Blob === 'function');
}

function utf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** @returns {{url:string, revoke:()=>void, kind:'blob'|'data'}} */
export function markdownDownloadUrl(markdown, env = globalThis) {
  if (canUseBlobUrl(env)) {
    const url = env.URL.createObjectURL(new env.Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
    return { url, kind: 'blob', revoke: () => { try { env.URL.revokeObjectURL(url); } catch (_) { /* noop */ } } };
  }
  return { url: `data:text/markdown;charset=utf-8;base64,${utf8Base64(markdown)}`, kind: 'data', revoke: () => {} };
}

function base64ToBlob(base64, mime, env = globalThis) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new env.Blob([bytes], { type: mime });
}

/** 二进制（content script 传来的 base64）：Firefox 后台转成 blob URL，Chrome SW 直接用 data URL */
export function binaryDownloadUrl(base64, mime, env = globalThis) {
  if (canUseBlobUrl(env)) {
    const url = env.URL.createObjectURL(base64ToBlob(base64, mime, env));
    return { url, kind: 'blob', revoke: () => { try { env.URL.revokeObjectURL(url); } catch (_) { /* noop */ } } };
  }
  return { url: `data:${mime};base64,${base64}`, kind: 'data', revoke: () => {} };
}

function save(downloads, runtime, setTimeoutFn, { url, revoke, kind }, filename) {
  return new Promise((resolve) => {
    try {
      downloads.download({ url, filename: downloadFilename(filename), saveAs: false, conflictAction: 'uniquify' }, (id) => {
        const err = runtime && runtime.lastError;
        if (kind === 'blob') setTimeoutFn(revoke, 60000);
        if (err || id === undefined) resolve({ ok: false, error: (err && err.message) || 'download_failed' });
        else resolve({ ok: true, id });
      });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

async function saveWithBlob(downloadBlob, blob, filename, viaApi, onWaiting) {
  const fallback = async () => {
    const started = await viaApi();
    if (!started.ok) throw new Error(started.error);
    return started.id;
  };
  try {
    const id = await downloadBlob(blob, filename, fallback, { onWaiting });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'download_failed', code: e && e.code };
  }
}

/** ZIP 下载（article.md + images/） */
export function downloadZip({ base64, filename }, { downloads = (typeof chrome !== 'undefined' ? chrome.downloads : null), env = globalThis, runtime = (typeof chrome !== 'undefined' ? chrome.runtime : null), setTimeoutFn = setTimeout, downloadBlob = null, onWaiting } = {}) {
  if (typeof base64 !== 'string' || !base64 || !/^[A-Za-z0-9+/]+=*$/.test(base64)) return Promise.resolve({ ok: false, error: 'empty' });
  const name = typeof filename === 'string' && /\.zip$/i.test(filename.trim()) ? filename.trim() : 'article.zip';
  const fallback = () => save(downloads, runtime, setTimeoutFn, binaryDownloadUrl(base64, 'application/zip', env), name);
  if (typeof downloadBlob === 'function' && typeof env.Blob === 'function') {
    return saveWithBlob(downloadBlob, base64ToBlob(base64, 'application/zip', env), name, fallback, onWaiting);
  }
  return fallback();
}

/**
 * @param {{markdown:string, filename:string}} payload
 * @param {{ downloads?:object, env?:object, runtime?:object, setTimeout?:Function, downloadBlob?:Function }} deps
 * @returns {Promise<{ok:boolean, id?:number, error?:string, code?:string}>}
 */
export function downloadMarkdown({ markdown, filename }, { downloads = (typeof chrome !== 'undefined' ? chrome.downloads : null), env = globalThis, runtime = (typeof chrome !== 'undefined' ? chrome.runtime : null), setTimeoutFn = setTimeout, downloadBlob = null, onWaiting } = {}) {
  if (typeof markdown !== 'string' || !markdown) return Promise.resolve({ ok: false, error: 'empty' });
  const name = typeof filename === 'string' && filename.trim() ? filename : 'article.md';
  const fallback = () => save(downloads, runtime, setTimeoutFn, markdownDownloadUrl(markdown, env), name);
  if (typeof downloadBlob === 'function' && typeof env.Blob === 'function') {
    return saveWithBlob(downloadBlob, new env.Blob([markdown], { type: 'text/markdown;charset=utf-8' }), name, fallback, onWaiting);
  }
  return fallback();
}
