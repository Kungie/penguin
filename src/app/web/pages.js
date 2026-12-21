// Settings: sections on the left, rows on the right, drawn from the table in src/settings.ts.
import { call, cap, FAMILY, fill, h, raw, sq } from './kit.js';
import { on, S, tell } from './state.js';
import { notice, say } from './composer.js';
import { icon, SPECIES } from './species.js';
import { copy, select, usageView } from './side.js';
import { link } from './text.js';

const PAGES = { profile: 'Profile', general: 'General', models: 'Models', permissions: 'Permissions', agents: 'Agents', hooks: 'Hooks', mcp: 'MCP servers', sharing: 'Sharing', context: 'Context', usage: 'Usage' };
let el = null, main = null;
const save = (key, value) => { S.settings[key] = value; return call('set', { key, value }).catch((e) => { say(e); fillPage(); }); };
export const toggle = (value, done, label) => { const b = h('button.switch', { role: 'switch', 'aria-checked': !!value, 'aria-label': label, onclick() { const now = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', now); done(now, b); } }, h('i')); return b; };
export const setRow = (name, help, control) => h('div.set', h('div', name, help && h('p', help)), control);

function control(s) {
  const v = S.settings[s.key];
  if (s.kind === 'switch') return toggle(v, (x) => save(s.key, x), s.label);
  if (s.kind === 'choice') return select(s.options.map((o) => [o.value, o.label]), v, (x) => save(s.key, x), { 'aria-label': s.label });
  if (s.kind === 'number') return h('input', { type: 'number', min: s.min, max: s.max, value: v, 'aria-label': s.label, onchange(e) { const n = Math.round(Math.max(s.min, Math.min(s.max, +e.target.value || s.def))); e.target.value = n; void save(s.key, n); } });
  return h('input', { type: 'text', maxlength: 40, value: v, 'aria-label': s.label, onchange(e) { const t = e.target.value.trim(); if (t) void save(s.key, t); else e.target.value = v; } });
}
const rows = (page, skip = () => false) => { const out = []; let group; for (const s of S.spec) if (s.page === page && !skip(s)) { if (s.group !== group) { group = s.group; if (group) out.push(h('h4', group)); } out.push(setRow(s.label, s.help, control(s))); } return out; };

const draw = {
  profile: () => [rows('profile', (s) => s.key === 'bird'), h('h4', 'Penguin'), birds()],
  general: () => [rows('general'), h('h4', 'Guide'), setRow('Show every guide again', '? shows the one for the screen you are on', h('button.btn', { async onclick() { await call('seen', { reset: true }); S.seen = []; tell('page', null); tell('guide', true); } }, 'Show again'))],
  models: () => [h('h4', 'Accounts'), accounts(), rows('models')],
  permissions: () => [rows('permissions'), h('p.dim', { style: 'margin-top:22px' }, 'Plan mode changes nothing. Auto mode still asks before it writes outside the folder, opens a page or uses a server.')],
  agents: () => Object.entries(SPECIES).map(([id, s]) => { const [rights, model] = S.spec.filter((x) => x.key === `agent.${id}` || x.key === `agent.${id}.model`); return h('div.set', raw(icon(id, 30)), h('div.grow', s.name, h('p', s.does)), h('div', { style: 'display:flex;gap:10px' }, control(model), control(rights))); }),
  async hooks() {
    const list = await call('hooks'), store = (l) => call('saveHooks', { hooks: l }).then(fillPage, (e) => { say(e); fillPage(); }), WHEN = { start: 'When a session starts', before: 'Before a tool', after: 'After a tool', done: 'When it is done' };
    const f = { name: h('input.field', { placeholder: 'Name' }), when: h('select', Object.entries(WHEN).map(([v, l]) => h('option', { value: v }, l))), tools: h('input.field', { placeholder: 'Tools, or empty for all: edit write bash' }), run: h('textarea.field', { rows: 3, placeholder: 'Command. $PENGUIN_FILE, $PENGUIN_COMMAND and $PENGUIN_TOOL are set', style: 'font-family:var(--mono);font-size:.93em;resize:vertical' }) };
    f.when.value = 'after';
    return [list.map((x, i) => h('div.set', h('div.grow', x.name, h('p.cut', { title: x.run }, [WHEN[x.when], x.tools].filter(Boolean).join('  '))), h('div', { style: 'display:flex;gap:18px;align-items:center' }, i >= 5 && h('button.link', { onclick: () => store(list.filter((y) => y !== x)) }, 'Remove'), toggle(x.on, (on) => store(list.map((y) => (y === x ? { ...y, on } : y))), x.name)))),
      h('h4', 'New hook'), h('div', { style: 'display:grid;gap:8px;margin-top:8px' }, h('div', { style: 'display:flex;gap:8px' }, f.name, h('span.pick', f.when)), f.tools, f.run, h('div', h('button.btn', { onclick: () => store([...list, { name: f.name.value, when: f.when.value, tools: f.tools.value, run: f.run.value, on: true }]) }, 'Add'))),
      h('p.dim', { style: 'margin-top:14px' }, 'Exit code 2 before a tool stops it. Hooks live in your own folder, never in a project.')];
  },
  async mcp() {
    const list = await call('mcp'), store = (s) => { notice('Connecting', 'mask'); return call('saveMcp', s).then(fillPage, (e) => { say(e); fillPage(); }); }, name = h('input.field', { placeholder: 'Name', style: 'width:160px' }), to = h('input.field', { placeholder: 'https:// address, or a command' });
    return [list.map((s) => h('div.set', h('div.grow', s.name, h('p.cut', s.about)), h('div', { style: 'display:flex;gap:18px;align-items:center' }, !s.preset && h('button.link', { onclick: () => store({ name: s.name, remove: true }) }, 'Remove'), toggle(s.on, (on) => store({ name: s.name, on }), s.name)))),
      h('h4', 'New server'), h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, name, to, h('button.btn', { onclick: () => store({ name: name.value.trim(), ...(/^https?:/.test(to.value.trim()) ? { url: to.value.trim() } : { command: to.value.trim() }) }) }, 'Add')),
      h('p.dim', { style: 'margin-top:14px' }, 'A server sees what the agent sends it, with the real values. That is why each one asks first.')];
  },
  sharing: () => rows('sharing'),
  context: () => [rows('context'), h('p.dim', { style: 'margin-top:22px' }, 'The core of a project is .penguin/rookery/core.md. It is always sent, to every model.')],
  usage: () => usageView(true),
};
const birds = () => { const now = () => S.settings.bird, box = h('div.birds', { style: 'margin-top:10px' }); const go = () => fill(box, Object.entries(SPECIES).map(([id, s]) => h(`button${now() === id ? '.on' : ''}`, { 'aria-pressed': now() === id, onclick() { void save('bird', id); go(); } }, raw(icon(id, 40)), s.name))); go(); return box; };
export { birds };

// Sign-in. pi talks to the provider; what it asks is shown here.
let step = null, box = null;
const LABEL = { claude: ['Claude', 'Pro or Max', 'anthropic', 'anthropic'], chatgpt: ['ChatGPT', 'Plus or Pro', 'openai-codex', 'openai'], gemini: ['Gemini', 'Google AI Ultra', 'google-ai-ultra', 'google'] };
export function accounts() { box = h('div'); drawAccounts(); return box; }
export const signIn = (id) => { tell('page', 'models'); start(id, 'oauth'); };
function start(id, kind) { step = { family: id, kind: 'wait' }; drawAccounts(); void call('login', { provider: LABEL[id][kind === 'key' ? 3 : 2], kind }).catch(say); }
function drawAccounts() {
  if (!box) return;
  fill(box, S.models.families.map((f) => {
    const [name, plan] = LABEL[f.id], mine = step?.family === f.id;
    return [h('div.set', h('div', h('span', { style: 'display:flex;align-items:center;gap:10px' }, sq(f.ready ? FAMILY[f.id] : 'line'), name), h('p', f.ready ? f.rests ? 'Limit reached, rests for now' : f.plan ? 'Signed in with your subscription' : 'Signed in with a key' : plan)),
      h('div', { style: 'display:flex;gap:10px' }, f.ready ? h('button.btn', { onclick: () => call('logout', { provider: f.provider }).catch(say) }, 'Sign out') : mine ? h('button.btn', { onclick() { step = null; drawAccounts(); void call('loginStop').catch(() => {}); } }, 'Cancel') : [h('button.btn', { onclick: () => start(f.id, 'key') }, 'Use a key'), h('button.btn', { onclick: () => start(f.id, 'oauth') }, 'Sign in')])), mine && h('div', { style: 'padding:14px 0 18px' }, question())];
  }));
  box.querySelector('input')?.focus();
}
function question() {
  const p = step.prompt, reply = (v) => { step = { ...step, prompt: null, kind: 'wait' }; drawAccounts(); void call('loginAnswer', { value: v }).catch(say); };
  const above = [step.code && h('p', 'Type this code on the page that opened: ', h('button.mono', { style: 'font-size:1.3em', title: 'Copy', onclick: () => copy(step.code).then(() => notice('Copied')) }, step.code)), step.url && h('p.dim', 'The page opened in your browser. ', link(step.url, 'Open it again')), step.text && h('p.dim', step.text)];
  if (!p) return [above, !step.url && !step.code && h('p.dim', 'Waiting')];
  if (p.type === 'select') return [above, h('p', p.message), p.options.map((o) => h('button.row', { style: 'padding-left:0', onclick: () => reply(o.id) }, h('span', o.label), h('span', o.description ?? '')))];
  const field = h('input.field', { type: p.type === 'secret' ? 'password' : 'text', placeholder: p.placeholder ?? '', autocomplete: 'off', 'aria-label': p.message, onkeydown(e) { if (e.key === 'Enter') reply(field.value.trim()); } });
  return [above, h('p', { style: 'margin:8px 0' }, p.message), h('div', { style: 'display:flex;gap:8px' }, field, h('button.btn.go', { onclick: () => reply(field.value.trim()) }, 'Continue'))];
}
on('login-step', (s) => {
  if (!step) return;
  if (s.kind === 'done') { const n = LABEL[step.family][0]; step = null; notice(`${n} is ready`, 'local'); }
  else if (s.kind === 'failed') { step = null; if (s.text) notice(s.text, 'rose'); }
  else if (s.kind === 'auth_url') step = { ...step, url: s.url, text: s.instructions }; else if (s.kind === 'device_code') step = { ...step, code: s.userCode, url: s.verificationUri };
  else if (s.kind === 'prompt') step = { ...step, prompt: s.prompt }; else step = { ...step, text: s.message };
  drawAccounts();
});
on('models', drawAccounts);

let turn = 0;
export function showPage(holder) {
  if (!S.page) { el?.remove(); el = main = box = null; return; }
  if (!el) {
    main = h('main');
    el = h('div.page', { role: 'dialog', 'aria-label': 'Settings' }, h('nav', Object.entries(PAGES).map(([id, name]) => h('button', { 'data-page': id, onclick: () => tell('page', id) }, name))), main, h('button.tool.shut', { title: 'Close  Esc', 'aria-label': 'Close', onclick: () => tell('page', null) }, raw('<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3.5 3.5l9 9M12.500 3.500l-9 9"/></svg>')));
    holder.append(el);
  }
  for (const b of el.querySelectorAll('nav button')) b.classList.toggle('on', b.dataset.page === S.page);
  box = null; main.scrollTop = 0; fillPage();
}
export function fillPage() {
  if (!main) return;
  const id = S.page, mine = ++turn, title = h('h1', PAGES[id] ?? cap(id));
  Promise.resolve(draw[id]()).then((kids) => { if (mine === turn && main) { const top = main.scrollTop; fill(main, title, kids); main.scrollTop = top; } }).catch(say);
}
