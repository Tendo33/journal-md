/** @jest-environment jsdom */
/** Formulas in the outline, tooltips and page title: readable, not with their fraction line and root gone */
import { textWithMath } from '../src/utils/math-words';
import { createNoteRenderer } from '../src/utils/note-render';

const render = createNoteRenderer();
const words = (markdown) => {
  const box = document.createElement('div');
  box.append(render(`# ${markdown}`));
  return textWithMath(box);
};

test.each([
  ['缩放因子 $\\dfrac{1}{\\sqrt{d_k}}$ 的必要性', '缩放因子 1/√d_k 的必要性'],
  ['$\\text{softmax}(\\frac{QK^T}{\\sqrt{d_k}})$', 'softmax((QK^T)/√d_k)'],
  ['Fixed point sets $X^{u}$', 'Fixed point sets X^u'],
  ['Retractions from $X$ to $X_{M}$', 'Retractions from X to X_M'],
  ['equilibrium: $A_2^{*}=0$', 'equilibrium: A_2*=0'],
  ['Choosing a penalty $\\mathbb{D}$', 'Choosing a penalty 𝔻'],
  ['are $\\tilde{w}$ sufficient', 'are w sufficient'],
  ['No formula, 1. Data', 'No formula, 1. Data'],
])('%s', (markdown, said) => { expect(words(markdown).normalize('NFC')).toBe(said); });
