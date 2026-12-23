// Comments in the Changes panel. They wait here, in this window, until you send them all at once.
import { h, line, own } from './kit.js';
import { S } from './state.js';
import { closeList, post, ready } from './composer.js';
import { letter, mark, parse, place, where } from './marks.js';
import { diff } from './text.js';

const all = (r) => S.marks.get(r.id) ?? [];
/** The comments with something in them. */
export const marks = (r) => all(r).filter((m) => m.words.trim());
const drop = (r, m) => S.marks.set(r.id, all(r).filter((x) => x !== m));

// A field that closes moves what is under it. While the mouse is down that would lose the click.
let down = false;
addEventListener('pointerdown', () => { down = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { down = false; }, true);
const released = (f) => { if (!down) return f(); const go = () => { removeEventListener('pointerup', go); removeEventListener('pointercancel', go); setTimeout(f); }; addEventListener('pointerup', go); addEventListener('pointercancel', go); };

/** One comment: a field while you write, then the words. `quote` says where it was when its line is gone. `told` hears every change. */
function comment(r, m, { row, quote, told }) {
  const el = h('section.comment'), above = quote && h('p.dim.cut', { title: m.text }, quote);
  const show = () => el.replaceChildren(...[above, h('button.words', { title: 'Change', onclick: write }, m.words.trim()), h('button.tool.small', { title: 'Remove', 'aria-label': 'Remove the comment', onclick() { drop(r, m); el.remove(); row?.focus(); told(); } }, line('close', 12))].filter(Boolean));
  function write() {
    const was = m.words; let shut = false; closeList();
    const grow = () => { field.style.height = 'auto'; field.style.height = `${field.scrollHeight + 2}px`; };
    const close = (back) => { if (shut) return; shut = true; if (m.words.trim()) show(); else { drop(r, m); el.remove(); } if (back) row?.focus({ preventScroll: true }); told(true); };
    const field = h('textarea', { rows: 1, 'aria-label': `Comment on ${where(m)}`, placeholder: 'Comment', value: m.words,
      oninput() { m.words = field.value; grow(); told(); },
      onkeydown(e) {
        if (e.isComposing) return;
        if (e.key === 'Enter' && e.metaKey) { e.preventDefault(); void sendMarks(r, told); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); close(true); } else if (e.key === 'Escape') { e.preventDefault(); m.words = was; close(true); }
        e.stopPropagation();
      },
      // Another window in front is no reason to close.
      onblur() { if (document.activeElement !== field) released(() => close()); } });
    el.replaceChildren(...[above, field].filter(Boolean)); grow(); field.focus({ preventScroll: true }); field.setSelectionRange(field.value.length, field.value.length); el.scrollIntoView({ block: 'nearest' });
  }
  if (m.words.trim()) show();
  return { el, write };
}

/** A diff whose lines take comments. */
export function review(text, file, r, told) {
  const lines = parse(text), el = diff(text), rows = [...el.children], able = rows.filter((_, i) => lines[i].n), shown = new Map(), lost = [];
  if (!able.length) return el;
  const body = h('section.lines', rows); el.classList.add('marks'); el.append(body);
  for (const row of able) { row.tabIndex = -1; row.setAttribute('role', 'button'); }
  able[0].tabIndex = 0;
  S.marks.set(r.id, marks(r));
  for (const m of marks(r).filter((x) => x.file === file)) {
    const i = place(m, lines);
    if (i < 0 || shown.has(rows[i])) { lost.push(comment(r, m, { quote: `${where(m)}  ${m.text.trim()}`, told }).el); continue; }
    Object.assign(m, { ...mark(file, lines, i), words: m.words });
    const c = comment(r, m, { row: rows[i], told }); shown.set(rows[i], { m, ...c }); rows[i].after(c.el);
  }
  body.prepend(...lost);
  const open = (row) => {
    const old = shown.get(row); if (old?.el.isConnected) return old.write();
    const m = mark(file, lines, rows.indexOf(row)), c = comment(r, m, { row, told });
    S.marks.set(r.id, [...all(r), m]); shown.set(row, { m, ...c }); row.after(c.el); c.write();
  };
  const step = (row) => { able.find((x) => x.tabIndex === 0).tabIndex = -1; row.tabIndex = 0; };
  body.onclick = (e) => { const row = e.target.closest('.lines > div'); if (row?.hasAttribute('role') && !String(getSelection())) { step(row); open(row); } };
  body.onkeydown = (e) => {
    const at = able.indexOf(e.target); if (at < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(able[at]); }
    const to = able[at + { ArrowDown: 1, ArrowUp: -1 }[e.key]];
    if (/^Arrow(Up|Down)$/.test(e.key)) e.preventDefault();
    if (to) { step(to); to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' }); }
  };
  return el;
}

/** Comments on files that are no longer among the changes. */
export const leftOver = (r, files, told) => marks(r).filter((m) => !files.includes(m.file)).map((m) => comment(r, m, { quote: `${m.file}  ${where(m)}`, told }).el);

let going = false;
/** Everything in one message. The comments come back if it did not go out. */
export async function sendMarks(r, told) {
  const list = marks(r); if (!list.length || going || !ready(r)) return;
  going = true; S.marks.set(r.id, []); told('sent');
  if (!await post(r, letter(list))) { S.marks.set(r.id, [...list, ...all(r)]); told('sent'); }
  going = false;
}
