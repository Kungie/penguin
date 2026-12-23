// Other machines: their heading in the left side, how they are added, and folders on them.
import { call, fill, h, line, own, sq } from './kit.js';
import { hostOf, on, S, tell } from './state.js';
import { notice, say } from './composer.js';
import { openTerm } from './term.js';

const STEPS = { look: 'Looking around', node: 'Loading Node', send: 'Sending Waddle', start: 'Starting', '': 'Connecting' };
const near = { name: 'Another machine', at: 0 };
export const place = (cwd) => { const host = hostOf(cwd); return host ? cwd.slice(6 + host.length) : cwd; };
/** What stands next to a machine when it is not simply there. */
export const standing = (m) => ({ connects: STEPS[m.step] ?? STEPS[''], gone: 'Not connected, tries again', refused: 'Not connected', off: 'Not connected' }[m.state] ?? (m.old ? 'Gets the new version when it is done' : ''));
export const ready = (m) => m.models.families.some((f) => f.ready) || m.models.local.length > 0 || m.models.other.length > 0;

/** The heading of a machine. A square only when something needs you. */
export function heading(m, opened, onmenu, menu) {
  const says = standing(m);
  return h('div.machine', { 'data-machine': m.host }, h(`div.head${opened ? '.opened' : ''}`,
    h('button.room', { title: m.text || says || m.host, onclick: () => tell('page', 'machines'), oncontextmenu(e) { e.preventDefault(); onmenu(); } }, line('server', 14), h('span.cut.grow', own(m.host)), m.state === 'connects' ? h('span.status.busy', h('i'), h('i'), h('i')) : m.state !== 'here' && h(`span.status.${m.state === 'refused' ? 'failed' : 'asks'}`, { role: 'img', 'aria-label': says }, h('i'))),
    h('button.add.second', { title: 'More', 'aria-label': 'More', 'aria-expanded': opened, onclick: onmenu }, line('more', 14)), h('button.add', { title: 'New project there', 'aria-label': 'New project there', disabled: m.state !== 'here', onclick: () => tell('far-project', m.host) }, line('plus', 14))), opened && menu(),
    says && h('p.dim.cut', says));
}

const card = (...kids) => {
  const veil = h('div.veil', { onclick: () => close() }), box = h('div.card.mid2.far', { role: 'dialog', onkeydown(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } } }, ...kids), close = () => { veil.remove(); box.remove(); tell('closed-card'); };
  document.body.append(veil, box); tell('opened-card'); return { box, close };
};
const rowsOf = (list, name, run) => list.map((x) => h('button.row', { onclick: () => run(x) }, h('span.cut', own(name(x))), h('span'), h('span')));

/** A name from your SSH settings or an address. What it puts there is said before you do. */
export async function addMachine() {
  const { known } = await call('machines'); let wrong = h('p');
  const field = h('input.field', { placeholder: 'ada@10.0.0.4', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': near.name, style: 'width:100%;margin-top:14px', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') void add(field.value); if (e.key === 'Escape') c.close(); } });
  const add = async (host) => { host = host.trim(); if (!host) return field.focus(); try { S.machines = await call('machineAdd', { host }); c.close(); tell('machines'); } catch (e) { fill(wrong, sq('rose'), ' ', e.message); } };
  const c = card(h('h1', near.name), h('p.dim', 'Sessions there go on while this Mac sleeps. Waddle uses SSH with your own key.'), field, known.length > 0 && h('div.list', rowsOf(known, (x) => x, add)), wrong,
    h('p.dim', 'It puts itself into ~/.waddle-there, about 90 MB, and loads Node from nodejs.org if there is none. Your sign-ins stay here: you sign in there once.'),
    h('div.btns', h('button.btn.go', { onclick: () => add(field.value) }, 'Add'), h('button.btn', { onclick: () => c.close() }, 'Cancel')));
  field.focus();
}

/** A model server of yours that is not on this Mac. What goes there leaves this Mac, so it says how. */
export async function addServer() {
  const { known } = await call('machines'); let wrong = h('p'), busy = false;
  const field = h('input.field', { placeholder: 'ada@10.0.0.4', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Add a server', style: 'width:100%;margin-top:14px', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') void add(field.value); if (e.key === 'Escape') c.close(); } });
  const add = async (at) => { at = at.trim(); if (!at) return field.focus(); if (busy) return; busy = true; fill(wrong, h('span.dim', 'Looking for models')); try { S.servers = await call('serverAdd', { at }); c.close(); tell('servers'); } catch (e) { fill(wrong, sq('rose'), ' ', e.message); } busy = false; };
  const c = card(h('h1', 'Add a server'), h('p.dim', 'A machine from your SSH settings, where Ollama, LM Studio, llama.cpp or vLLM runs. Waddle reaches it over SSH, and nothing there has to be open to the network. An address such as http://10.0.0.4:11434 works too.'), field, known.length > 0 && h('div.list', rowsOf(known, (x) => x, add)), wrong,
    h('p.dim', 'What you write leaves this Mac: with Mask it goes masked, with Local not at all.'),
    h('div.btns', h('button.btn.go', { onclick: () => add(field.value) }, 'Add'), h('button.btn', { onclick: () => c.close() }, 'Cancel')));
  field.focus();
}

/** Walks the folders of another machine, because no window of that machine can be opened here. */
export function chooseFar(host) {
  return new Promise((done) => {
    let at = '', chosen = null; const home = () => S.machines.find((m) => m.host === host)?.home ?? '';
    const field = h('input.field', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Folder', style: 'width:100%;margin-top:14px', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') { const to = field.value.trim().replace(/^~(?=\/|$)/, home()).replace(/(.)\/$/, '$1'); if (to === at) finish(); else void go(to); } if (e.key === 'Escape') c.close(); if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); } } });
    const list = h('div.list', { onkeydown(e) { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const all = [...list.querySelectorAll('button')], to = all[all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)]; (to ?? field).focus(); } }), wrong = h('p'), use = h('button.btn.go', { onclick: () => finish() }, 'Open');
    const go = async (path) => { try { const f = await call('here', { host, path }); at = f.path; field.value = at.replace(f.home, '~'); fill(wrong); fill(list, at !== '/' && rowsOf(['..'], (x) => x, () => go(at.replace(/\/[^/]*$/, '') || '/')), rowsOf(f.dirs, (x) => x, (x) => go(`${at === '/' ? '' : at}/${x}`))); list.scrollTop = 0; } catch (e) { fill(wrong, sq('rose'), ' ', e.message); } };
    const finish = () => { chosen = at && `ssh://${host}${at}`; c.close(); };
    const c = card(h('h1', `Folder on ${host}`), field, list, wrong, h('div.btns', use, h('button.btn', { onclick: () => c.close() }, 'Cancel')));
    const over = c.close; c.close = () => { over(); done(chosen); }; c.box.previousSibling.onclick = () => c.close();
    field.focus(); void go('');
  });
}
/** Your own `ssh` in a terminal, to see its question and answer it. */
export const byHand = (host) => { tell('page', null); void openTerm({ room: null, cwd: S.home, name: host, run: `ssh ${/:\d+$/.test(host) ? `ssh://${host}` : host}` }); };
export const again = (host) => call('machineNow', { host }).catch(say);

let before = new Map();
on('machines', () => {
  for (const m of S.machines) { const was = before.get(m.host); if (was && was !== 'here' && m.state === 'here' && was !== 'gone' && !ready(m)) notice(`${m.host} is connected. Sign in to a model there`, 'cloud', 'machines'); }
  before = new Map(S.machines.map((m) => [m.host, m.state]));
});
