// 右键菜单 / 快捷键 / 悬浮按钮触发时的页内提示（shadow DOM，不受页面样式影响）。
// 系列统一（2026-10-30）：样式和位置同 zhihu-md a5957b4 悬浮球的提示气泡——12px/18px 500、内边距 6/10、圆角 6、
// 90% 不透明表面 + 1px 边框 + 背景模糊、0 4px 12px rgba(0,0,0,.06)；有悬浮按钮时贴在按钮左侧 16px、和按钮垂直居中，
// 没有按钮时在悬浮球的位置（右 24 / 下 24）。失败用 role=alert（审计 §4.2）。
import { t } from '../config/i18n';

const HOST_ID = 'journal-md-toast-host';
const HIDE_MS = 6000;

const STYLE = `
:host { all: initial; }
.toast { --surface: #ffffff; --text: #0f172a; --text-2: #475569; --border: #e4e6ec; --success: #0d7a3e; --danger: #b91c1c;
  --focus: #0f766e; --state-hover: rgba(15, 23, 42, 0.05);
  position: fixed; right: 24px; bottom: 24px; z-index: 2147483647; max-width: min(280px, calc(100vw - 48px));
  box-sizing: border-box; display: flex; gap: 4px; align-items: flex-start; padding: 6px 4px 6px 10px; border-radius: 8px;
  font: 500 12px/18px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  background: color-mix(in oklab, var(--surface) 92%, transparent); color: var(--text); border: 1px solid var(--border);
  box-shadow: 0 8px 24px -6px rgba(15, 23, 42, .12), 0 2px 6px -2px rgba(15, 23, 42, .05); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  animation: jmd-toast-in 210ms cubic-bezier(0.34, 1.32, 0.64, 1);
  transition: opacity 150ms cubic-bezier(0.4, 0, 1, 1), transform 150ms cubic-bezier(0.4, 0, 1, 1); }
/* 贴在悬浮按钮左边：按钮右 24 + 宽 44 + 间距 16；垂直中线对齐按钮中心（--fab-bottom + 22px） */
.toast[data-beside] { right: 84px; bottom: calc(var(--fab-bottom, 24px) + 22px); transform: translateY(50%); max-width: min(280px, calc(100vw - 96px)); animation-name: jmd-toast-beside-in; }
.toast.is-leaving { opacity: 0; transform: translateY(6px) scale(0.96); pointer-events: none; }
.toast[data-beside].is-leaving { opacity: 0; transform: translateY(50%) translateX(6px) scale(0.96); pointer-events: none; }
.toast[data-kind="error"] { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 40%, var(--border)); }
.msg { flex: 1; min-width: 0; overflow-wrap: anywhere; padding: 3px 0; }
button { all: unset; box-sizing: border-box; cursor: pointer; width: 24px; height: 24px; display: inline-grid; place-items: center;
  border-radius: 6px; color: var(--text-2); flex: none; font-size: 14px; line-height: 1; transition: background-color 130ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.34, 1.45, 0.64, 1); }
button:hover { background: var(--state-hover); color: var(--text); }
button:active { transform: scale(0.92); transition-duration: 75ms; }
button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
@keyframes jmd-toast-in { from { opacity: 0; transform: translateY(8px) scale(0.96); } to { opacity: 1; transform: none; } }
@keyframes jmd-toast-beside-in { from { opacity: 0; transform: translateY(50%) translateX(8px) scale(0.96); } to { opacity: 1; transform: translateY(50%); } }
@media (prefers-color-scheme: dark) {
  .toast { --surface: #14171f; --text: #f1f5f9; --text-2: #9aa4b6; --border: #272c3a; --success: #4ade80; --danger: #f87171;
    --focus: #5eead4; --state-hover: rgba(255, 255, 255, 0.06); box-shadow: 0 10px 28px -8px rgba(0, 0, 0, .65); }
}
@media (prefers-reduced-motion: reduce) { .toast { animation: none; transition: opacity 110ms ease; } .toast.is-leaving, .toast[data-beside].is-leaving { transform: none; } .toast[data-beside].is-leaving { transform: translateY(50%); } button:active { transform: none; } }
`;

let hideTimer = null;
let leaveTimer = null;

function dismissToast(host, box) {
  clearTimeout(hideTimer);
  clearTimeout(leaveTimer);
  if (!host || !host.isConnected) return;
  if (!box) { host.remove(); return; }
  // Cancel any still-running entrance keyframe so exit transition takes over immediately
  box.style.animation = 'none';
  void box.offsetWidth;
  const closeBtn = box.querySelector('button');
  if (closeBtn) {
    closeBtn.disabled = true;
    closeBtn.tabIndex = -1;
  }
  box.classList.add('is-leaving');
  leaveTimer = setTimeout(() => host.remove(), 160);
}

/**
 * @param {{lang?:'en'|'zh', closeLabel?:string, beside?:number|null}} opts
 *   lang：设置里的界面语言（关闭按钮的读屏名称用它，不再默认英文）；beside：悬浮按钮的 bottom（px），给了就贴在按钮左边
 */
export function showToast(message, kind = 'info', { lang = 'en', closeLabel, beside = null } = {}) {
  let host = document.getElementById(HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = HOST_ID;
    const root = host.attachShadow({ mode: 'open' });
    // 不用 innerHTML（AMO web-ext lint 警告，审查 N-8）
    const style = document.createElement('style');
    style.textContent = STYLE;
    const box = document.createElement('div');
    box.className = 'toast';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    const msg = document.createElement('span');
    msg.className = 'msg';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.addEventListener('click', () => dismissToast(host, box));
    box.append(msg, close);
    root.append(style, box);
    (document.body || document.documentElement).appendChild(host);
  }
  const root = host.shadowRoot;
  const box = root.querySelector('.toast');
  const msg = root.querySelector('.msg');
  const closeBtn = root.querySelector('button');
  clearTimeout(leaveTimer);
  box.classList.remove('is-leaving');
  box.style.animation = '';
  if (closeBtn) {
    closeBtn.disabled = false;
    closeBtn.removeAttribute('tabindex');
    closeBtn.setAttribute('aria-label', closeLabel || t(lang, 'btnClose'));
  }
  box.dataset.kind = kind;
  box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  box.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
  if (typeof beside === 'number') {
    box.dataset.beside = '';
    box.style.setProperty('--fab-bottom', `${beside}px`);
  } else {
    delete box.dataset.beside;
    box.style.removeProperty('--fab-bottom');
  }
  // 同一句话再次出现也要能被读屏播报：先清空，下一帧再写
  msg.textContent = '';
  requestAnimationFrame(() => { msg.textContent = message; });
  clearTimeout(hideTimer);
  if (kind !== 'working') hideTimer = setTimeout(() => dismissToast(host, box), HIDE_MS);
}
