// The panels that plugins bring. Each is a page in a box: no network, no storage, no way to the rest of the window.
// It hears how the session stands, without names, and may offer words for the prompt. You send them.
import { h, own } from './kit.js';
import { meta, on, S, tell } from './state.js';
import { addWords } from './composer.js';

let shown = null, frame = null;
export const plugged = () => S.plugins.filter((p) => p.on).flatMap((p) => p.panels.map((x) => ({ ...x, id: `${p.name}/${x.file}`, of: p.name })));
export function openPlug(id) { shown = id; tell('panel', 'plugins'); }

const inform = () => { const m = meta(); frame?.contentWindow?.postMessage({ type: 'session', busy: !!m?.busy, mode: m?.mode ?? null, context: m?.context?.percent ?? 0, changed: m?.touches?.length ?? 0 }, '*'); };
addEventListener('message', (e) => { if (!frame || e.source !== frame.contentWindow) return; if (e.data?.type === 'ready') inform(); if (e.data?.type === 'draft' && typeof e.data.text === 'string' && meta()) addWords(e.data.text.slice(0, 4000)); });
on('meta', inform);

export function drawPlugins(put, _live, box) {
  const all = plugged(), p = all.find((x) => x.id === shown); box.classList.toggle('full', !!p);
  if (!p) {
    frame = null;
    return put(h('h2', 'Plugins'), all.length ? all.map((x) => h('div.head', h('button.file.grow', { onclick: () => openPlug(x.id) }, h('span.grow.cut.ltr', own(x.name)), h('small', x.of)))) : h('p.dim', 'No plugin with a panel is on'), h('div.btns', h('button.btn', { onclick: () => tell('page', 'extensions') }, 'All plugins')));
  }
  if (frame?.dataset.id === p.id && frame.parentNode === box) return;
  frame = h('iframe.plug', { title: p.name, 'data-id': p.id, sandbox: 'allow-scripts', src: `/plugin/${p.id}`, onload: inform });
  put(h('h2.crumb', h('button.link', { onclick() { shown = null; tell('panel-again'); } }, 'Plugins'), h('span.cut', own(p.name))), frame);
}
