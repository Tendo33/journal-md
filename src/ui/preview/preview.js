// 先看再存：弹窗里点「先看内容，挑章节」打开；正文向原来的文章页要，和「复制 Markdown」是同一份
import { applyThemePreference, loadSettings } from '../../config/settings';
import { applyI18n, resolveLanguage } from '../../config/i18n';
import { estimateMarkdownStats, formatTokenCount } from '../../core/export-options';
import { ACTIONS, MSG } from '../../utils/messages';
import { createNoteRenderer } from '../../utils/note-render';
import { previewSource, renderPreview } from '../../utils/preview-page';
import { describeResult } from '../../utils/result-text';
import { saveTarget, saveText, wantsImages } from '../../utils/save-panel';

async function main() {
  const settings = await loadSettings();
  const lang = resolveLanguage(settings.language);
  applyThemePreference(settings.themePreference);
  applyI18n(document, lang);
  let filename = '';
  async function ask(downloadImages) {
    const { id, query } = await previewSource();
    const got = await chrome.tabs.sendMessage(id, { type: MSG.EXPORT, action: ACTIONS.NONE, allowAbstract: query.has('abstract'), downloadImages }).catch(() => ({ ok: false, error: 'content_unreachable' }));
    if (!got || !got.ok) throw new Error(describeResult(got, lang).status);
    return got;
  }
  await renderPreview({
    root: document.getElementById('preview'),
    lang,
    icon: 'assets/icon.svg',
    render: createNoteRenderer(),
    countTokens: (text) => estimateMarkdownStats(text).estimatedTokens,
    formatTokens: formatTokenCount,
    async load() {
      const got = await ask(false);
      filename = got.filename;
      return { markdown: got.markdown, filename };
    },
    async target() {
      const [res, { obsidianVault, obsidianFolder }] = await Promise.all([chrome.runtime.sendMessage({ action: 'mcpGetStatus' }).catch(() => null), loadSettings()]);
      return { ...await saveTarget({ mcpStatus: res && res.status, obsidianVault }), vault: obsidianVault, folder: obsidianFolder };
    },
    async save(pick, kind, shown) {
      const { saveImages } = await loadSettings();
      // 图片在文章页里才下得到，所以要带图时再向它要一份
      const got = wantsImages(saveImages, { kind }) ? await ask(true) : { markdown: shown };
      const markdown = pick(got.markdown);
      const images = (got.images || []).filter((image) => markdown.includes(image.filename));
      const res = await chrome.runtime.sendMessage({ type: MSG.SAVE_NOTE, markdown, filename, images, target: kind });
      if (!res || !res.ok) throw Object.assign(new Error(), { code: res && res.error, folder: res && res.folder });
      return { path: res.filename, note: got.failedImages ? saveText(lang)('imagesFailed', { failed: got.failedImages }) : '' };
    },
  });
}

main();
