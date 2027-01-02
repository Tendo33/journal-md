// 右键菜单和快捷键：让当前标签页的 content script 执行导出 / 复制。
// 标签页在安装前就打开、还没有 content script 时，用 scripting 注入一次再重试（activeTab + 已授权 host）。
import { ACTIONS, MSG } from '../utils/messages';
import { isSavePending } from '../utils/save-panel';
import { paintBadge } from '../utils/toolbar';
import { detectSite } from '../core/sites/registry';
import { showsPdf } from '../utils/open-pdf';

const BADGE_CLEAR_MS = 4000;

/**
 * content script 不在场（不支持的页面、页面还没加载完、扩展刚更新）时由后台在页面里显示一条提示：
 * 快捷键和右键菜单会带来 activeTab 授权，可以注入这个自包含的函数（不能引用外部变量）。样子和 utils/page-ui.js 的提示卡一致。
 */
export function pageNotice(text) {
  const id = 'journal-md-notice-host';
  document.getElementById(id)?.remove();
  const rgb = (getComputedStyle(document.body || document.documentElement).backgroundColor.match(/[\d.]+/g) || []).map(Number);
  const dark = rgb.length >= 3 && (rgb[3] ?? 1) > 0.5 && rgb[0] + rgb[1] + rgb[2] < 240;
  const host = document.createElement('div');
  host.id = id;
  const root = host.attachShadow({ mode: 'open' });
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.textContent = text;
  box.style.cssText = `position:fixed;right:16px;bottom:24px;z-index:2147483647;box-sizing:border-box;width:340px;max-width:calc(100vw - 24px);padding:14px 16px;border:1px solid ${dark ? '#3a3f45' : '#e2e4e6'};border-radius:14px;background:${dark ? '#1d2023' : '#fff'};color:${dark ? '#eceef0' : '#1c2024'};font:14px/1.6 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 30px rgb(0 0 0 / .16)`;
  root.append(box);
  (document.body || document.documentElement).appendChild(host);
  setTimeout(() => host.remove(), 10000);
}

export function createActionRunner({ tabs, scripting, action, timers = globalThis, log = () => {}, describeError = null, exportPdf = null }) {
  async function notice(tabId, error) {
    if (!describeError || !scripting || !scripting.executeScript) return;
    try {
      await scripting.executeScript({ target: { tabId }, func: pageNotice, args: [await describeError(error)] });
    } catch (e) {
      log(`notice failed: ${e && e.message}`); // chrome:// 等页面不能注入，只剩徽标
    }
  }

  function badge(tabId, state) {
    paintBadge(action, tabId, state);
    if (state && state !== 'running') timers.setTimeout(() => paintBadge(action, tabId), BADGE_CLEAR_MS);
  }

  async function send(tabId, message) {
    try {
      return await tabs.sendMessage(tabId, message);
    } catch (e) {
      // 没有接收方：注入后重试一次
      await scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      return tabs.sendMessage(tabId, message);
    }
  }

  /** 打开着的 PDF：那一页上没有提示卡，由后台存好，徽标说结果，没存成再说原因 */
  async function runPdf(tab) {
    badge(tab.id, 'running');
    const result = await exportPdf(tab).catch(() => null) || { ok: false, error: 'content_unreachable' };
    badge(tab.id, result.ok ? 'success' : isSavePending(result.error) ? '' : 'error');
    if (!result.ok && !isSavePending(result.error)) await notice(tab.id, result.error);
    return result;
  }

  /** @returns {Promise<object>} content script 的导出结果 */
  async function run(tab, actionName) {
    if (!tab || tab.id == null) return { ok: false, error: 'content_unreachable' };
    const det = detectSite(tab.url || '');
    if (exportPdf && actionName === ACTIONS.DOWNLOAD && !det.isArticle && /^https?:/.test(tab.url || '') && await showsPdf(tab.id, scripting)) return runPdf(tab);
    if (!det.supported) {
      badge(tab.id, 'error');
      const error = det.site ? 'site_planned' : 'unsupported_page';
      await notice(tab.id, error);
      return { ok: false, error };
    }
    badge(tab.id, 'running');
    let result;
    try {
      result = await send(tab.id, { type: MSG.EXPORT, action: actionName, toast: true });
    } catch (e) {
      log(`run ${actionName} failed: ${e && e.message}`);
      result = { ok: false, error: 'content_unreachable' };
    }
    const ok = result && result.ok;
    badge(tab.id, ok ? 'success' : isSavePending(result && result.error) ? '' : 'error');
    // content script 没回话：它自己的提示也没出来，由后台补一条（QA JM-M2-02：失败不能没有任何提示）
    if (!result || result.error === 'content_unreachable') await notice(tab.id, (result && result.error) || 'unknown');
    return result || { ok: false, error: 'unknown' };
  }

  /** 问选中的这段：问题在页面上挑，这里只把话带到 */
  async function askAbout(tab, text) {
    const got = await send(tab.id, { type: MSG.ASK_SELECTION, text }).catch((e) => { log(`ask failed: ${e && e.message}`); return null; });
    if (!got) await notice(tab.id, 'content_unreachable');
  }

  return { run, send, askAbout };
}
