// 前端打磨的回归检查：状态色、密码显隐、站点网格、文案、深色 token。
// series.css / ui-v2.css 三仓库字节相同，这里只读不改。
import fs from 'fs';
import path from 'path';
import en from '../src/_locales/en/messages.json';
import zh from '../src/_locales/zh_CN/messages.json';
import { SITES, SITE_STATUS } from '../src/core/sites/registry';

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const optionsJs = read('src/ui/options/options.js');
const optionsCss = read('src/ui/options/options.css');
const optionsHtml = read('src/ui/options/options.html');
const popupCss = read('src/ui/popup/popup.css');
const popupHtml = read('src/ui/popup/popup.html');
const popupJs = read('src/ui/popup/popup.js');
const pdfFast = read('src/content/pdf-fast.js');
const fab = read('src/content/fab.js');
const toast = read('src/content/toast.js');

const SITE_WORDS = ['PMC', 'Europe PMC', 'PubMed', 'Springer', 'Nature', 'Frontiers', 'MDPI', 'PLOS', 'eLife', 'Wiley', 'Cell Press', 'Oxford Academic', 'Taylor & Francis', 'ScienceDirect'];

function lum(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// 取 "--name: #rrggbb" 里的十六进制色
const token = (css, name) => { const i = css.indexOf(`--${name}: #`); return i < 0 ? undefined : css.slice(i + name.length + 4, i + name.length + 11); };

describe('options: status colours', () => {
  const used = new Set([...optionsJs.matchAll(/(?:pdfStatus|elsevierStatus)\([^;]*?,\s*'([a-z]+)'\)/g)].map((m) => m[1]));
  const styled = new Set([...optionsCss.matchAll(/\.pdf-status\[data-state='([a-z]+)'\]/g)].map((m) => m[1]));

  test('every data-state written by options.js has a rule in options.css', () => {
    expect(used.size).toBeGreaterThan(0);
    for (const s of used) expect(styled.has(s)).toBe(true);
  });

  test('the Elsevier key test reports ok / err (not the old done / failed)', () => {
    expect(optionsJs).toMatch(/optElsevierOk'\), 'ok'\)/);
    expect(optionsJs).not.toMatch(/'(done|failed)'\)/);
  });
});

describe('popup: Quick PDF status and Show in folder', () => {
  test('fast_done / fast_failed are coloured and active states get the spinner', () => {
    for (const s of ['fast_done', 'fast_failed', 'fast', 'checking', 'running']) expect(popupCss).toContain(`[data-state="${s}"]`);
    expect(popupCss).toContain('.pdf-status:is(');
  });

  test('pdf-fast.js returns the downloadId and the popup wires the Show in folder button', () => {
    expect(pdfFast).toMatch(/downloadId:\s*dl\.id/);
    expect(popupHtml).toContain('id="pdf-open"');
    expect(popupJs).toContain('chrome.downloads.show(downloadId)');
    expect(popupJs).toContain('setPdfOpen(r && r.ok ? r.downloadId : null)');
  });

  test('the PDF row is separated from the primary actions and labelled', () => {
    expect(popupCss).toMatch(/\.pdf-row\s*\{[^}]*border-top:\s*1px solid var\(--border\)/);
    expect(popupHtml).toContain('data-i18n="popupPdfSection"');
    expect(popupHtml).toContain('aria-labelledby="pdf-row-label"');
  });

  test('abstract_only notes are grouped', () => {
    expect(popupJs).toContain('note-group');
    expect(popupCss).toContain('.status .note-group');
  });
});

describe('options: controls', () => {
  test('both key inputs have a show / hide toggle with a fixed name and aria-pressed', () => {
    for (const id of ['pdfToken', 'elsevierKey']) {
      expect(optionsHtml).toContain(`data-secret-for="${id}"`);
    }
    expect(optionsHtml.match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(optionsHtml.match(/data-i18n-aria-label="optShowSecret"/g)).toHaveLength(2);
    expect(optionsJs).toContain("btn.setAttribute('aria-pressed', String(show))");
  });

  test('the Elsevier link has the same 24x24 hit target as the PDF key link', () => {
    expect(optionsCss).toMatch(/#pdfKeyLink,#elsevierKeyLink\{[^}]*min-height:24px;min-width:24px/);
  });

  test('the Saved chip is fixed inside the viewport', () => {
    expect(optionsCss).toMatch(/\.saved\s*\{[^}]*position:\s*fixed/);
    expect(optionsHtml).toContain('id="saved"');
    expect(optionsHtml).toContain('role="status"');
  });

  test('sites are two columns on desktop and one on narrow screens', () => {
    expect(optionsCss).toMatch(/\.sites\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    expect(optionsCss).toContain('@media (max-width:600px){.sites{grid-template-columns:minmax(0,1fr)}');
  });
});

describe('copy', () => {
  const supported = SITES.filter((s) => s.status === SITE_STATUS.SUPPORTED);

  test('the site word list covers every supported site', () => {
    expect(supported).toHaveLength(SITE_WORDS.length);
  });

  test.each([['en', en], ['zh_CN', zh]])('%s: err_unsupported_page names every supported site', (_name, messages) => {
    for (const w of SITE_WORDS) expect(messages.err_unsupported_page.message).toContain(w);
  });

  test.each([['en', en], ['zh_CN', zh]])('%s: optPrivacy mentions every outside service', (_name, messages) => {
    for (const w of ['Europe PMC', 'Unpaywall', 'bioRxiv', 'medRxiv', 'Elsevier']) expect(messages.optPrivacy.message).toContain(w);
  });

  test('new keys exist in both locales and the key sets match', () => {
    for (const k of ['popupPdfSection', 'optShowSecret']) {
      expect(en[k].message).toBeTruthy();
      expect(zh[k].message).toBeTruthy();
    }
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
  });
});

describe('dark overlay tokens follow the v3 series palette', () => {
  test.each([['fab.js', fab], ['toast.js', toast]])('%s', (_name, src) => {
    const dark = src.split('@media (prefers-color-scheme: dark)')[1];
    expect(token(dark, 'surface')).toBe('#14171f');
    expect(token(dark, 'border')).toBe('#272c3a');
    expect(ratio(token(dark, 'text'), token(dark, 'surface'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token(dark, 'text-2'), token(dark, 'surface'))).toBeGreaterThanOrEqual(4.5);
    expect(src).not.toMatch(/#1b1d22|#33373e/i);
  });
});
