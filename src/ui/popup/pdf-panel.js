// L3 PDF 解析面板（弹窗侧）：本地文字层快速解析与第三方 PDF 后端状态/触发控制。
import { t } from '../../config/i18n';
import { MSG } from '../../utils/messages';
import { loadPdfSettings, pdfReady, PDF_TASK_KEY } from '../../pdf/settings';
import { pdfStatusText, providerLabel } from '../shared/pdf-text';

export function createPopupPdfPanel({ $, show, getLang, getTab, getPageInfo, setFailure, setStartedAt }) {
  let pdfSettings = null;
  let listenerBound = false;

  function setStatus(task) {
    const el = $('pdf-status');
    el.dataset.state = (task && task.state) || '';
    el.textContent = '';
    const text = task && pdfStatusText(getLang(), task);
    const failed = task && (task.state === 'failed' || task.state === 'fast_failed');
    setFailure(failed ? task.errorCode || task.error : null, { route: task && task.state === 'fast_failed' ? 'pdf-fast' : 'pdf' });
    if (text) requestAnimationFrame(() => { el.textContent = text; });
  }

  /** 快速解析保存后：和导出一样给「在文件夹中显示」（downloadId 由 pdf-fast.js 带回） */
  function setOpen(downloadId) {
    const b = $('pdf-open');
    const can = downloadId != null && !!chrome.downloads && !!chrome.downloads.show;
    b.onclick = can ? () => chrome.downloads.show(downloadId) : null;
    b.hidden = !can;
  }

  async function setup() {
    const tab = getTab();
    const pageInfo = getPageInfo();
    const lang = getLang();
    pdfSettings = await loadPdfSettings();
    const pdf = pageInfo && pageInfo.pdf;
    // 快速解析（文字层）不需要 Key：本页有 PDF 就显示
    if (pdf && pdf.url) {
      $('pdf-fast').hidden = false;
      show('pdf-row', true);
    }
    if (!pdfReady(pdfSettings)) { $('pdf').hidden = true; return; }
    const name = providerLabel(pdfSettings.provider);
    $('pdf').textContent = t(lang, 'pdfButton', { provider: name });
    $('pdf').title = t(lang, 'pdfButtonTitle', { provider: name });
    // 本页没有 PDF 时不显示按钮；解析别处免费版本的 PDF 时只显示状态行
    $('pdf').hidden = !(pdf && pdf.url);
    // 弹窗重新打开时显示这一页上次任务的状态
    const got = await chrome.storage.local.get(PDF_TASK_KEY);
    const task = got && got[PDF_TASK_KEY];
    show('pdf-row', !$('pdf').hidden || !$('pdf-fast').hidden || !!(task && task.pageUrl === tab.url));
    if (task && task.pageUrl === tab.url) setStatus(task);
    if (!listenerBound) {
      listenerBound = true;
      chrome.storage.onChanged.addListener((changes, area) => {
        const curTab = getTab();
        if (area === 'local' && changes[PDF_TASK_KEY] && changes[PDF_TASK_KEY].newValue && curTab && changes[PDF_TASK_KEY].newValue.pageUrl === curTab.url) {
          setStatus(changes[PDF_TASK_KEY].newValue);
        }
      });
    }
  }

  /** 快速解析：把 pdf-fast.js 注入文章页，在页面里下载 PDF、读文字层、保存 Markdown（不经过第三方） */
  async function startFastPdf() {
    if ($('pdf-fast').getAttribute('aria-disabled') === 'true') return;
    const tab = getTab();
    const pageInfo = getPageInfo();
    $('pdf-fast').setAttribute('aria-disabled', 'true');
    setOpen(null);
    setStartedAt(Date.now());
    setStatus({ state: 'fast' });
    let r;
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['pdf-fast.js'] });
      r = await chrome.tabs.sendMessage(tab.id, { type: MSG.PDF_FAST, pdfUrl: pageInfo.pdf.url, meta: pageInfo.meta });
    } catch (_) {
      r = { ok: false, error: 'content_unreachable' };
    }
    $('pdf-fast').removeAttribute('aria-disabled');
    setStatus(r && r.ok ? { state: 'fast_done', ...r } : { state: 'fast_failed', error: (r && r.error) || 'pdf_parse', folder: r && r.folder });
    setOpen(r && r.ok ? r.downloadId : null);
  }

  /** pdfUrl：别处免费版本的 PDF（默认解析本页的 PDF） */
  async function startPdf(pdfUrl) {
    if ($('pdf').getAttribute('aria-disabled') === 'true') return;
    const tab = getTab();
    const pageInfo = getPageInfo();
    const pdf = typeof pdfUrl === 'string' ? { url: pdfUrl, license: '' } : pageInfo.pdf;
    const provider = pdfSettings ? pdfSettings.provider : '';
    show('pdf-row', true);
    $('pdf').setAttribute('aria-disabled', 'true');
    setOpen(null);
    setStartedAt(Date.now());
    setStatus({ state: 'checking', provider });
    let r;
    try {
      r = await chrome.runtime.sendMessage({
        type: MSG.PDF_START,
        request: { pdfUrl: pdf.url, pageUrl: tab.url, license: pdf.license, meta: pageInfo.meta },
      });
    } catch (_) {
      r = { ok: false, code: 'NETWORK' };
    }
    $('pdf').removeAttribute('aria-disabled');
    if (r && r.ok) return;
    // 任务过程中的状态由 storage 变化推送；最后再读一次，没开始就失败（另一个任务在跑、地址不对……）时用返回的错误码
    const got = await chrome.storage.local.get(PDF_TASK_KEY);
    const task = got && got[PDF_TASK_KEY];
    if (task && task.pageUrl === tab.url && task.state === 'failed') setStatus(task);
    else setStatus({ state: 'failed', errorCode: (r && r.code) || 'PROVIDER_FAILED', provider });
  }

  function onPdfClick() {
    if ($('pdf').getAttribute('aria-disabled') === 'true') return;
    startPdf();
  }

  function getReadyProvider() {
    return pdfSettings && pdfReady(pdfSettings) ? pdfSettings.provider : '';
  }

  return { setup, startFastPdf, startPdf, onPdfClick, getReadyProvider };
}
