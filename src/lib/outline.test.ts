import { describe, expect, it } from 'vitest';
import { outlineOf } from './outline';

describe('outlineOf', () => {
  it('lists headings with their nesting level and line', () => {
    const tex =
      '\\section{Intro}\n% \\section{Old}\n\\subsection*{The \\emph{key} idea}\n\\section[Short]{Methods and \\textbf{Data}}';
    expect(outlineOf(tex)).toEqual([
      { level: 0, title: 'Intro', line: 1 },
      { level: 1, title: 'The key idea', line: 3 },
      { level: 0, title: 'Methods and Data', line: 4 },
    ]);
  });

  it('nests chapters under parts and lists subparagraphs', () => {
    const tex = '\\part{Theory}\n\\chapter{Basics}\n\\section{Sets}\n\\subparagraph{Note}';
    expect(outlineOf(tex).map((o) => [o.level, o.title])).toEqual([
      [0, 'Theory'],
      [1, 'Basics'],
      [2, 'Sets'],
      [6, 'Note'],
    ]);
  });

  it('treats % after a \\\\ line break as a comment but keeps \\%', () => {
    const tex = 'Done \\\\ % \\section{Old}\n\\section{50\\% faster}\n\\\\% \\section{Gone}';
    expect(outlineOf(tex)).toEqual([{ level: 0, title: '50% faster', line: 2 }]);
  });
});
