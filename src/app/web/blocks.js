// The blocks of a Markdown text, as plain data. Models are careless about indents and blank lines,
// so a list item keeps what is plainly part of it: its code, and what stands before the next number.
const FENCE = /^(\s*)(`{3,}|~{3,})\s*([^`]*)$/, ITEM = /^(\s*)([-*+•]|\d{1,9}[.)])(?:\s+(.*)|)$/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/, RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, QUOTE = /^\s*>/, ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const deep = (l) => /^\s*/.exec(l)[0].length, less = (l, n) => l.slice(Math.min(n, deep(l)));
const item = (l) => (RULE.test(l) ? null : ITEM.exec(l)), number = (m) => (/\d/.test(m[2]) ? parseInt(m[2]) : null);
const table = (lines, i) => lines[i].includes('|') && lines[i + 1]?.includes('-') && ROW.test(lines[i + 1]);
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

/** From an opening fence to its end. The lines lose the indent they share, up to `most`. */
function fenced(lines, i, open, most) {
  const body = [], end = new RegExp(`^\\s*${open[2][0]}{${open[2].length},}\\s*$`); let at = i + 1;
  while (at < lines.length && !end.test(lines[at])) body.push(lines[at++]);
  const share = Math.min(most, ...body.filter((l) => l.trim()).map(deep));
  return { at: Math.min(at + 1, lines.length), body: body.map((l) => less(l, share)) };
}
/** Where the item with this number begins, if nothing but its own text stands before it. */
function next(lines, i, indent, want) {
  for (; i < lines.length; i++) {
    const open = FENCE.exec(lines[i]); if (open) { i = fenced(lines, i, open, 0).at - 1; continue; }
    if (HEAD.test(lines[i]) || RULE.test(lines[i])) return -1;
    const m = item(lines[i]); if (m && number(m) !== null && Math.abs(m[1].length - indent) < 2) return number(m) === want ? i : -1;
  }
  return -1;
}
function list(lines, i) {
  const first = item(lines[i]), indent = first[1].length, ordered = number(first) !== null, out = { type: 'list', ordered, start: number(first) ?? 1, items: [] };
  while (i < lines.length) {
    const m = item(lines[i]); if (!m || (number(m) !== null) !== ordered || m[1].length > indent + 1) break;
    const offset = m[1].length + m[2].length + 1, box = /^\[([ xX])\]\s+(.*)$/.exec(m[3] ?? ''), own = [], n = number(m); let shift = null, held = -1, looked = -1;
    const take = (l, most) => { const open = FENCE.exec(l); if (!open) { own.push(l); i++; return; } const f = fenced(lines, i, open, most); own.push(open[2] + open[3], ...f.body, open[2]); i = f.at; };
    take(box ? box[2] : m[3] ?? '', offset);
    while (i < lines.length) {
      const l = lines[i], d = deep(l);
      if (!l.trim()) { own.push(''); i++; continue; }
      if (d >= indent + 2 && d > m[1].length) { shift ??= Math.min(offset, d); take(less(l, shift), offset); continue; }
      if (i < held) { take(l, d); continue; }
      const other = item(l); if (other && (number(other) !== null) === ordered) break;
      if (ordered && looked < 0) { looked = i; held = next(lines, i, indent, n + 1); if (held > i) continue; }
      if (own.at(-1)?.trim() && !/^[`~]{3}/.test(own.at(-1)) && !other && !HEAD.test(l) && !RULE.test(l) && !QUOTE.test(l) && !FENCE.test(l)) { own.push(l.trim()); i++; continue; }
      break;
    }
    out.items.push({ n, box: box ? box[1] !== ' ' : null, kids: blocks(own) });
  }
  return { at: i, list: out };
}
export function blocks(lines) {
  const out = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i], open = FENCE.exec(l), head = HEAD.exec(l);
    if (!l.trim()) i++;
    else if (open) { const f = fenced(lines, i, open, open[1].length); out.push({ type: 'code', lang: open[3].trim().split(/[\s{,:]/)[0].toLowerCase(), text: f.body.join('\n') }); i = f.at; }
    else if (head) { out.push({ type: 'head', level: head[1].length, text: head[2] }); i++; }
    else if (RULE.test(l)) { out.push({ type: 'rule' }); i++; }
    else if (QUOTE.test(l)) { const body = []; while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, '')); out.push({ type: 'quote', kids: blocks(body) }); }
    else if (table(lines, i)) { const t = { type: 'table', head: cells(l), right: cells(lines[i + 1]).map((c) => /^-+:$/.test(c)), rows: [] }; i += 2; while (i < lines.length && lines[i].includes('|')) t.rows.push(cells(lines[i++])); out.push(t); }
    else if (item(l)) { const r = list(lines, i); out.push(r.list); i = r.at; }
    else {
      const body = [lines[i++]];
      while (i < lines.length && lines[i].trim() && !FENCE.test(lines[i]) && !HEAD.test(lines[i]) && !RULE.test(lines[i]) && !QUOTE.test(lines[i]) && !table(lines, i)) { const m = item(lines[i]); if (m && (number(m) === null || number(m) === 1)) break; body.push(lines[i++]); }
      out.push({ type: 'text', lines: body });
    }
  }
  return out;
}
