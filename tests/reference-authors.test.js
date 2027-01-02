import { parseJats } from '@core/parsers/jats';

const name = (surname, given) => `<name><surname>${surname}</surname><given-names>${given}</given-names></name>`;
const refOf = (citation) => {
  const ir = parseJats(`<article><front><article-meta><title-group><article-title>T</article-title></title-group></article-meta></front><body><sec><title>Intro</title><p>Text.</p></sec></body><back><ref-list><ref id="r1">${citation}</ref></ref-list></back></article>`);
  return ir.refs[0].text.map((n) => n.v ?? (n.c || []).map((x) => x.v).join('')).join('');
};
const element = (people) => `<element-citation publication-type="journal"><person-group person-group-type="author">${people}</person-group><article-title>Title</article-title><source>J</source><year>2021</year></element-citation>`;

describe('authors in the reference list', () => {
  test('initials that are already initials stay whole; full given names are shortened', () => {
    expect(refOf(element([name('Jankowsky', 'JL'), name('Mongeau', 'J-MJ'), name('Smit', 'August B'), name('Roche', 'D. G.'), name('Élan', 'Éric')].join('\n'))))
      .toMatch(/^Jankowsky JL, Mongeau JMJ, Smit AB, Roche DG, Élan É\. Title\. J/);
  });

  test('up to 20 authors are named; a large collaboration, or a list the publisher cut, ends in et al', () => {
    const people = (n) => Array.from({ length: n }, (_, i) => name(`Name${i + 1}`, 'A')).join('');
    expect(refOf(element(people(20)))).toMatch(/Name19 A, Name20 A\. Title/);
    expect(refOf(element(people(900)))).toMatch(/Name20 A, et al\. Title/);
    expect(refOf(element(`${people(3)}<etal/>`))).toMatch(/^Name1 A, Name2 A, Name3 A, et al\. Title/);
  });

  test('white space between names does not end up before the comma; other white space stays', () => {
    const group = `<person-group person-group-type="author">${name('Goldway', 'N.')} ${name('Ablin', 'J.')} <etal/></person-group> (<year>2019</year>). Title.`;
    expect(refOf(`<mixed-citation>${group}</mixed-citation>`)).toBe('Goldway N., Ablin J., et al. (2019). Title.');
    expect(refOf(`<mixed-citation><person-group>${name('Goldway', 'N.')} and ${name('Ablin', 'J.')} <role>eds</role></person-group> Title.</mixed-citation>`)).toBe('Goldway N. and Ablin J. eds Title.');
  });
});

