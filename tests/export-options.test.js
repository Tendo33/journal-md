import {
  DEFAULT_FILENAME_TEMPLATE,
  buildFrontMatter,
  normalizeFilenameTemplate,
  normalizeFrontMatterStyle,
  parseCustomTags,
  renderFilename,
} from '@core/export-options';
import { createArticle, text, paragraph } from '@core/article-ir';
import { renderMarkdown } from '@core/render/markdown';

const SAMPLE_META = {
  title: 'Genomic prediction: egg weight/yield',
  authors: [{ name: 'Wei Li' }, { name: 'Jane Doe' }],
  journal: 'Genetics Selection Evolution',
  year: 2025,
  doi: '10.1186/s12711-025-00001-2',
  pmid: '40000001',
  pmcid: 'PMC11000001',
  license: 'CC-BY-4.0',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11000001/',
  date: '2026-12-06',
};

describe('export-options: filename template', () => {
  test('validation rejects path separators and overly long templates', () => {
    expect(normalizeFilenameTemplate('')).toEqual({ template: DEFAULT_FILENAME_TEMPLATE, error: '' });
    expect(normalizeFilenameTemplate('dir/file').error).toBe('slash');
    expect(normalizeFilenameTemplate('dir\\file').error).toBe('slash');
    expect(normalizeFilenameTemplate('a'.repeat(121)).error).toBe('too_long');
    expect(normalizeFilenameTemplate('{date}-{author}-{title}')).toEqual({
      template: '{date}-{author}-{title}',
      error: '',
    });
  });

  test('renders {title}, {doi}, {author}, {journal}, {date}, {year} cleanly without double .md', () => {
    expect(renderFilename('{title} ({year})', SAMPLE_META))
      .toBe('Genomic prediction egg weight yield (2025).md');
    expect(renderFilename('{date}-{author}-{doi}', SAMPLE_META))
      .toBe('2026-12-06-Wei Li-10.1186_s12711-025-00001-2.md');
    expect(renderFilename('{journal} - {title}.md', SAMPLE_META))
      .toBe('Genetics Selection Evolution - Genomic prediction egg weight yield.md');
    expect(renderFilename('{author}-{title}', { title: '鸡的基因组选择', author: '张三' }))
      .toBe('张三-鸡的基因组选择.md');
  });
});

describe('export-options: tags & Front Matter (Standard vs Obsidian)', () => {
  test('parseCustomTags deduplicates, trims #, splits commas and newlines', () => {
    expect(parseCustomTags('#genomics, reading，AI, genomics\n deep learning '))
      .toEqual(['genomics', 'reading', 'AI', 'deep-learning']);
  });

  test('normalizeFrontMatterStyle defaults to standard', () => {
    expect(normalizeFrontMatterStyle('obsidian')).toBe('obsidian');
    expect(normalizeFrontMatterStyle('standard')).toBe('standard');
    expect(normalizeFrontMatterStyle('other')).toBe('standard');
  });

  test('Standard Front Matter stays backward compatible and appends optional customTags', () => {
    const base = buildFrontMatter(SAMPLE_META, {
      frontMatterStyle: 'standard',
      sourceRoute: 'jats-europepmc',
      exported: '2026-12-06T14:00+08:00',
    });
    expect(base).toContain('tags: [paper]');
    expect(base).not.toContain('source: "journal"');
    expect(base).not.toContain('saved_at:');
    expect(base).not.toContain('aliases:');

    const withTags = buildFrontMatter(SAMPLE_META, {
      frontMatterStyle: 'standard',
      customTags: 'genomics, reading',
      sourceRoute: 'jats-europepmc',
      exported: '2026-12-06T14:00+08:00',
    });
    expect(withTags).toContain('tags: [paper, genomics, reading]');
  });

  test('Obsidian Front Matter emits source, saved_at, YAML list tags, and aliases', () => {
    const obs = buildFrontMatter(SAMPLE_META, {
      frontMatterStyle: 'obsidian',
      customTags: 'genomics, #GWAS',
      sourceRoute: 'jats-europepmc',
      exported: '2026-12-06T14:00+08:00',
      savedAt: '2026-12-06T06:00:00.000Z',
    });
    expect(obs).toContain('source: "journal"');
    expect(obs).toContain('saved_at: "2026-12-06T06:00:00.000Z"');
    expect(obs).toContain('tags:\n  - "paper"\n  - "journal"\n  - "genomics"\n  - "GWAS"');
    expect(obs).toContain('aliases:\n  - "Genomic prediction: egg weight/yield"');
  });

  test('renderMarkdown passes frontMatterStyle and customTags cleanly', () => {
    const ir = createArticle({
      sourceRoute: 'jats-europepmc',
      meta: SAMPLE_META,
      abstract: [{ title: null, blocks: [paragraph([text('Short abstract.')])], children: [] }],
    });
    const md = renderMarkdown(ir, {
      exported: '2026-12-06T14:00+08:00',
      frontMatterStyle: 'obsidian',
      customTags: 'poultry',
      savedAt: '2026-12-06T06:00:00.000Z',
    });
    expect(md).toContain('source: "journal"');
    expect(md).toContain('  - "poultry"');
    expect(md).toContain('## Abstract\n\nShort abstract.');
  });
});
