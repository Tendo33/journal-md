// PLOS 文章页的「Download XML」：302 到 PLOS 的存储桶，桶不发 CORS 头，页面里取不到，由后台凭安装时已有的主机权限代取。
// 只收 journals.plos.org 上单篇文章的 XML 地址，不带 Cookie，落点只能是 PLOS 或它的存储桶。
import { normalizeDoi } from '../core/ids';
import { R2_HOST } from '../core/zip-image-hosts';

export const PLOS_XML_TIMEOUT_MS = 12000;
const PLOS = 'journals.plos.org';

export function plosXmlUrl(url) {
  let u;
  try { u = new URL(url); } catch (_) { return ''; }
  const doi = normalizeDoi(u.searchParams.get('id') || '');
  if (u.origin !== `https://${PLOS}` || !/^\/[a-z]+\/article\/file$/.test(u.pathname) || !/^10\.1371\//.test(doi)) return '';
  return `${u.origin}${u.pathname}?id=${doi}&type=manuscript`;
}

/** @returns {Promise<{ok:true, xml:string} | {ok:false, reason:string, status?:number}>} */
export async function fetchPlosXml(url, { fetchImpl = globalThis.fetch, timeoutMs = PLOS_XML_TIMEOUT_MS } = {}) {
  const target = plosXmlUrl(url);
  if (!target) return { ok: false, reason: 'invalid_id' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(target, { credentials: 'omit', signal: controller.signal, headers: { Accept: 'application/xml' } });
    if (!res.ok) return { ok: false, reason: res.status === 404 ? 'not_available' : 'http', status: res.status };
    if (![PLOS, R2_HOST].includes(new URL(res.url).hostname)) return { ok: false, reason: 'http' };
    const xml = await res.text();
    return /<article[\s>]/.test(xml) ? { ok: true, xml } : { ok: false, reason: 'not_available' };
  } catch (_) {
    return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}
