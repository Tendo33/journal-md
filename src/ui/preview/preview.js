// 先看再存：弹窗里点「先看内容，挑章节」打开；正文向原来的文章页要，和「复制 Markdown」是同一份
import { applyThemePreference, loadSettings } from '../../config/settings';
import { applyI18n, resolveLanguage } from '../../config/i18n';
import { estimateMarkdownStats, formatTokenCount } from '../../core/export-options';
import { restoreRemoteImages } from '../../core/export/zip-plan';
import { ACTIONS, MSG } from '../../utils/messages';
import { createNoteRenderer } from '../../utils/note-render';
import { previewSource, renderPreview } from '../../utils/preview-page';
import { describeResult, fixFor, lacksText } from '../../utils/result-text';
import { saveTarget, saveText, wantsImages } from '../../utils/save-panel';

async function main() {
  const settings = await loadSettings();
  const lang = resolveLanguage(settings.language);
  applyThemePreference(settings.themePreference);
  applyI18n(document, lang);
  let page; // 第一次取到的结果；保存时只用这一份，不重新取文章：两次的来源可能不同，章节就对不上
  let tabId;
  async function ask(allowAbstract) {
    ({ id: tabId } = await previewSource());
    return chrome.tabs.sendMessage(tabId, { type: MSG.EXPORT, action: ACTIONS.NONE, planOnly: true, allowAbstract }).catch(() => ({ ok: false, error: 'content_unreachable' }));
  }
  await renderPreview({
    root: document.getElementById('preview'),
    lang,
    icon: 'assets/icon-128.png',
    kind: 'article',
    render: createNoteRenderer(),
    countTokens: (text) => estimateMarkdownStats(text).estimatedTokens,
    formatTokens: formatTokenCount,
    async load() {
      page = await ask(false);
      if (page && page.error === 'abstract_only') page = await ask(true);
      if (!page || !page.ok) throw new Error(describeResult(page, lang).status);
      const said = describeResult(page, lang).notes.join(' ');
      return { markdown: restoreRemoteImages(page.markdown, page.assets || []), filename: page.filename, ...(lacksText(page) ? { warning: said, fix: fixFor(page) } : { note: said }) };
    },
    async target() {
      const [res, { obsidianVault, obsidianFolder }] = await Promise.all([chrome.runtime.sendMessage({ action: 'mcpGetStatus' }).catch(() => null), loadSettings()]);
      return { ...await saveTarget({ mcpStatus: res && res.status, obsidianVault }), vault: obsidianVault, folder: obsidianFolder };
    },
    async save(pick, kind, shown) {
      const { saveImages } = await loadSettings();
      let note = { markdown: pick(shown), images: [] };
      if (wantsImages(saveImages, { kind }) && (page.assets || []).length) {
        await previewSource(); // 图片在文章页里才下得到
        const markdown = pick(page.markdown);
        note = await chrome.tabs.sendMessage(tabId, { type: MSG.COLLECT_IMAGES, markdown, assets: page.assets.filter((asset) => markdown.includes(asset.path)) }) || note;
      }
      const { markdown, images, failedImages } = note;
      const res = await chrome.runtime.sendMessage({ type: MSG.SAVE_NOTE, markdown, filename: page.filename, images, target: kind });
      if (!res || !res.ok) throw Object.assign(new Error(), { code: res && res.error, folder: res && res.folder });
      return { path: res.filename, note: failedImages ? saveText(lang)('imagesFailed', { failed: failedImages }) : '' };
    },
  });
}

main();
