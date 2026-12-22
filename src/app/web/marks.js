// Comments on the lines of a diff, without anything on screen: reading a diff, finding a line again, writing the message.

/** The lines of a git diff, or of text with - and + in front. `n` is the line in the file, for removed lines in the old one. */
export function parse(text) {
  // Penguin's own diffs have a space after the sign, git's have none.
  const spaced = !/^(@@|diff --git)/m.test(text), out = [];
  let head = true, old = 0, now = 0;
  for (const l of text.split('\n')) {
    if (/^(diff --git|index |--- |\+\+\+ |new file|deleted file|similarity|rename |old mode|new mode)/.test(l) && head) continue;
    const at = l.startsWith('@@') && /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(l);
    if (at) { head = false; old = +at[1]; now = +at[2]; out.push({ at: true, text: `line ${at[2]}  ${at[3]}` }); continue; }
    if (l.startsWith('diff --git')) { head = true; continue; }
    const sign = /^[-+]/.test(l) ? l[0] : '', line = { sign, text: l.slice(/^[-+ ]/.test(l) ? (spaced && l[1] === ' ' ? 2 : 1) : 0) };
    // The end of git's output and "\ No newline at end of file" are no lines of the file.
    if (!spaced && !head && /^[-+ ]/.test(l)) line.n = sign === '-' ? old : now;
    if (line.n) { if (sign !== '+') old++; if (sign !== '-') now++; }
    out.push(line);
  }
  return out;
}

const beside = (lines, i) => [lines[i - 1], lines[i + 1]].map((l) => (l?.n ? l.text : null));
/** A new comment on line `i`. */
export const mark = (file, lines, i) => ({ file, sign: lines[i].sign, text: lines[i].text, n: lines[i].n, beside: beside(lines, i), words: '' });

/** Where the line of a comment is now, or -1. Same text, then the same neighbours, then the shortest way. */
export function place(m, lines) {
  let best = -1, most = -1, way = Infinity;
  lines.forEach((l, i) => {
    if (!l.n || l.sign !== m.sign || l.text !== m.text) return;
    const same = beside(lines, i).filter((t, k) => t !== null && t === m.beside[k]).length, far = Math.abs(l.n - m.n);
    // A bracket or an empty line is everywhere, so it alone says nothing.
    if (!same && far && !/[\p{L}\p{N}]/u.test(m.text)) return;
    if (same > most || (same === most && far < way)) { best = i; most = same; way = far; }
  });
  return best;
}

/** Where a comment belongs, in words. */
export const where = (m) => `line ${m.n}${m.sign === '-' ? ', removed' : ''}`;

/** All comments as one message. */
export function letter(marks) {
  const files = [...new Set(marks.map((m) => m.file))], short = (t) => (t.length > 200 ? `${t.slice(0, 200)}…` : t);
  const one = (m) => `${m.file} ${where(m)}\n${`${m.sign || ' '} ${short(m.text)}`.trimEnd()}\n${m.words.trim()}`;
  return ['Comments on the changes:', ...files.flatMap((f) => marks.filter((m) => m.file === f).sort((a, b) => a.n - b.n).map(one))].join('\n\n');
}
