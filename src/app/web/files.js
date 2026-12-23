// The files of the folder, and what one looks like: pictures, PDF, Markdown, code.
import { base, bytes, call, fill, h, line, own } from './kit.js';
import { hostOf, meta, room, S, tell, tidy } from './state.js';
import { addFiles, openList, say } from './composer.js';
import { code, markdown } from './text.js';

const open = new Map(); // folder -> its rows, for the ones that are unfolded
let shown = null, blob = null, where = null; // the file that is open, and the session it was opened in
export const showing = () => shown;
/** A path of a session on another machine is a path there. `file://` is one on this Mac in any case. */
export const show = (path) => { const host = meta()?.host; shown = path.startsWith('file://') ? path.slice(7) : host && path.startsWith('/') ? `ssh://${host}${path}` : path; where = S.current; };
const read = async (dir) => { open.set(dir, await call('tree', { dir })); };
const handle = (path) => ({ draggable: 'true', ondragstart(e) { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('application/x-waddle', path); e.dataTransfer.setData('text/plain', path); } });

export async function drawFiles(put, live) {
  if (blob) { URL.revokeObjectURL(blob); blob = null; }
  if (shown && where !== S.current) shown = null;
  if (shown) return drawOne(put, live, shown);
  const m = meta(); if (!m || room().visit) return put(h('h2', 'Files'), h('p.dim', 'The files are on the host\'s machine'));
  await read(m.cwd); if (!live()) return;
  const list = h('div.tree');
  const level = (dir, deep) => open.get(dir)?.map((f) => {
    const on = open.has(f.path), mine = meta()?.touches.find((t) => t.file === f.path.slice(m.cwd.length + 1));
    return [h('div.head', h('button.leaf', { ...handle(f.path), style: `padding-left:${20 + deep * 16}px`, title: tidy(f.path), ...(f.dir && { 'aria-expanded': on }), async onclick() { if (!f.dir) return tell('preview', f.path); try { if (on) open.delete(f.path); else await read(f.path); draw(); } catch (e) { say(e); } } }, f.dir ? line('next', 12) : h('i.none'), h('span.cut.grow', own(f.name)), mine && h('small', mine.who)), h('button.add', { title: 'Attach', 'aria-label': `Attach ${f.name}`, onclick: () => addFiles([f.path]) }, line('plus', 14))), f.dir && on && level(f.path, deep + 1)];
  });
  const draw = () => fill(list, level(m.cwd, 0));
  draw(); put(h('h2', 'Files'), list);
}

/** In the editor you have. With more than one, you choose. */
async function edit(path) {
  const list = await call('editors').catch(() => []), run = (editor) => call('openIn', { editor, path }).catch(say);
  if (list.length < 2) return run(list[0] ?? ''); openList({ id: 'editor', title: `Edit ${base(path)} in`, rows: list.map((name) => ({ name, note: '', run: () => run(name) })) });
}
async function drawOne(put, live, path) {
  const head = h('h2.crumb', h('button.link', { onclick() { shown = null; tell('panel-again'); } }, 'Files'), h('span.cut', { title: tidy(path) }, base(path)));
  const acts = h('div.btns', h('button.btn', { onclick: () => addFiles([path]) }, 'Attach'), !hostOf(path) && [h('button.btn', { onclick: () => call('reveal', { path }).catch(say) }, 'Show in Finder'), h('button.btn', { onclick: () => edit(path) }, 'Edit')]);
  let f; try { f = await call('peek', { path }); } catch (e) { return put(head, h('p.dim', e.message)); }
  if (!live()) return;
  let body;
  if (f.kind === 'picture') { const size = h('span'); body = [h('img.look', { src: `data:${f.type};base64,${f.data}`, alt: base(path), onload(e) { size.textContent = `${e.target.naturalWidth} × ${e.target.naturalHeight}   `; } }), h('p.dim', size, bytes(f.size))]; }
  else if (f.kind === 'pdf') { blob = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], { type: 'application/pdf' })); body = h('iframe.look', { src: blob, title: base(path) }); }
  else if (f.kind === 'markdown') body = markdown(f.text);
  else if (f.kind === 'text') { const n = f.text.split('\n').length; body = h('div.plain', h('pre.dim', { 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => i + 1).join('\n')), h('pre', code(f.text))); }
  else body = h('p.dim', f.kind === 'big' ? `Too large to show, ${bytes(f.size)}` : `Not something to read, ${bytes(f.size)}`);
  put(head, body, f.cut && h('p.dim', 'The first part of the file'), acts);
}
