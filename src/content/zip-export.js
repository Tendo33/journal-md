// ZIP 导出：article.md + images/（链接改成包内路径，思路同 arxiv-md 的 ZIP 输出）。
// 图片先在页面里按 CORS 请求；被 CORS 拦下、而图片在本扩展 host_permissions 里的站点上时（含 PLOS 图片存储、
// media.springernature.com 这两个不给 CORS 头的 CDN，安装时授予），再请后台代取。使用时不申请任何权限。
// 两条路都拿不到的图片（网络错误、CDN 拒绝、超时）照样生成 ZIP：保留原网址，并在结果里说明。
import { createZip } from '@pdf-core/output/zip.js';
import { restoreRemoteImages } from '../core/export/zip-plan';
import { MSG } from '../utils/messages';

export const IMAGE_TIMEOUT_MS = 15000;
export const IMAGE_BATCH_TIMEOUT_MS = 45000;
export const MAX_IMAGE_BYTES = 20 * 1000 * 1000;
// 消息通道有大小上限（Chrome 64 MiB，base64 再大 1/3）：总量超过就不再打包后面的图
export const MAX_ZIP_BYTES = 40 * 1000 * 1000;

export function base64FromBytes(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function bytesFromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** 页面里直接取（CORS）；不是图片（如 PMC 的防爬验证页）就算失败 */
export async function fetchImageInPage(url, { fetchImpl = globalThis.fetch, timeoutMs = IMAGE_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { mode: 'cors', credentials: 'omit', signal: controller.signal });
    const type = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
    if (!res.ok || !/^image\//i.test(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length && bytes.length <= MAX_IMAGE_BYTES ? bytes : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchImageViaBackground(url, sendMessage) {
  try {
    const r = await sendMessage({ type: MSG.FETCH_ASSET, url });
    return r && r.ok && r.base64 ? bytesFromBase64(r.base64) : null;
  } catch (_) {
    return null;
  }
}

/**
 * Collect article image assets as raw Uint8Array entries and restore remote URLs for any failed images.
 * Shared by ZIP export and the local MCP bridge (uncompressed image writing).
 */
export async function collectArticleImages(result, {
  fetchInPage = fetchImageInPage,
  sendMessage = (m) => chrome.runtime.sendMessage(m),
  concurrency = 4,
  batchTimeoutMs = IMAGE_BATCH_TIMEOUT_MS,
} = {}) {
  const assets = result.assets || [];
  const files = new Array(assets.length).fill(null);
  const urlCache = new Map();
  const batchDeadline = Date.now() + batchTimeoutMs;
  let total = 0;
  let next = 0;
  async function fetchOnce(u) {
    if (urlCache.has(u)) return urlCache.get(u);
    const p = (async () => {
      const remainingMs = batchDeadline - Date.now();
      if (remainingMs <= 0) return null;
      const inPage = fetchInPage === fetchImageInPage
        ? await fetchInPage(u, { timeoutMs: Math.max(1000, Math.min(IMAGE_TIMEOUT_MS, remainingMs)) })
        : await fetchInPage(u);
      return inPage || (Date.now() < batchDeadline ? await fetchImageViaBackground(u, sendMessage) : null);
    })();
    urlCache.set(u, p);
    return p;
  }
  async function worker() {
    while (next < assets.length) {
      const i = next++;
      if (Date.now() >= batchDeadline) continue;
      const { url, alts = [] } = assets[i];
      let bytes = null;
      // 先试页面上的地址，再试备选（PMC）；相同 URL 去重复用结果，总预算超时则保留原网址
      for (const u of [url, ...alts]) {
        if (Date.now() >= batchDeadline) break;
        bytes = await fetchOnce(u);
        if (bytes) break;
      }
      if (bytes && total + bytes.length <= MAX_ZIP_BYTES) {
        total += bytes.length;
        files[i] = bytes;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, assets.length) }, worker));
  const failed = assets.filter((_, i) => !files[i]);
  const markdown = restoreRemoteImages(result.markdown, failed);
  const collected = [];
  assets.forEach((a, i) => {
    if (files[i]) collected.push({ path: a.path, bytes: files[i] });
  });
  const failedHosts = [...new Set(failed.map((a) => { try { return new URL(a.url).hostname; } catch (_) { return ''; } }).filter(Boolean))];
  return { markdown, collected, packed: assets.length - failed.length, total: assets.length, failed, failedHosts };
}

/**
 * @param {{markdown:string, assets:{url:string,path:string}[]}} result exportArticle(format:'zip') 的结果
 * @returns {Promise<{bytes:Uint8Array, packed:number, total:number, failed:{url:string,path:string}[]}>}
 */
export async function buildArticleZip(result, opts = {}) {
  const { markdown, collected, packed, total, failed, failedHosts } = await collectArticleImages(result, opts);
  const entries = [{ name: 'article.md', data: markdown }];
  collected.forEach((item) => { entries.push({ name: item.path, data: item.bytes }); });
  return { bytes: createZip(entries), packed, total, failed, failedHosts };
}

export function zipFilename(mdFilename) {
  return String(mdFilename || 'article.md').replace(/\.md$/i, '') + '.zip';
}
