// Friends: your own invite code, the codes of others, and the inbox where their calls and Waddle's news arrive.
import { ago, call, h, own, sq, t } from './kit.js';
import { notice, say } from './composer.js';
import { badge } from './ranks.js';
import { copy } from './side.js';
import { S, tell } from './state.js';
import { link, markdown } from './text.js';

let wrong = '', busy = '', sure = '';
export const twice = (id, words, ask, redraw, f) => h('button.link', { onclick() { if (sure !== id) { sure = id; setTimeout(() => { if (sure === id) { sure = ''; redraw(); } }, 3000); return redraw(); } sure = ''; void f(); } }, sure === id ? ask : words);
const bad = () => wrong && h('p', { style: 'display:flex;gap:10px;align-items:baseline;margin-top:16px' }, sq('rose'), wrong);
const face = (f, size = 26) => badge(f.bird, size, { level: f.level, tone: f.tone ?? 'ink' });

/** In the profile: the code to give away, and the friends whose codes you have. */
export function drawFriends(redraw) {
  const m = S.me, run = async (what, f) => { wrong = ''; busy = what; redraw(); try { S.me = await f(); tell('me'); } catch (e) { wrong = e.message; } busy = ''; redraw(); };
  const field = h('input.field', { placeholder: 'waddle-me:', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'A friend\'s code', onkeydown(e) { if (e.key === 'Enter') add(); } });
  const add = () => { const code = field.value.trim(); if (code) { field.blur(); void run('add', () => call('befriend', { code })); } };
  if (m.off) return [h('h4', 'Friends'), h('p.dim', 'At Local nothing leaves this Mac, so friends cannot reach you.')];
  return [
    h('h4', 'Your invite code'),
    m.code ? [h('div.give', h('span.mono', own(m.code)), h('button.btn', { onclick(e) { const b = e.currentTarget; copy(m.code).then(() => { b.textContent = t('Copied'); }, say); } }, 'Copy')),
      h('div', { style: 'display:flex;gap:18px;margin-top:10px' }, twice('new', 'New code', 'The old one ends', redraw, () => run('code', () => call('myCode', { on: true }))), twice('none', 'Remove', 'Remove it?', redraw, () => run('code', () => call('myCode', { on: false }))))]
      : h('div.btns', h('button.btn.go', { disabled: !!busy, onclick: () => run('code', () => call('myCode', { on: true })) }, 'Make a code')),
    h('p.dim', { style: 'margin-top:14px' }, 'A friend who has it can call you into a session. The call waits in your inbox and opens nothing by itself.'),
    h('h4', 'Friends'),
    m.friends.map((f) => h('div.set', h('div', { style: 'display:flex;gap:14px;align-items:center;min-width:0' }, face(f), h('span.cut', own(f.name))), twice(f.id, 'Remove', 'Remove?', redraw, () => run('drop', () => call('unfriend', { id: f.id }))))),
    h('div.give', field, h('button.btn', { disabled: !!busy, onclick: add }, busy === 'add' ? 'Connecting' : 'Add')), bad(),
    h('p.dim', { style: 'margin-top:14px' }, 'Enter a friend\'s code to call them. Both need Waddle open on the same network or VPN.')];
}
/** Beside a session of your own: call a friend in. */
export function callFriends(room, there) {
  if (S.me.off) return null;
  const ask = async (f, b) => { b.disabled = true; b.textContent = t('Calling'); try { await call('callIn', { room, id: f.id, role: S.settings['share.role'] }); notice(`${f.name} has the invitation`, 'local'); } catch (e) { say(e); } if (b.isConnected) { b.disabled = false; b.textContent = t('Call'); } };
  return [h('div.gap'), h('h2', 'Friends'), S.me.friends.filter((f) => !there.includes(f.name)).map((f) => h('div.person', face(f), h('div.grow.cut', own(f.name)), h('button.link', { onclick: (e) => void ask(f, e.currentTarget) }, 'Call'))),
    h('button.link', { style: 'margin-top:8px', onclick: () => tell('page', 'profile') }, S.me.friends.length ? 'Add a friend' : 'Add a friend by code')];
}

let entering = '';
/** The inbox page: calls first, then what is new in Waddle. */
export function drawInbox(redraw) {
  const b = S.inbox;
  const enter = async (c) => { entering = c.id; wrong = ''; redraw(); try { const { id } = await call('accept', { id: c.id }); await new Promise((ok) => setTimeout(ok, 120)); entering = ''; tell('go', id); tell('panel', 'people'); } catch (e) { entering = ''; wrong = e.message; redraw(); } };
  return [
    b.calls.map((c) => h('div.set', h('div', { style: 'display:flex;gap:16px;align-items:center;min-width:0' }, face(c.from, 34), h('div', { style: 'min-width:0' }, h('div.cut', own(c.title || 'New session')), h('p', own(c.from.name), `  ${ago(c.at)}`))),
      h('div', { style: 'display:flex;gap:10px' }, h('button.btn.go', { disabled: !!entering, onclick: () => enter(c) }, entering === c.id ? 'Connecting' : 'Join'), h('button.btn', { disabled: !!entering, onclick: () => call('decline', { id: c.id }).catch(say) }, 'Decline')))),
    !b.calls.length && h('p.dim', 'No invitations'), bad(),
    h('h4', 'Waddle'),
    b.news.map((n) => h('article.news-of', h('div', link(n.url, n.title), h('small', new Date(n.at).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }))), n.text && markdown(n.text))),
    !b.news.length && h('p.dim', S.level === 'Local' ? 'At Local nothing is asked for.' : 'Nothing new')];
}
export const openInbox = () => { wrong = ''; call('inbox', {}).then(() => call('inbox', { read: true })).catch(say); };
export const leaveFriends = () => { wrong = sure = busy = ''; };
