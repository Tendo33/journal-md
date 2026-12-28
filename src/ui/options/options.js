// 设置页里期刊自己的部分：站点开关、免费版本、PDF 服务和出版商 Key。页面和通用选项在共用的 settings-app.js
import { applyThemePreference, DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../config/settings';
import { resolveLanguage, t as text } from '../../config/i18n';
import { loadPublisherKeys, savePublisherKeys } from '../../core/elsevier/client';
import { buildFrontMatter, DEFAULT_FILENAME_TEMPLATE, normalizeFilenameTemplate, renderFilename } from '../../core/export-options';
import { SITES, SITE_STATUS } from '../../core/sites/registry';
import { createPdfRegistry } from '../../pdf/providers';
import { loadPdfSettings, savePdfSettings } from '../../pdf/settings';
import { MSG } from '../../utils/messages';
import { startSettings } from '../../utils/settings-app';
import { h } from '../../utils/ui-dom';
import { pdfErrorText, providerLabel } from '../shared/pdf-text';

const SAMPLE = {
  title: 'Genomic prediction of egg weight in laying hens',
  year: 2025,
  journal: 'Genetics Selection Evolution',
  authors: [{ name: 'Wei Li' }],
  doi: '10.1186/s12711-025-00001-2',
  pmid: '40000001',
  pmcid: 'PMC11000001',
  license: 'CC-BY-4.0',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11000001/',
};
const pdfRegistry = createPdfRegistry();
const supported = SITES.filter((site) => site.status === SITE_STATUS.SUPPORTED);
const planned = SITES.filter((site) => site.status !== SITE_STATUS.SUPPORTED);

let settings;
let pdf;

/** 站点名和开关一行一个，关掉就不再从那里导出 */
function sites(t, say) {
  return h('ul', { class: 'grid' }, supported.map(({ id, name }) => {
    const box = h('input', {
      type: 'checkbox', role: 'switch', id: `site-${id}`,
      onchange: async () => { settings = await saveSettings({ sites: { [id]: box.checked } }); say(t('optSaved')); },
    });
    box.checked = settings.sites[id] !== false;
    return h('li', {}, h('label', { for: box.id, text: name }), box);
  }));
}

startSettings({
  brand: 'journal',
  icon: 'assets/icon-128.png',
  guide: 'welcome.html',
  about: { repo: 'https://github.com/Tendo33/journal-md', get privacy() { return text(resolveLanguage(settings.language), 'optPrivacy'); } },
  lang: async () => resolveLanguage((await loadSettings()).language),
  applyTheme: applyThemePreference,
  async values() {
    const [stored, storedPdf, keys] = await Promise.all([loadSettings(), loadPdfSettings(), loadPublisherKeys()]);
    settings = stored;
    pdf = storedPdf;
    return { ...stored, pdfProvider: pdf.provider, pdfToken: pdf.tokens[pdf.provider] || '', elsevierKey: keys.elsevier };
  },
  async save(patch) { settings = await saveSettings(patch); },
  filename: {
    vars: ['title', 'year', 'journal', 'author', 'firstAuthor', 'citekey', 'doi', 'pmid', 'pmcid', 'date'],
    presets: ['{title} ({year})', '{year}-{author}-{title}', '{citekey}-{title}', '{doi}-{title}', '{date}-{journal}-{title}'],
    fallback: DEFAULT_FILENAME_TEMPLATE,
    normalize: normalizeFilenameTemplate,
    render: (template) => renderFilename(template, SAMPLE),
  },
  frontMatter: ({ frontMatterStyle, customTags }) => buildFrontMatter(SAMPLE, {
    frontMatterStyle, customTags, sourceRoute: 'jats-europepmc', exported: '2026-12-06T14:00+08:00', savedAt: '2026-12-06T06:00:00.000Z',
  }).trim(),
  vaultExample: 'Papers/Journals',
  mcp: { port: 17391, example: 'Papers/Journal', send: (action, extra) => chrome.runtime.sendMessage({ action, ...extra }) },
  /** 保存去处留着；Key、配对密钥和记录存在别处，不受影响 */
  async reset() {
    const { saveImages, includeImages, obsidianVault, obsidianFolder } = settings;
    settings = await saveSettings({ ...DEFAULT_SETTINGS, saveImages, includeImages, obsidianVault, obsidianFolder });
  },
  own({ lang, say, outLink, redraw }) {
    const t = (key, subs) => text(lang, key, subs);
    const label = providerLabel(pdf.provider);
    return {
      page: {
        rows: [{ id: 'showFab', kind: 'switch', label: t('optShowFab'), desc: t('optShowFabHelp') }],
        groups: [{ title: t('optSectionSites'), lead: t('optSitesHelp'), node: h('div', {}, sites(t, say), planned.length > 0 && h('p', { class: 'note', text: t('optSitesPlanned', { sites: planned.map((x) => x.name).join(lang === 'zh' ? '、' : ', ') }) })) }],
      },
      pdf: {
        lead: t('optSubPdf'),
        groups: [
          { rows: [{ id: 'findOpenVersions', kind: 'switch', label: t('optFindOpenVersions'), desc: t('optFindOpenVersionsHelp') }] },
          { title: t('optSectionPdf'), lead: t('optPdfHelp'), rows: [
            {
              id: 'pdfProvider', kind: 'pick', label: t('optPdfProvider'),
              options: ['paddleocr', 'mineru'].map((id) => ({ value: id, title: providerLabel(id), tag: id === 'paddleocr' && t('optPdfDefault'), desc: t(`optPdfNote_${id}`) })),
              set: async (provider) => { pdf = await savePdfSettings({ provider }); },
              after: redraw,
            },
            {
              id: 'pdfToken', kind: 'secret', label: t('optPdfToken', { provider: label }), desc: t('optPdfTokenHelp'), testLabel: t('optPdfTest'), testing: t('optPdfTesting'), link: outLink(pdfRegistry.get(pdf.provider).keyUrl, t('optPdfGetToken')),
              set: async (key) => { pdf = await savePdfSettings({ tokens: { [pdf.provider]: key } }); },
              async test(token) {
                if (!token) return { ok: false, text: t('optPdfNeedToken') };
                const r = await chrome.runtime.sendMessage({ type: MSG.PDF_TEST, provider: pdf.provider, token }).catch(() => ({ ok: false, errorCode: 'NETWORK' }));
                return r && r.ok ? { ok: true, text: t('optPdfTestOk') } : { ok: false, text: pdfErrorText(lang, { ...(r || {}), provider: pdf.provider }) };
              },
            },
          ] },
          { title: t('optSectionPublisher'), lead: t('optPublisherHelp'), rows: [{
            id: 'elsevierKey', kind: 'secret', label: t('optElsevierKey'), desc: t('optElsevierKeyHelp'), testLabel: t('optPdfTest'), testing: t('optPdfTesting'), link: outLink('https://dev.elsevier.com/apikey/manage', t('optPdfGetToken')),
            set: (elsevier) => savePublisherKeys({ elsevier }),
            async test(key) {
              if (!key) return { ok: false, text: t('optElsevierNoKey') };
              await savePublisherKeys({ elsevier: key });
              const r = await chrome.runtime.sendMessage({ type: MSG.ELSEVIER_TEST, key }).catch(() => null);
              if (r && r.ok) return { ok: true, text: t('optElsevierOk') };
              const reason = `optElsevierErr_${(r && r.reason) || 'network'}`;
              return { ok: false, text: t(reason) === reason ? t('optElsevierErr_network') : t(reason) };
            },
          }] },
        ],
      },
      advanced: { rows: [{ id: 'preferJats', kind: 'switch', label: t('optPreferJats'), desc: t('optPreferJatsHelp') }] },
    };
  },
});
