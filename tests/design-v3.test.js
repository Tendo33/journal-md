/**
 * v3 Design System verification (Linear / Raycast refined utility aesthetic).
 * Mathematically verifies WCAG AA contrast (>= 4.5:1 text, >= 3:1 controls) for both Light & Dark
 * under [data-brand="journal"], checks v3 layout structure for Popup & 2-column Options,
 * and checks MCP UI hooks & overlay dark-mode contrast.
 */
import fs from 'fs';
import path from 'path';

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const ui = read('src/ui/shared/ui-v3.css');
const popHtml = read('src/ui/popup/popup.html');
const popCss = read('src/ui/popup/popup.css');
const optHtml = read('src/ui/options/options.html');
const optCss = read('src/ui/options/options.css');
const fab = read('src/content/fab.js');
const toast = read('src/content/toast.js');

function lum(hex) {
  const h = hex.length === 4
    ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex;
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

function parseBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`);
  const match = css.match(re);
  if (!match) return {};
  const out = {};
  for (const m of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

function resolveColor(tokenName, tokens, depth = 0) {
  if (depth > 8) return tokenName;
  const val = tokenName.startsWith('--') ? tokens[tokenName] : tokenName;
  if (!val) return '';
  const varMatch = val.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (varMatch) return resolveColor(varMatch[1], tokens, depth + 1);
  return val;
}

describe('v3 design system: stylesheet wiring & layout structure', () => {
  test('popup.html and options.html link ui-v3.css cleanly without legacy v2 stylesheets', () => {
    expect(popHtml).toContain('href="ui-v3.css"');
    expect(popHtml).not.toMatch(/ui-v2\.css|tokens\.css|series\.css/);
    expect(optHtml).toContain('href="ui-v3.css"');
    expect(optHtml).not.toMatch(/ui-v2\.css|tokens\.css|series\.css/);
  });

  test('popup v3 includes live MCP status pill and preserves all functional IDs', () => {
    expect(popHtml).toContain('id="mcp-pill"');
    expect(popCss).toContain('.mcp-pill[data-state="connected"]');
    expect(popCss).toContain('.mcp-pill[data-state="connecting"]');
    expect(popCss).toContain('.mcp-pill[data-state="error"]');
    for (const id of ['settings', 'ctx', 'platform', 'ctx-title', 'export', 'copy', 'vault', 'pdf-row', 'pdf-fast', 'pdf', 'pdf-open', 'status', 'shortcut-kbd']) {
      expect(popHtml).toContain(`id="${id}"`);
    }
  });

  test('options v3 implements 2-column Linear/Raycast sidebar workspace with tabs and live previews', () => {
    expect(optHtml).toContain('class="opt-sidebar"');
    expect(optCss).toMatch(/grid-template-columns:\s*236px 1fr/);
    for (const tab of ['save', 'format', 'page', 'pdf', 'advanced', 'about']) {
      expect(optHtml).toContain(`data-tab="${tab}"`);
      expect(optHtml).toContain(`data-panel="${tab}"`);
    }
    expect(optHtml).toContain('id="filename-preview"');
    expect(optHtml).toContain('id="frontmatter-preview"');
    expect(optHtml).toContain('id="mcp-config-json"');
    expect(optHtml).toContain('id="mcp-status-banner"');
    expect(optHtml).toContain('id="mcpVaultSubdir"');
    expect(optHtml).toContain('role="tabpanel"');
    expect(optHtml).toContain('aria-controls="panel-advanced"');
    expect(optHtml).toContain('value="17391"');
  });
});

describe('v3 design system: WCAG AA contrast mathematically verified for Journal teal brand', () => {
  const light = { ...parseBlock(ui, ':root'), ...parseBlock(ui, '[data-brand="journal"]') };
  const dark = {
    ...light,
    ...parseBlock(ui, '[data-theme="dark"]'),
    ...parseBlock(ui, '[data-theme="dark"][data-brand="journal"]'),
  };

  const textPairs = [
    ['--text', '--surface'],
    ['--text-2', '--surface'],
    ['--text', '--surface-2'],
    ['--text-2', '--surface-2'],
    ['--brand-on', '--brand'],
    ['--brand-on', '--brand-hover'],
    ['--brand-on', '--brand-press'],
    ['--brand-text', '--bg'],
    ['--brand-text', '--surface'],
    ['--brand-text', '--surface-2'],
    ['--success', '--success-bg'],
    ['--warning', '--warning-bg'],
    ['--danger', '--danger-bg'],
    ['--info', '--info-bg'],
  ];

  test.each([['light', light], ['dark', dark]])('%s theme meets WCAG AA (>= 4.5:1 text, >= 3.0:1 UI controls)', (_mode, tokens) => {
    for (const [fg, bg] of textPairs) {
      const cFg = resolveColor(fg, tokens);
      const cBg = resolveColor(bg, tokens);
      expect(cFg).toMatch(/^#[0-9a-f]{3,6}$/i);
      expect(cBg).toMatch(/^#[0-9a-f]{3,6}$/i);
      expect(ratio(cFg, cBg)).toBeGreaterThanOrEqual(4.5);
    }
    // Switch off track non-text contrast >= 3:1 against surface
    const swRatio = ratio(resolveColor('--text-disabled', tokens), resolveColor('--surface', tokens));
    expect(swRatio).toBeGreaterThanOrEqual(3.0);
    // Focus ring contrast >= 3:1 against bg
    const focusRatio = ratio(resolveColor('--focus', tokens), resolveColor('--bg', tokens));
    expect(focusRatio).toBeGreaterThanOrEqual(3.0);
  });

  test('fab.js and toast.js overlays meet WCAG AA in light & dark modes', () => {
    const pickHex = (chunk, name) => (chunk.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{3,6})\\b`, 'i')) || [])[1];
    for (const src of [fab, toast]) {
      const [lightPart, darkPart] = src.split('@media (prefers-color-scheme: dark)');
      expect(ratio(pickHex(lightPart, 'text'), pickHex(lightPart, 'surface'))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(pickHex(lightPart, 'text-2'), pickHex(lightPart, 'surface'))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(pickHex(darkPart, 'text'), pickHex(darkPart, 'surface'))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(pickHex(darkPart, 'text-2'), pickHex(darkPart, 'surface'))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
