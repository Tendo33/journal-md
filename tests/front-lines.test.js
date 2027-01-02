/** @jest-environment jsdom */
/** Authors, affiliations and where it appeared: small, one fact per line; the abstract stays as it is */
import { authorsOf, setFrontLines } from '../src/utils/front-lines';

const front = (html, authors) => {
  const box = document.createElement('section');
  box.innerHTML = html;
  const before = box.textContent;
  setFrontLines(box, authors);
  return { box, before, classes: [...box.children].map((el) => el.className) };
};

test('labelled facts become rows, a list one line per entry, and the text stays', () => {
  const { box, before } = front('<p>Conference: The 9th Workshop, Rome · DOI: <a href="https://doi.org/10.1/x">10.1/x</a> · CCS concepts: Hardware → Robotics; Theory → Logic</p>');
  expect([...box.querySelectorAll('.label')].map((el) => el.textContent.trim())).toEqual(['Conference:', 'DOI:', 'CCS concepts:']);
  expect([...box.querySelectorAll('.fact:last-child .item')].map((el) => el.textContent.trim())).toEqual(['Hardware → Robotics;', 'Theory → Logic']);
  expect(box.querySelector('a').getAttribute('href')).toBe('https://doi.org/10.1/x');
  expect(box.textContent.replace(/\s+/g, '')).toBe(before.replace(/\s+|·/g, ''));
});

test('a remark beside the facts keeps its whole line', () => {
  const { box } = front('<p>Corresponding author: A. Li (email: a@x.org). · This work is supported in part by a grant.</p>');
  expect(box.querySelectorAll('.fact')).toHaveLength(2);
  expect(box.querySelector('.whole').textContent).toMatch(/^This work is supported/);
});

test('authors, affiliations and remarks are told apart', () => {
  const { classes } = front('<h1>T</h1><p>Ann Li, Bo Wu</p><p>1 Tsinghua University; 2 Fudan University</p><p>*Equal contribution.</p><p>Received 3 February 2025 · Accepted 2 June 2025</p><h2>Abstract</h2><p>Department of Physics</p>', ['Ann Li']);
  expect(classes).toEqual(['', 'by', 'facts', 'facts', 'facts', '', '']);
});

test('the line of a journal stays one line', () => {
  const { box, classes } = front('<p><strong>Authors:</strong> Ann Li</p><p><em>BMC Public Health</em> · 2026 · DOI: <a href="https://doi.org/10.1/x">10.1/x</a></p>');
  expect(classes).toEqual(['by', 'facts']);
  expect(box.querySelector('.fact')).toBeNull();
});

test('an abstract without a heading is still text', () => {
  const text = 'We surveyed people at the University of Rome. The results show that it works. Nothing else was found in this study.';
  expect(front(`<p>${text}</p><p>Background: ${text}</p>`, ['Ann Li']).classes).toEqual(['', '']);
});

test('a structured abstract without a heading is not front matter, however short', () => {
  expect(front('<p>Received 3 February 2025 · Accepted 2 June 2025</p><p>Aim: To help.</p><p>Conclusion: The University of Rome helps</p>').classes).toEqual(['facts', '', '']);
});

test('authors come from the properties of the note', () => {
  expect(authorsOf('---\ntitle: T\nauthors: ["Ann Li", "Bo Wu"]\nyear: 2026\n---\n\n# T')).toEqual(['Ann Li', 'Bo Wu']);
  expect(authorsOf('# T\n\nauthors: ["Ann Li"]')).toEqual([]);
});
