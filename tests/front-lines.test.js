/** @jest-environment jsdom */
/** Authors, affiliations and where it appeared: small, one fact per line; the abstract stays as it is */
import { authorsOf, frontOfPost, setEntryLines, setFrontLines } from '../src/utils/front-lines';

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

describe('who wrote an answer', () => {
  const entry = (heading, lines) => {
    const box = document.createElement('section');
    box.innerHTML = `<h2>${heading}</h2><p>${lines.join('<br>\n')}</p><p>Text.</p>`;
    setEntryLines(box, '查看原文');
    return box.querySelector('p');
  };
  const home = '<strong>作者主页</strong>: <a href="https://www.zhihu.com/people/a">查看主页</a>';

  test('four lines become one; the author in the heading is not said again', () => {
    const p = entry('李明 · 4333 赞同', ['<strong>作者</strong>: 李明', home, '<strong>创建于</strong>: 2026-01-16 22:37', '<strong>链接</strong>: <a href="https://www.zhihu.com/answer/1">查看回答</a>']);
    expect(p.textContent).toBe('作者主页 · 创建于 2026-01-16 22:37 · 查看回答');
    expect([...p.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://www.zhihu.com/people/a', 'https://www.zhihu.com/answer/1']);
  });

  test('a long address becomes words, and the author links to their page', () => {
    const p = entry('1. 一个问题', ['<strong>链接</strong>: <a href="https://www.zhihu.com/answer/1">https://www.zhihu.com/answer/1</a>', '<strong>作者</strong>: 李明', home, '<strong>时间</strong>: 2026-10-04']);
    expect(p.textContent).toBe('李明 · 2026-10-04 · 查看原文');
  });

  test('a paragraph that says more stays as it is', () => {
    const p = entry('1. 一个问题', ['<strong>作者</strong>: 李明', '<strong>结论</strong>: 不成立']);
    expect(p.className).toBe('');
    expect(p.textContent).toContain('结论: 不成立');
  });
});

describe('a single post', () => {
  const note = (title) => `---\ntitle: "${title}"\nurl: "https://www.zhihu.com/answer/1"\nauthors: ["豌豆"]\nauthor_url: "https://www.zhihu.com/people/w"\ncreated: "2026-01-14 18:11"\n---\n\n## 介绍\n`;
  const shown = (...args) => { const box = document.createElement('div'); box.append(frontOfPost(...args) || ''); return box; };

  test('shows the title, author, date and source from its properties', () => {
    const box = shown(note('注意力是什么？'), '介绍', (key) => ({ written: '创建于', original: '查看原文' })[key]);
    expect(box.querySelector('h1').textContent).toBe('注意力是什么？');
    expect(box.querySelector('p').textContent).toBe('豌豆 · 创建于 2026-01-14 18:11 · 查看原文');
  });

  test('does not repeat a title the text begins with, and has nothing to show without properties', () => {
    expect(shown(note('介绍'), '介绍：全文').querySelector('h1')).toBeNull();
    expect(frontOfPost('## 介绍\n')).toBeNull();
  });

  test('an address that is not a web page does not become a link', () => {
    expect(shown('---\ntitle: T\nurl: "javascript:alert(1)"\n---\n').querySelector('a')).toBeNull();
  });
});

describe('long front matter is folded', () => {
  const t = (key, vars) => `${key}${vars ? vars.n : ''}`;
  const open = (html, authors) => { const box = document.createElement('section'); box.innerHTML = html; setFrontLines(box, authors, t); return { box, button: box.querySelector('button'), folded: () => box.querySelectorAll('[hidden="until-found"]').length }; };

  test('a list of affiliations shows two; the button opens and closes the rest', () => {
    const { box, button, folded } = open('<p>Affiliations: 1 A University; 2 B University; 3 C University; 4 D University</p>');
    expect([button.textContent, button.getAttribute('aria-expanded'), folded()]).toEqual(['moreOf4', 'false', 2]);
    button.click();
    expect([button.textContent, button.getAttribute('aria-expanded'), folded()]).toEqual(['less', 'true', 0]);
    button.click();
    expect(folded()).toBe(2);
    box.querySelector('[hidden]').dispatchEvent(new Event('beforematch', { bubbles: true })); // found by Ctrl+F
    expect([button.textContent, folded()]).toEqual(['less', 0]);
  });

  test('a paragraph each: the first stays, where the paper appeared is never folded', () => {
    const { box, button, folded } = open('<p>1 University of A</p><p>2 University of B</p><p>3 University of C</p><p>Received 3 February 2025 · Accepted 2 June 2025</p><h2>Abstract</h2><p>Text</p>');
    expect([button.textContent, folded()]).toEqual(['moreOf3', 2]);
    expect(button.previousElementSibling.textContent).toBe('3 University of C');
    expect(Array.from(box.children).at(-3).hasAttribute('hidden')).toBe(false);
  });

  test('many authors in one paragraph are cut after a few lines; a short front stays as it is', () => {
    const { box, button } = open(`<p>${Array.from({ length: 40 }, (_, i) => `Ann Li ${i}`).join(', ')}</p>`, ['Ann Li']);
    expect(box.querySelector('p').className).toBe('by clamped');
    button.click();
    expect(box.querySelector('p').className).toBe('by');
    expect(open('<p>Ann Li, Bo Wu</p><p>1 University of A</p><p>2 University of B</p><p>Affiliations: a; b; c</p>', ['Ann Li']).button).toBeNull();
  });
});
