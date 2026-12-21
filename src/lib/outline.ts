/** Sectioning commands of a .tex file, for the file outline. Commented-out headings are skipped. */
const LEVELS: Record<string, number> = {
  part: 0,
  chapter: 1,
  section: 2,
  subsection: 3,
  subsubsection: 4,
  paragraph: 5,
  subparagraph: 6,
};

export function outlineOf(content: string) {
  const out: { level: number; title: string; line: number }[] = [];
  content.split('\n').forEach((raw, i) => {
    // A % starts a comment unless it is escaped by an odd number of backslashes:
    // `\%` is a percent sign, but `\\%` is a line break followed by a comment.
    const line = raw.replace(/(^|[^\\])((?:\\\\)*)%.*$/, '$1$2');
    for (const m of line.matchAll(
      /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?(?:\[[^\]]*\])?\{((?:[^{}]|\{[^{}]*\})*)\}/g,
    )) {
      out.push({
        level: LEVELS[m[1]],
        title:
          m[2]
            .replace(/\\([%&_#$])/g, '$1')
            .replace(/\\[a-zA-Z]+\s*/g, '')
            .replace(/[{}]/g, '')
            .trim() || '(untitled)',
        line: i + 1,
      });
    }
  });
  const top = Math.min(...out.map((o) => o.level), 9);
  return out.map((o) => ({ ...o, level: o.level - top }));
}
