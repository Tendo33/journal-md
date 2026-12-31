// 本页没有全文，但同一篇开在另一个标签页里、那边有：多半是在出版商页面登录好了。直接用那一页的，不用再走一遍。
import { MSG } from '../utils/messages';
import { detectSite } from '../core/sites/registry';

const ANSWER_MS = 1500; // 睡着的、卡住的标签页不等
const MOST = 12;

/**
 * @param {{ tabs: typeof chrome.tabs, answerMs?: number }} deps
 */
export function createOpenTabs({ tabs, answerMs = ANSWER_MS }) {
  const ask = (tabId) => {
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), answerMs); });
    return Promise.race([tabs.sendMessage(tabId, { type: MSG.INSPECT }).catch(() => null), late]).finally(() => clearTimeout(timer));
  };

  /** 地址里就写着别的 DOI 的不用问 */
  function mayBe(tab, doi) {
    const { isArticle, ids } = detectSite(tab.url || '');
    return isArticle && !tab.discarded && (!ids.doi || ids.doi.toLowerCase() === doi);
  }

  /** @returns {Promise<{ tabId: number, where: string }|null>} */
  async function find(doi, except) {
    const wanted = String(doi || '').toLowerCase();
    if (!wanted) return null;
    const all = await tabs.query({}).catch(() => []);
    const near = all.filter((tab) => tab.id !== except && mayBe(tab, wanted)).slice(0, MOST);
    const told = await Promise.all(near.map((tab) => ask(tab.id)));
    const at = told.findIndex((info) => info?.ok && info.routes?.dom && String(info.ids?.doi || '').toLowerCase() === wanted);
    return at < 0 ? null : { tabId: near[at].id, where: new URL(near[at].url).hostname.replace(/^www\./, '') };
  }

  /** 让那一页转出正文；没成就当没有，接着走别的路 */
  async function read({ doi, downloadImages, planOnly, options }, except) {
    const found = await find(doi, except);
    if (!found) return { ok: false };
    const result = await tabs.sendMessage(found.tabId, { type: MSG.EXPORT, action: 'none', allowAbstract: false, downloadImages: Boolean(downloadImages), planOnly: Boolean(planOnly), options }).catch(() => null);
    return result?.ok && !result.abstractOnly ? { ok: true, result, where: found.where } : { ok: false };
  }

  return { find, read };
}
