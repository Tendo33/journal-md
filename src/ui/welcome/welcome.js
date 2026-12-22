// 首次使用引导：安装后打开一次，也能从设置的「关于」里再打开
import { applyThemePreference, loadSettings, saveSettings } from '../../config/settings';
import { applyI18n, resolveLanguage, t } from '../../config/i18n';
import { renderWelcome } from '../../utils/welcome';

async function main() {
  const [settings, commands] = await Promise.all([loadSettings(), chrome.commands ? chrome.commands.getAll().catch(() => []) : []]);
  const lang = resolveLanguage(settings.language);
  applyThemePreference(settings.themePreference);
  applyI18n(document, lang);
  await renderWelcome({
    root: document.getElementById('guide'),
    lang,
    name: 'Journal to Markdown',
    icon: 'assets/icon.svg',
    example: { url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4302049/', desc: t(lang, 'guideExample') },
    shortcut: (commands.find((c) => c.name === 'export-markdown') || {}).shortcut || '',
    folderExample: 'Papers/Journals',
    load: loadSettings,
    save: saveSettings,
  });
}

main();
