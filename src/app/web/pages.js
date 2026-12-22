// Settings: sections on the left, rows on the right, drawn from the table in src/settings.ts.
import { ago, base, call, cap, FAMILY, fill, h, native, raw, sq, until } from './kit.js';
import { on, S, tell } from './state.js';
import { chooseFolder, notice, say } from './composer.js';
import { icon, SPECIES } from './species.js';
import { copy, limitsView, orderList, select, toggle, usageView } from './side.js';
import { drawPapers } from './papers.js';
import { drawDevices, leaveDevices } from './devices.js';
import { noot } from './sound.js';
import { link } from './text.js';

const PAGES = { profile: 'Profile', general: 'General', models: 'Models', accounts: 'Accounts', permissions: 'Permissions', agents: 'Agents', hooks: 'Hooks', mcp: 'MCP servers', plugins: 'Plugins', sharing: 'Sharing', context: 'Context', usage: 'Usage' };
let el = null, main = null;
const save = (key, value) => { S.settings[key] = value; return call('set', { key, value }).catch((e) => { say(e); fillPage(); }); };
export const setRow = (name, help, control) => h('div.set', h('div', name, help && h('p', help)), control);

function control(s) {
  const v = S.settings[s.key];
  if (s.kind === 'switch') return toggle(v, (x) => save(s.key, x), s.label);
  if (s.key === 'sound') return h('div', { style: 'display:flex;gap:16px;align-items:center' }, h('button.link', { onclick: () => noot('ask') }, 'Waits'), h('button.link', { onclick: () => noot('done') }, 'Done'), select(s.options.map((o) => [o.value, o.label]), v, (x) => { void save(s.key, x); if (x !== 'off') noot('done'); }, { 'aria-label': s.label }));
  if (s.kind === 'choice') return select(s.options.map((o) => [o.value, o.label]), v, (x) => save(s.key, x), { 'aria-label': s.label });
  if (s.kind === 'number') return h('input', { type: 'number', min: s.min, max: s.max, value: v, 'aria-label': s.label, onchange(e) { const n = Math.round(Math.max(s.min, Math.min(s.max, +e.target.value || s.def))); e.target.value = n; void save(s.key, n); } });
  return h('input', { type: 'text', maxlength: 40, value: v, 'aria-label': s.label, onchange(e) { const t = e.target.value.trim(); if (t) void save(s.key, t); else e.target.value = v; } });
}
const rows = (page, skip = () => false) => { const out = []; let group; for (const s of S.spec) if (s.page === page && !skip(s)) { if (s.group !== group) { group = s.group; if (group) out.push(h('h4', group)); } out.push(setRow(s.label, s.help, control(s))); } return out; };

const draw = {
  profile: () => [rows('profile', (s) => s.key !== 'name'), h('h4', 'Penguin'), birds()],
  general: () => [rows('general'), versionRow(), h('h4', 'Guide'), setRow('Show every guide again', '? shows the one for the screen you are on', h('button.btn', { async onclick() { await call('seen', { reset: true }); S.seen = []; tell('page', null); tell('guide', true); } }, 'Show again'))],
  models: () => [h('h4', 'Accounts'), accounts(), rows('models')],
  accounts: () => { const [first, ...own] = rows('accounts', (s) => s.key === 'relay.order' || s.key.startsWith('budget.')), order = S.settings['relay.order'].split(',').map((x) => ({ id: x.replace(/^-/, ''), on: !x.startsWith('-') })), of = (id) => S.limits.find((l) => l.id === id);
    return [h('h4', 'Used so far'), limitsView(true), h('h4', 'Switching'), first, own, h('h4', 'Who goes on, from the top'),
      orderList(order.map(({ id, on }) => { const l = of(id), signs = { anthropic: 'claude', 'openai-codex': 'chatgpt', openai: 'chatgpt', 'google-ai-ultra': 'gemini', google: 'gemini' }[id]; return { id, on, name: l?.name ?? id, note: l?.rest ? `Rests for ${until(l.rest)}` : l?.ready ? 'Ready' : id === 'local' ? 'No local model runs' : 'Not signed in', more: !l?.ready && signs && h('button.link', { onclick: () => signIn(signs, /^(openai|google)$/.test(id) ? 'key' : 'oauth') }, 'Sign in') }; }), (list) => save('relay.order', list.map((x) => (x.on ? '' : '-') + x.id).join())),
      rows('accounts', (s) => !s.key.startsWith('budget.')), h('p.dim', { style: 'margin-top:22px' }, 'One session can differ: /limits. Penguin keeps one account for each line.')]; },
  permissions: () => [rows('permissions'), h('p.dim', { style: 'margin-top:22px' }, 'Plan mode changes nothing. Auto mode still asks before it writes outside the folder, opens a page or uses a server.')],
  agents: () => Object.entries(SPECIES).map(([id, s]) => { const of = (k) => control(S.spec.find((x) => x.key === `agent.${id}${k}`)); return h('div.set', raw(icon(id, 30)), h('div.grow', s.name, h('p', s.does)), h('div', { style: 'display:flex;gap:10px' }, of('.model'), of('.effort'), of(''))); }),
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
  async plugins() {
    const list = await call('plugins'), done = (l) => { S.plugins = l; tell('plugins'); return fillPage(); }, run = (what, a) => { notice('Changing', 'mask'); return call(what, a).then((l) => { notice(''); return done(l); }, (e) => { say(e); fillPage(); }); };
    const from = h('input.field', { placeholder: 'Folder, or https:// git address', spellcheck: 'false', onkeydown(e) { if (e.key === 'Enter') add(); } }), add = () => { if (from.value.trim()) run('pluginAdd', { from: from.value }); };
    // What it can run is said in full before it is switched on.
    const brings = (p) => [...p.commands.map((c) => ['Command', `/${c.name}`]), ...p.panels.map((x) => ['Panel', x.name]), ...p.hooks.map((x) => ['Runs', x.run]), ...p.mcp.map((s) => ['Server', s.url ?? [s.command, ...s.args].join(' ')])];
    return [list.length ? list.map((p) => h('div.set', h('div.grow', p.name, h('p', p.wrong ?? p.about), brings(p).map(([k, v]) => h('p.brings', h('span', k), h('code', v)))), h('div', { style: 'display:flex;gap:18px;align-items:center' }, h('button.link', { onclick: () => run('pluginRemove', { name: p.name }) }, 'Remove'), toggle(p.on, (on) => run('pluginSet', { name: p.name, on }), p.name)))) : h('p.dim', 'None yet'),
      h('h4', 'New plugin'), h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, from, h('button.btn', { onclick: add }, 'Add')),
      h('p.dim', { style: 'margin-top:14px' }, 'A new plugin is off. What it runs has your rights on this Mac.')];
  },
  sharing: () => rows('sharing'),
  context: () => [rows('context'), h('p.dim', { style: 'margin-top:22px' }, 'The core of a project is .penguin/rookery/core.md. It is always sent, to every model.')],
  usage: async () => [h('h4', { style: 'margin-top:0' }, 'Limits'), limitsView(true), h('h4', 'Used'), await usageView(true)],
};
/** The version, and what is known of the next one. */
const versionRow = () => {
  const u = S.update; if (!u || u.state === 'off') return setRow('Version', null, h('span.dim', u?.version ?? ''));
  const says = { none: u.asked ? 'Nothing newer' : null, checks: 'Asking GitHub', loads: `Loading ${u.next}`, ready: `${u.next} is ready`, failed: u.text }[u.state];
  return setRow(`Version ${u.version}`, says, u.state === 'ready' ? h('button.btn', { onclick: () => native('restart') }, 'Restart') : h('button.btn', { disabled: u.state === 'checks' || u.state === 'loads', onclick: () => call('updateCheck').catch(say) }, 'Check now'));
};
on('update', () => { if (S.page === 'general') fillPage(); });
const TONES = { ink: 'White', cloud: 'Amber', mask: 'Blue', local: 'Green', violet: 'Violet', rose: 'Rose' };
/** Your penguin: five shapes, and each in six tones. */
const birds = () => {
  const box = h('div'), pick = (key, value) => () => { void save(key, value); tell('settings'); go(); };
  const cell = (key, id, art, name) => { const on = S.settings[key] === id; return h(`button${on ? '.on' : ''}`, { 'aria-pressed': on, onclick: pick(key, id) }, art, name); };
  const go = () => { const { bird, tone } = S.settings; fill(box, h('div.birds', { style: 'margin-top:10px' }, Object.entries(SPECIES).map(([id, s]) => cell('bird', id, raw(icon(id, 40, tone)), s.name))), h('div.birds.tones', Object.entries(TONES).map(([id, name]) => cell('tone', id, raw(icon(bird, 26, id)), name)))); };
  go(); return box;
};
export { birds };

// Sign-in. pi talks to the provider; what it asks is shown here.
let step = null, box = null;
const LABEL = { claude: ['Claude', 'Pro or Max', 'anthropic', 'anthropic'], chatgpt: ['ChatGPT', 'Plus or Pro', 'openai-codex', 'openai'], gemini: ['Gemini', 'Google AI Ultra', 'google-ai-ultra', 'google'] };
export function accounts() { box = h('div'); drawAccounts(); return box; }
export const signIn = (id, kind = 'oauth') => { tell('page', 'models'); start(id, kind); };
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
on('limits', () => { if ((S.page === 'accounts' || S.page === 'usage') && !el.contains(document.activeElement)) fillPage(); });

// Scheduled tasks: a page of its own, opened from the left.
const EVERY = { once: 'Once', hour: 'Every hour', day: 'Every day', weekdays: 'Every weekday', week: 'Every week' }, DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
let form = null;
const when = (t) => (t.every === 'once' ? `${new Date(`${t.date}T12:00`).toLocaleDateString('en', { day: 'numeric', month: 'short' })} at ${t.at}` : t.every === 'hour' ? `Every hour at ${t.at.slice(2)}` : `${t.every === 'week' ? `Every ${DAYS[t.day]}` : EVERY[t.every]} at ${t.at}`);
const stored = (list) => { S.tasks = list; fillPage(); tell('tasks'); };
function taskRow(t) {
  const l = t.last, says = l && { runs: 'Runs now', done: `Done ${ago(l.at)} ago`, failed: `Failed ${ago(l.at)} ago`, missed: `Missed ${ago(l.at)} ago` }[l.state].replace('now ago', 'just now');
  return h('div.set.task', h('div.grow', h('button', { onclick() { form = { ...t }; fillPage(); }, title: 'Edit' }, t.name), h('p.cut', [when(t), base(t.cwd), t.on && t.next && `next in ${until(t.next)}`].filter(Boolean).join('   ')), l && h('p.last', { title: l.text }, sq({ runs: 'ink', done: 'local', failed: 'rose', missed: 'cloud' }[l.state]), l.session ? h('button.link', { onclick: () => tell('go', l.session) }, says) : h('span', says), l.text && h('span.cut', l.text))),
    h('div', { style: 'display:flex;gap:18px;align-items:center' }, h('button.link', { disabled: l?.state === 'runs', onclick: () => call('scheduleRun', { id: t.id }).then(stored, say) }, 'Run now'), toggle(t.on, (on) => call('scheduleSave', { ...t, on }).then(stored, (e) => { say2(e); fillPage(); }), t.name)));
}
let wrong = '';
const say2 = (e) => { wrong = e.message; fillPage(); };
function taskForm() {
  const f = form, set = (k) => (v) => { f[k] = v; fillPage(); }, day = new Date(), typed = (k) => (e) => { f[k] = e.target.value; };
  const places = [...new Set([f.cwd, ...S.folders].filter(Boolean))].map((x) => [x, x.replace(S.home, '~')]);
  f.date ||= `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const save = () => { wrong = ''; call('scheduleSave', f).then((l) => { form = null; stored(l); }, say2); };
  return [h('textarea.field.prompt', { rows: 5, value: f.prompt, placeholder: 'What should it do? Update the dependencies, run the tests and tell me what broke', 'aria-label': 'Task', oninput: typed('prompt') }),
    setRow('Name', 'Also the title of its sessions', h('input', { type: 'text', maxlength: 60, value: f.name, 'aria-label': 'Name', oninput: typed('name') })),
    setRow('Folder', null, h('div', { style: 'display:flex;gap:10px' }, places.length > 0 && select(places, f.cwd, set('cwd')), h('button.btn', { async onclick() { const to = await chooseFolder().catch(() => null); if (to) set('cwd')(to); } }, 'Choose'))),
    setRow('When', null, h('div', { style: 'display:flex;gap:10px' }, select(Object.entries(EVERY), f.every, set('every')), f.every === 'week' && select(DAYS.map((d, i) => [String(i), d]), String(f.day), (v) => set('day')(+v)), f.every === 'once' && h('input.field', { type: 'date', value: f.date, 'aria-label': 'Date', style: 'width:auto', onchange: typed('date') }), h('input.field', { type: 'time', value: f.at, 'aria-label': f.every === 'hour' ? 'Minute' : 'Time', style: 'width:auto', onchange: typed('at') }))),
    setRow('Mode', { ask: 'Waits for you before it changes anything', auto: 'Works without asking', plan: 'Changes nothing' }[f.mode], select([['ask', 'Ask'], ['plan', 'Plan'], ['auto', 'Auto']], f.mode, set('mode'))),
    setRow('Catch up', 'Run once when Penguin opens again, if it was closed', toggle(f.late, (v) => { f.late = v; }, 'Catch up')),
    wrong && h('p', { style: 'display:flex;gap:10px;align-items:baseline;margin-top:16px' }, sq('rose'), wrong),
    h('div.btns', { style: 'margin-top:22px' }, h('button.btn.go', { onclick: save }, 'Save'), h('button.btn', { onclick() { form = null; wrong = ''; fillPage(); } }, 'Cancel'), f.id && h('button.btn', { style: 'margin-left:auto', onclick: () => call('scheduleRemove', { id: f.id }).then((l) => { form = null; stored(l); }, say2) }, 'Remove'))];
}
draw.schedule = () => (form ? taskForm() : [
  S.tasks.map(taskRow), !S.tasks.length && h('p.dim', 'Nothing planned. A task is a message, a folder and a time.'),
  wrong && h('p', { style: 'display:flex;gap:10px;align-items:baseline;margin-top:16px' }, sq('rose'), wrong),
  h('div.btns', { style: 'margin-top:22px' }, h('button.btn.go', { onclick() { wrong = ''; form = { name: '', prompt: '', cwd: S.last ?? S.folders[0] ?? '', every: 'day', at: '09:00', day: 1, date: '', mode: 'ask', on: true, late: true }; fillPage(); main.querySelector('textarea')?.focus(); } }, 'New task')),
  h('p.dim', { style: 'margin-top:22px' }, 'Each run is a session of its own, with the level and the rights you set. Tasks run while Penguin is open.')]);
on('tasks-heard', () => { if (S.page === 'schedule' && !form) fillPage(); });

draw.files = () => drawPapers(fillPage);
const machines = () => { if (S.page === 'devices') fillPage(); };
draw.devices = () => drawDevices(machines);
on('machines', () => { if (!main?.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') machines(); });

/** Pages that stand alone, opened from the left column. */
const SOLO = { schedule: 'Scheduled', files: 'Context', devices: 'Devices' };
let turn = 0;
export function showPage(holder) {
  if (S.page !== 'devices') leaveDevices();
  const kind = SOLO[S.page] ? 'solo' : 'page';
  if (!S.page || (el && el.dataset.kind !== kind)) { el?.remove(); el = main = box = form = null; wrong = ''; if (!S.page) return; }
  if (!el) {
    main = h('main');
    el = h(`div.page${kind === 'solo' ? '.solo' : ''}`, { role: 'dialog', 'data-kind': kind, 'aria-label': SOLO[S.page] ?? 'Settings' }, kind === 'page' && h('nav', Object.entries(PAGES).map(([id, name]) => h('button', { 'data-page': id, onclick: () => tell('page', id) }, name))), main, h('button.tool.shut', { title: 'Close  Esc', 'aria-label': 'Close', onclick: () => tell('page', null) }, raw('<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3.5 3.5l9 9M12.500 3.500l-9 9"/></svg>')));
    holder.append(el);
  }
  el.setAttribute('aria-label', SOLO[S.page] ?? 'Settings');
  for (const b of el.querySelectorAll('nav button[data-page]')) b.classList.toggle('on', b.dataset.page === S.page);
  box = form = null; main.scrollTop = 0; main.dataset.of = S.page; fillPage();
}
export function fillPage() {
  if (!main) return;
  const id = S.page, mine = ++turn, title = h('h1', id === 'schedule' && form ? form.id ? 'Edit task' : 'New task' : SOLO[id] ?? PAGES[id] ?? cap(id));
  Promise.resolve(draw[id]()).then((kids) => { if (mine === turn && main) { const top = main.scrollTop; fill(main, title, kids); main.scrollTop = top; } }).catch(say);
}
