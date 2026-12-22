// Your other Macs: which are there, what runs on them, and how one more is added.
import { ago, base, call, h, sq } from './kit.js';
import { say } from './composer.js';
import { copy } from './side.js';
import { S, tell } from './state.js';

const WORDS = { busy: 'Working', asks: 'Waits for you' };
let code = '', wrong = '', busy = false, sure = '', many = 0;
const all = new Set();

/** One of its sessions: the light, the title, the folder. */
const session = (mac, s) => h('button.far', { onclick: () => tell('far', { id: mac.id, session: s.id }) },
  h('span.cut.grow', s.title || 'New session'), s.now && h(`span.status.${s.now}`, { role: 'img', title: WORDS[s.now], 'aria-label': WORDS[s.now] }, s.now === 'busy' ? [h('i'), h('i'), h('i')] : h('i')), h('small', base(s.folder)), h('small', ago(s.at)));

export function drawDevices(redraw) {
  const d = S.devices, run = async (f) => { wrong = ''; busy = true; redraw(); try { await f(); } catch (e) { wrong = e.message; } busy = false; redraw(); };
  if (d.macs.length > many) code = '';
  many = d.macs.length;
  if (d.off) code = '';
  const enter = h('input.field', { placeholder: 'penguin-mac:', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Code from the other Mac', onkeydown(e) { if (e.key === 'Enter') use(); } });
  const use = () => { const c = enter.value.trim(); if (c) { enter.blur(); void run(async () => { S.devices = await call('devicePair', { code: c }); tell('machines'); }); } };
  const mac = (m) => {
    const list = all.has(m.id) ? m.sessions : m.sessions.slice(0, 6);
    return [h('div.set', h('div.grow', h('div.cut', { style: 'display:flex;gap:10px;align-items:baseline' }, sq(m.here ? 'local' : 'none'), m.name), h('p', { style: 'padding-left:16px' }, m.here ? 'Here now' : m.half ? 'Sees this Mac, but cannot be reached' : 'Not here')),
      h('button.link', { onclick() { if (sure !== m.id) { sure = m.id; setTimeout(() => { if (sure === m.id) { sure = ''; redraw(); } }, 3000); return redraw(); } sure = ''; void run(async () => { S.devices = await call('deviceRemove', { id: m.id }); tell('machines'); }); } }, sure === m.id ? 'Remove it?' : 'Remove')),
      list.length > 0 && h('div.fars', list.map((s) => session(m, s)), m.sessions.length > list.length && h('button.far.dim', { onclick() { all.add(m.id); redraw(); } }, `${m.sessions.length - list.length} more`))];
  };
  return [
    h('div.set', h('div', 'This Mac'), h('span.dim', d.name)), d.macs.map(mac),
    d.off ? h('p.dim', { style: 'margin-top:22px' }, 'At Local nothing leaves this Mac, so your other Macs are cut off.') : [
      h('h4', 'Add a Mac'),
      code ? [h('p', 'Enter this code on the other Mac. It works once, for ten minutes.'), h('div.give', h('span.mono', code), h('button.btn', { onclick(e) { const b = e.currentTarget; copy(code).then(() => { b.textContent = 'Copied'; }, say); } }, 'Copy'))]
        : h('div.btns', h('button.btn.go', { disabled: busy, onclick: () => run(async () => { code = await call('deviceCode'); }) }, 'Show a code')),
      !code && h('div.give', enter, h('button.btn', { disabled: busy, onclick: use }, busy ? 'Connecting' : 'Connect')),
      wrong && h('p', { style: 'display:flex;gap:10px;align-items:baseline;margin-top:16px' }, sq('rose'), wrong),
      h('p.dim', { style: 'margin-top:22px' }, 'Both need the same network or VPN. A session runs on its own Mac, with the accounts there, and asks its questions there.')]];
}
/** A code is shown once: it is gone when you leave the page. */
export const leaveDevices = () => { code = wrong = sure = ''; };
