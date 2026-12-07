// 系列统一 v3：设计系统来自 ui-v3.css（Linear / Raycast 质感），journal-md 使用青绿品牌色（[data-brand="journal"]，#0f766e）。
// 深浅色下品牌色的每一组搭配都要满足 WCAG AA（4.5:1）。
import fs from 'fs';
import path from 'path';

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const uiV3 = read('src/ui/shared/ui-v3.css');
const fab = read('src/content/fab.js');

function lum(hex) {
  const h = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const token = (block, name) => (block.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{3,6})\\b`, 'i')) || [])[1];

const lightRoot = uiV3.match(/:root\s*\{[\s\S]*?\n\}/)[0];
const darkRoot = uiV3.match(/\[data-theme="dark"\]\s*\{[\s\S]*?\n\}/)[0];
const lightBrand = uiV3.match(/\[data-brand="journal"\]\s*\{[\s\S]*?\n\}/)[0];
const darkBrand = uiV3.match(/\[data-theme="dark"\]\[data-brand="journal"\]\s*\{[\s\S]*?\n\}/)[0];

describe('teal brand on the shared ui-v3 tokens', () => {
  test('ui-v3.css is the shared v3 design system', () => {
    expect(uiV3).toContain('ui-v3.css — Linear / Raycast');
    expect(uiV3).toContain('[data-brand="journal"]');
  });

  test('light: brand #0f766e, white text, links on page background and surface', () => {
    expect(token(lightBrand, 'brand')).toBe('#0f766e');
    for (const t of ['brand', 'brand-hover', 'brand-press']) {
      expect(ratio(token(lightBrand, t), token(lightBrand, 'brand-on'))).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(token(lightBrand, 'brand-text'), token(lightRoot, 'bg'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token(lightBrand, 'brand-text'), token(lightRoot, 'surface'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token(lightBrand, 'focus'), token(lightRoot, 'bg'))).toBeGreaterThanOrEqual(3);
  });

  test('dark: teal with high-contrast dark text, links on dark page and surface', () => {
    for (const t of ['brand', 'brand-hover', 'brand-press']) {
      expect(ratio(token(darkBrand, t), token(darkBrand, 'brand-on'))).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(token(darkBrand, 'brand-text'), token(darkRoot, 'bg'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token(darkBrand, 'brand-text'), token(darkRoot, 'surface'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token(darkBrand, 'focus'), token(darkRoot, 'bg'))).toBeGreaterThanOrEqual(3);
    expect(uiV3).toMatch(/prefers-color-scheme:\s*dark[\s\S]*\[data-brand="journal"\][\s\S]*--brand:\s*#14b8a6/);
  });

  test('floating button uses the same brand values and keeps AA for its glyph', () => {
    const [fabLight, fabDark] = fab.split('@media (prefers-color-scheme: dark)');
    expect(token(fabLight, 'brand')).toBe(token(lightBrand, 'brand'));
    expect(token(fabDark, 'brand')).toBe(token(darkBrand, 'brand'));
    expect(ratio(token(fabLight, 'brand'), token(fabLight, 'brand-on'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token(fabDark, 'brand'), token(fabDark, 'brand-on'))).toBeGreaterThanOrEqual(4.5);
    expect(token(fabLight, 'focus')).toBe(token(lightBrand, 'focus'));
    expect(token(fabDark, 'focus')).toBe(token(darkBrand, 'focus'));
    expect(uiV3 + fab).not.toMatch(/#1d4e89|#4c8fd6/i);
  });
});
