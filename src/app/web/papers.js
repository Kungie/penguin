// Context: the files that go along with every request, to read, change and delete.
import { base, call, fill, h } from './kit.js';
import { S } from './state.js';
import { say } from './composer.js';

const drafts = new Map(), WHOLE = '*';
let open = '', turn = 0;
const here = () => ({ room: S.current, cwd: S.last });

export async function drawPapers(again) {
  const { cwd, list, now } = await call('papers', here()), files = now ? [...list.slice(0, 1), { group: 'System prompt', path: WHOLE, name: 'The whole text', note: 'Read only', there: true }, ...list.slice(1)] : list;
  if (!files.some((f) => f.path === open)) open = (files.find((f) => f.group === 'Project' && f.there) ?? files[0]).path;
  const names = h('nav.names'), side = h('div.paper'), out = [];
  let group;
  for (const f of files) {
    if (f.group !== group) { group = f.group; out.push(h('h4', group === 'Project' ? base(cwd) : group)); }
    out.push(h(`button${f.path === open ? '.on' : ''}${f.there ? '' : '.none'}`, { 'data-path': f.path, 'aria-current': f.path === open, title: f.path === WHOLE ? '' : f.path.replace(S.home, '~'), onclick() { open = f.path; for (const b of names.querySelectorAll('button')) { b.classList.toggle('on', b.dataset.path === open); b.setAttribute('aria-current', b.dataset.path === open); } void show(f); } }, h('span.cut', f.name), drafts.has(f.path) ? h('small', 'Not saved') : !f.there && h('small', 'Empty')));
  }
  fill(names, out);

  async function show(f) {
    const mine = ++turn, whole = f.path === WHOLE;
    let got;
    try { got = whole ? { text: now } : await call('paper', { ...here(), path: f.path }); } catch (e) { return say(e); }
    if (mine !== turn) return;
    const draft = drafts.get(f.path), at = draft?.at ?? got.at;
    const body = h('textarea.note', { value: draft?.text ?? got.text, readonly: whole, spellcheck: false, 'aria-label': f.name, placeholder: f.group === 'You' ? 'Answer in Turkish. Keep changes small.' : f.name === 'core.md' ? 'What every session should know' : '', oninput() { if (body.value === got.text) drafts.delete(f.path); else drafts.set(f.path, { text: body.value, at }); state(); } });
    const save = h('button.btn.go', { onclick: () => call('savePaper', { ...here(), path: f.path, text: body.value, at }).then(() => { drafts.delete(f.path); again(); }, say) }, 'Save');
    const undo = h('button.btn', { onclick() { drafts.delete(f.path); again(); } }, 'Undo');
    let sure = false;
    const gone = h('button.btn', { style: 'margin-left:auto', onclick() { if (!sure) { sure = true; fill(gone, 'Move to Trash?'); setTimeout(() => { sure = false; fill(gone, 'Delete'); }, 3000); return; } call('removePaper', { ...here(), path: f.path }).then(() => { drafts.delete(f.path); again(); }, say); } }, 'Delete');
    const state = () => { const d = drafts.has(f.path); save.disabled = !d; undo.hidden = !d; };
    state();
    fill(side, h('p.dim', f.note), body, !whole && h('div.btns', save, undo, f.there && gone));
  }
  const first = files.find((f) => f.path === open);
  await show(first);
  return h('div.papers', names, side);
}
