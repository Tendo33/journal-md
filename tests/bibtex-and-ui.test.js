import { buildCitekey, renderBibtex } from '../src/core/render/bibtex';
import { buildFilename } from '../src/core/filename';
import { renderMarkdown } from '../src/core/render/markdown';
import { createArticle } from '../src/core/article-ir';
import { normalizeSettings, applyThemePreference } from '../src/config/settings';
import { loadRecentExports, recordRecentExport, clearRecentExports } from '../src/ui/shared/recent-exports';

describe('BibTeX generator, Zotero citekey, theme switcher, and recent exports', () => {
  const sampleMeta = {
    title: 'A Genomic Prediction Model for Yield',
    authors: [{ name: 'Wei Li' }, { name: 'Jane Doe' }],
    journal: 'Nature Genetics',
    year: 2025,
    volume: '57',
    issue: '4',
    pages: '101-112',
    doi: '10.1038/s41588-025-0001-x',
    pmid: '40000001',
    pmcid: 'PMC11000001',
    url: 'https://www.nature.com/articles/s41588-025-0001-x',
  };

  test('buildCitekey produces clean Zotero-style citekeys skipping stop words', () => {
    expect(buildCitekey(sampleMeta)).toBe('li2025genomic');
    expect(buildCitekey({ authors: [{ name: 'Vaswani, Ashish' }], year: 2017, title: 'Attention Is All You Need' })).toBe('vaswani2017attention');
    expect(buildCitekey({ pmcid: 'PMC7095418' })).toBe('pmc7095418');
  });

  test('renderBibtex formats standard @article entries and escapes special characters', () => {
    const bib = renderBibtex({ ...sampleMeta, title: 'A & B: 100% Fast_Model' });
    expect(bib).toContain('@article{li2025fast,');
    expect(bib).toContain('title = {A \\& B: 100\\% Fast\\_Model}');
    expect(bib).toContain('author = {Wei Li and Jane Doe}');
    expect(bib).toContain('journal = {Nature Genetics}');
    expect(bib).toContain('year = {2025}');
    expect(bib).toContain('volume = {57}');
    expect(bib).toContain('number = {4}');
    expect(bib).toContain('pages = {101-112}');
    expect(bib).toContain('doi = {10.1038/s41588-025-0001-x}');
  });

  test('{citekey} works inside filename templates', () => {
    expect(buildFilename(sampleMeta, '{citekey}-{title}')).toBe('li2025genomic-A Genomic Prediction Model for Yield.md');
  });

  test('renderMarkdown appends ## BibTeX section when appendBibtex is enabled', () => {
    const ir = createArticle({ sourceRoute: 'jats-europepmc', meta: sampleMeta });
    const withoutBib = renderMarkdown(ir, { appendBibtex: false });
    expect(withoutBib).not.toContain('## BibTeX');
    const withBib = renderMarkdown(ir, { appendBibtex: true });
    expect(withBib).toContain('## BibTeX\n\n```bibtex\n@article{li2025genomic,');
  });

  test('normalizeSettings and applyThemePreference handle theme and appendBibtex cleanly', () => {
    expect(normalizeSettings({ themePreference: 'dark', appendBibtex: true })).toMatchObject({
      themePreference: 'dark',
      appendBibtex: true,
    });
    expect(normalizeSettings({ themePreference: 'bogus' }).themePreference).toBe('auto');

    const attrs = new Map();
    const fakeDoc = {
      documentElement: {
        setAttribute: (k, v) => attrs.set(k, v),
        removeAttribute: (k) => attrs.delete(k),
      },
    };
    applyThemePreference('dark', fakeDoc);
    expect(attrs.get('data-theme')).toBe('dark');
    applyThemePreference('light', fakeDoc);
    expect(attrs.get('data-theme')).toBe('light');
    applyThemePreference('auto', fakeDoc);
    expect(attrs.has('data-theme')).toBe(false);
  });

  test('recent exports ring buffer deduplicates and caps at 3 items', async () => {
    const store = {};
    const area = {
      get: async (k) => ({ [k]: store[k] }),
      set: async (obj) => Object.assign(store, obj),
      remove: async (k) => { delete store[k]; },
    };
    await recordRecentExport({ title: 'P1', filename: 'p1.md', downloadId: 1 }, area);
    await recordRecentExport({ title: 'P2', filename: 'p2.md', downloadId: 2 }, area);
    await recordRecentExport({ title: 'P3', filename: 'p3.md', downloadId: 3 }, area);
    await recordRecentExport({ title: 'P4', filename: 'p4.md', downloadId: 4 }, area);
    const list = await loadRecentExports(area);
    expect(list).toHaveLength(3);
    expect(list.map((x) => x.filename)).toEqual(['p4.md', 'p3.md', 'p2.md']);
    await clearRecentExports(area);
    expect(await loadRecentExports(area)).toEqual([]);
  });
});
