/** @jest-environment jsdom */
/** What Chrome would leave out or draw as plain italics: letters of other alphabets, labelled arrows, the arrow of a vector */
import { createNoteRenderer } from '../src/utils/note-render';
import { inAlphabet } from '../src/utils/formula-glyphs';

const draw = (tex) => {
  const box = document.createElement('div');
  box.append(createNoteRenderer(window)(`So $${tex}$ holds.`));
  box.querySelectorAll('annotation').forEach((source) => source.remove());
  return box;
};
const shown = (tex) => Array.from(draw(tex).querySelectorAll('math'), (math) => math.textContent).join('');

test('letters come in the alphabet the paper uses', () => {
  expect(shown('\\mathcal{C}\\mathcal{L}\\mathbb{R}\\mathbf{P}\\mathfrak{g}\\mathsf{G}')).toBe('𝒞ℒℝ𝐏𝔤𝖦');
  expect(shown('\\boldsymbol{\\mu}')).toBe('𝝁');
  expect(shown('\\mathbf{12}')).toBe('𝟏𝟐');
  expect(shown('x\\mathrm{GL}')).toBe('xGL');
});

test('a character an alphabet does not have stays', () => {
  expect(inAlphabet('a+β', 'script')).toBe('𝒶+β');
  expect(inAlphabet('h', 'italic')).toBe('ℎ');
  expect(inAlphabet('C', 'normal')).toBe('C');
});

test('bold words inside a formula stay words', () => {
  expect(shown('\\textbf{if so}').replace(/\s/g, ' ')).toBe('if so');
});

test('an arrow with a label is drawn', () => {
  const box = draw('A_{0}\\stackrel{{\\scriptstyle d_{0}}}{{\\longrightarrow}}A_{1}');
  expect(box.querySelector('mo *')).toBeNull();
  const over = box.querySelector('mover');
  expect(over.firstElementChild.textContent).toBe('⟶');
  expect(over.lastElementChild.textContent).toBe('d0');
  expect(draw('X\\overset{d}{=}Y').querySelector('mover').firstElementChild.outerHTML).not.toMatch(/space="0em"/);
});

test('the arrow of a vector stands over its letter', () => {
  const sign = draw('\\vec{p}').querySelector('mover > :last-child');
  expect(sign.textContent).toBe('→');
  expect(sign.getAttribute('class')).toBe('vec');
  expect(shown('\\hat{x}')).toBe('xˆ');
  expect(draw('\\widehat{xy}').querySelector('mover > :last-child').textContent).toBe('^'); // this one stretches
});
