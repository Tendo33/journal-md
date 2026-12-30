// 交给第三方解析的 PDF：一行写清楚到哪一步，不占用、也不耽误上面的保存。
import { t } from '../../config/i18n';
import { MSG } from '../../utils/messages';
import { PDF_TASK_KEY } from '../../pdf/settings';
import { bindDiagnostics } from '../../utils/diagnostics';
import { h, icon } from '../../utils/ui-dom';
import { pdfStatusText } from '../shared/pdf-text';

export function createPdfRow({ lang, getTab, getPage, onResize }) {
  const root = h('section', { id: 'pdf-task', class: 'list', 'aria-label': t(lang, 'popupPdfSection'), hidden: true });
  let shown = null;
  let starting = false;
  let again = null; // 这次弹窗里发起的才能重试

  /** 解析这一页（默认）或别处免费版本的 PDF；进度由后台写进 storage 推过来 */
  async function start(pdf, meta, provider) {
    if (starting) return;
    starting = true;
    again = () => start(pdf, meta, provider);
    draw({ state: 'checking', provider });
    const { url: pageUrl } = getTab();
    const r = await chrome.runtime.sendMessage({ type: MSG.PDF_START, request: { pdfUrl: pdf.url, pageUrl, license: pdf.license || '', meta } }).catch(() => ({ ok: false, code: 'NETWORK' }));
    starting = false;
    if (r && r.ok) return;
    // 没开始就失败（另一个任务在跑、地址不对……）时后台没有登记，用返回的错误码
    const task = await stored();
    const code = (r && r.code) || 'PROVIDER_FAILED';
    // 这一页的解析本来就在跑：接着显示它的进度
    draw(task && (task.state === 'failed' || code === 'BUSY') ? task : { state: 'failed', errorCode: code, provider });
  }

  async function stored() {
    const task = (await chrome.storage.local.get(PDF_TASK_KEY))[PDF_TASK_KEY];
    return task && task.pageUrl === getTab().url ? task : null;
  }

  function diagnostics(task) {
    const button = h('button', { id: 'pdf-diagnostics', class: 'link link-quiet' });
    bindDiagnostics(button, () => lang, () => ({ app: 'journal-md', page: getPage().type, code: task.errorCode, route: 'pdf' }));
    return button;
  }

  function draw(task) {
    const text = task && pdfStatusText(lang, task);
    root.hidden = !text;
    if (!text || text === shown) return;
    shown = text;
    const failed = task.state === 'failed';
    const done = task.state === 'done';
    root.classList.toggle('is-done', done);
    root.replaceChildren(h('p', { class: 'task', role: 'status' },
      done || failed ? icon(done ? 'check' : 'alert', 15) : h('span', { class: 'spinner' }),
      h('span', { class: failed && 'bad', text }),
      failed && again && h('button', { id: 'pdf-again', class: 'link', text: t(lang, 'btnRetry'), onclick: again }),
      failed && diagnostics(task)));
    onResize();
  }

  return {
    root,
    start,
    /** 弹窗重新打开时，接着显示这一页上次的任务 */
    async open() {
      draw(await stored());
      chrome.storage.onChanged.addListener((changes, area) => {
        const task = area === 'local' && changes[PDF_TASK_KEY] && changes[PDF_TASK_KEY].newValue;
        if (task && task.pageUrl === getTab().url) draw(task);
      });
    },
  };
}
