// The composer, the list above it, questions, and the status row.
import { ago, base, call, cap, count, EFFORT, FAMILY, fill, h, later, line, MODE, money, native, isMac, SIGNAL, sq } from './kit.js';
import { extreme, meta, on, room, S, tell } from './state.js';
import { diff } from './text.js';
import { egg } from './fx.js';

const NOTE = { Cloud: 'Sent as written', Mask: 'Personal data stays here', Local: 'Nothing leaves this machine' };
const THINKS = { off: 'No thinking', minimal: 'A glance', low: 'Quick', medium: 'Balanced', high: 'Careful', xhigh: 'Very careful', max: 'Everything it has' };
const MODES = { ask: 'Asks before it changes anything', auto: 'Works without asking', plan: 'Plans first, changes nothing' };

const over = h('div'), notices = h('div');
const text = h('textarea', { rows: 1, spellcheck: 'false', 'aria-label': 'Message' });
const pics = h('div.pics', { hidden: true }), found = h('span.pickbtn', { style: 'pointer-events:none' });
const modelBtn = h('button.pickbtn', { title: 'Model  ⌘J', onclick: () => toggle('model', models) }), modeBtn = h('button.pickbtn', { title: 'Mode  ⇧Tab', onclick: () => toggle('mode', modes) }), effortBtn = h('button.pickbtn', { title: 'Effort  ⌘E', onclick: () => toggle('effort', efforts) });
const seg = h('div.seg', { role: 'radiogroup', 'aria-label': 'Privacy' }, ['Cloud', 'Mask', 'Local'].map((l) => h('button', { role: 'radio', title: NOTE[l], onclick: () => level(l), 'data-level': l }, sq(SIGNAL[l]), l)));
const send = h('button.send', { 'aria-label': 'Send', onclick: () => (busyEmpty() ? stop() : submit()) });
export const box = h('div.box', pics, text, h('div.under', modelBtn, modeBtn, effortBtn, found, seg, send));
const folder = h('button.link.cut', { onclick: () => toggle('folder', folders) }), used = h('button.link', { onclick: () => tell('panel', 'context') });
export const dock = h('div.dock', over, notices, box, h('div.foot2', folder, used));

// The one list. `pick` closes it unless it opens another.
let L = null, asked = null, askedAt = 0, typedAt = 0;
export function openList(list) { L = { at: 0, filter: '', ...list }; draw(); }
export function closeList() { if (L) { L = null; draw(); } }
const toggle = (id, open) => { if (L?.id === id) closeList(); else { open(); if (L) L.id = id; } text.focus(); };
const rowsOf = () => { const q = L.filter.toLowerCase(); return q && !L.driven ? L.rows.filter((r) => `${r.name} ${r.note ?? ''} ${r.also ?? ''}`.toLowerCase().includes(q)) : L.rows; };
const row = (r, at, i, pick, over) => h(`button.row${i === at ? '.on' : ''}`, { tabindex: -1, onclick: () => pick(i), onmousemove: () => over(i) }, h('span.name', r.icon, r.sq && sq(r.sq), h('span.cut', r.name)), h('span.cut', r.note ?? ''), r.key ? h('kbd', r.key) : h('span'));

function draw() {
  const a = meta()?.ask;
  if (a && a.id !== asked?.id) { asked = { id: a.id, at: 0 }; askedAt = Date.now(); if (!text.value && Date.now() - typedAt > 700) text.blur(); } else if (!a) asked = null;
  if (L) {
    const rows = rowsOf(); L.at = Math.max(0, Math.min(L.at, rows.length - 1));
    const el = h('div.list', { role: 'listbox' }, (L.title || L.filter) && h('div.q', h('p', L.title ?? '', L.filter && !L.driven ? h('span.dim', `  ${L.filter}`) : null), L.body), rows.length ? rows.map((r, i) => row(r, L.at, i, pick, (n) => { if (L && L.at !== n) { L.at = n; mark(el, n); } })) : h('div.q.dim', L.empty ?? 'Nothing found'));
    swap(el, L.at);
  } else if (a?.rows) {
    const el = h('div.list', { role: 'dialog', 'aria-label': a.title }, h('div.q', h('p', a.title), a.body && h('div.body', a.diff ? diff(a.body) : a.body)), a.rows.map((r, i) => row(r, asked.at, i, answer, (n) => { if (asked && asked.at !== n) { asked.at = n; mark(el, n); } })));
    swap(el, asked.at);
  } else if (a) swap(h('div.list', h('div.q.dim', `Waiting for the host: ${a.title}`)), 0);
  else over.replaceChildren();
}
const mark = (el, n) => el.querySelectorAll('.row').forEach((r, i) => r.classList.toggle('on', i === n));
let lastShape = '';
function swap(el, at) {
  const shape = L ? `l${L.id ?? L.title ?? ''}` : `a${asked?.id}`, top = over.firstChild?.scrollTop ?? 0;
  if (shape === lastShape && over.firstChild) el.style.animation = 'none';
  lastShape = shape; over.replaceChildren(el); el.scrollTop = top;
  el.querySelectorAll('.row')[at]?.scrollIntoView({ block: 'nearest' });
}
function pick(i) { const r = rowsOf()[i], l = L; if (!r) return; L = null; if (!r.quiet) text.focus(); r.run?.(); if (!L) draw(); if (l.driven && !r.keep) { /* the text was only a command */ } }
function answer(i) { const a = meta()?.ask; if (!a?.rows[i] || Date.now() - askedAt < 250) return; void call('answer', { room: S.current, id: a.id, at: i }).catch(say); meta().ask = null; draw(); text.focus(); }

/** Keys while a list or a question is open. True when it was used. */
export function listKeys(e) {
  const a = meta()?.ask, plain = !e.metaKey && !e.ctrlKey && !e.altKey;
  if (L) {
    const n = rowsOf().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { L.at = (L.at + (e.key === 'ArrowDown' ? 1 : n - 1)) % Math.max(1, n); draw(); return true; }
    if (e.key === 'Enter' && !e.shiftKey || (e.key === 'Tab' && L.driven)) { if (!n) { if (L.driven) { closeList(); return false; } return true; } pick(L.at); return true; }
    if (e.key === 'Escape') { closeList(); return true; }
    if (!L.driven && plain && document.activeElement?.tagName !== 'INPUT') {
      if (e.key === 'Backspace') { L.filter = L.filter.slice(0, -1); draw(); return true; }
      if (e.key.length === 1) { L.filter += e.key; L.at = 0; draw(); return true; }
    }
    return false;
  }
  if (!a?.rows || document.activeElement === text && text.value || /^(INPUT|SELECT)$/.test(document.activeElement?.tagName) || (document.activeElement?.tagName === 'TEXTAREA' && document.activeElement !== text)) return false;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { asked.at = (asked.at + (e.key === 'ArrowDown' ? 1 : a.rows.length - 1)) % a.rows.length; draw(); return true; }
  if (e.key === 'Enter') { answer(asked.at); return true; }
  if (e.key === 'Escape') { void call('answer', { room: S.current, id: a.id, at: null }).catch(say); return true; }
  const by = plain ? a.rows.findIndex((r) => r.key === e.key) : -1;
  if (by >= 0 && document.activeElement !== text) { answer(by); return true; }
  return false;
}

// One line above the composer, gone after five seconds.
let gone;
export function notice(words, tone) { if (!words) return; clearTimeout(gone); fill(notices, h('div.notice', { role: 'status' }, tone && sq(tone), h('span', words))); gone = setTimeout(() => notices.replaceChildren(), Math.max(5000, words.length * 70)); }
export const say = (e) => notice(e.message ?? String(e), 'rose');

const busyEmpty = () => !!meta()?.busy && !text.value.trim() && !room()?.pics.length;
const stop = () => call('stop', { room: S.current }).catch(say);
async function submit() {
  const r = room(), words = text.value.trim();
  if (!r || (!words && !r.pics.length)) return;
  if (egg(words)) return setDraft('');
  const command = /^\/(\S+)\s*(.*)$/s.exec(words), hit = command && COMMANDS.find((c) => c.name === `/${command[1]}`);
  if (hit) { setDraft(''); return void hit.run(command[2].trim()); }
  if (!r.visit && !r.meta?.model) { notice('Choose a model first', 'rose'); return models(); }
  if (r.visit && r.visit.role !== 'editor') return notice('You are a viewer in this session', 'dim');
  const images = r.pics; setDraft(''); r.pics = []; drawPics();
  tell('jump');
  try { await call('send', { room: r.id, text: words, images: images.map(({ data, mimeType }) => ({ data, mimeType })) }); } catch (e) { if (S.current === r.id && !text.value) setDraft(words); r.pics = images; drawPics(); say(e); }
}

export function setDraft(words, focus = true) { text.value = words; if (room()) room().draft = words; grow(); check(); buttons(); if (focus) { text.focus(); text.setSelectionRange(words.length, words.length); } }
const grow = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight}px`; };
const check = later(async () => {
  // What the guard would find in this draft, while you can still change your mind.
  const words = text.value, id = S.current;
  if (words.trim().length < 5 || S.level === 'Local') return fill(found);
  const types = Object.keys(await call('check', { text: words }).catch(() => ({})));
  if (text.value !== words || S.current !== id) return;
  const NAMES = { EMAIL: 'email', PHONE: 'phone', USER: 'user name', KEY: 'key', HOST: 'host', CARD: 'card' };
  fill(found, types.length ? [sq(SIGNAL[S.level]), h('span', `${types.map((t) => NAMES[t] ?? t).slice(0, 3).join(', ')}${types.length > 3 ? ` and ${types.length - 3} more` : ''} ${S.level === 'Mask' ? (types.length > 1 ? 'stay here' : 'stays here') : 'sent as written'}`)] : []);
}, 260);
let typing = false; const quiet = later(() => { typing = false; void call('typing', { room: S.current, on: false }).catch(() => {}); }, 2500);
text.oninput = () => {
  typedAt = Date.now(); const r = room(); if (r) r.draft = text.value; grow(); buttons(); check();
  if (r?.visit) { if (!typing) { typing = true; void call('typing', { room: r.id, on: true }).catch(() => {}); } quiet(); }
  const at = text.selectionStart, before = text.value.slice(0, at), file = /(?:^|\s)@([^\s@]*)$/.exec(before);
  if (/^\/\S*$/.test(text.value)) { const q = text.value.toLowerCase(), rows = COMMANDS.filter((c) => c.name.startsWith(q)); if (rows.length) return openList({ id: 'commands', driven: true, rows: rows.map((c) => ({ ...c, run: () => { setDraft(''); void c.run(''); } })) }); }
  if (file && !r?.visit) return void files(file[1], at);
  if (L?.driven) closeList();
};
let asks = 0;
async function files(q, at) {
  const n = ++asks, list = await call('files', { room: S.current, query: q }).catch(() => []);
  if (n !== asks) return;
  if (!list.length) { if (L?.driven) closeList(); return; }
  openList({ id: 'files', driven: true, rows: list.map((f) => ({ name: base(f), note: f, run() { const head = text.value.slice(0, at - q.length), rest = text.value.slice(at); setDraft(`${head}${f} ${rest}`); text.setSelectionRange(head.length + f.length + 1, head.length + f.length + 1); } })) });
}
text.onkeydown = (e) => {
  if (e.isComposing) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); }
  if (e.key === 'ArrowUp' && !text.value) { const last = [...(room()?.items.values() ?? [])].findLast((i) => i.kind === 'you' && !i.who); if (last) { e.preventDefault(); setDraft(last.text); } }
};
export function addImages(list) {
  for (const f of list) if (/^image\/(png|jpeg|gif|webp)$/.test(f.type) && f.size < 6e6) { const r = new FileReader(); r.onload = () => { room()?.pics.push({ mimeType: f.type, url: r.result, data: r.result.split(',')[1] }); drawPics(); if (S.level === 'Mask') notice('Pictures cannot be masked. They are blocked at the level Mask', 'mask'); }; r.readAsDataURL(f); }
}
text.onpaste = (e) => { const list = [...e.clipboardData.files]; if (list.length) { e.preventDefault(); addImages(list); } };
function drawPics() { const list = room()?.pics ?? []; pics.hidden = !list.length; fill(pics, list.map((p, i) => h('button', { title: 'Remove', onclick() { list.splice(i, 1); drawPics(); } }, h('img', { src: p.url, alt: '' })))); buttons(); }

// Lists behind the buttons.
export function models() {
  const set = (m) => () => call('model', { room: S.current, provider: m.provider, id: m.id }).catch(say), now = room()?.visit ? null : meta()?.model;
  const rowOf = (m, tone) => ({ name: m.name, also: m.provider, sq: now?.id === m.id && now.provider === m.provider ? 'ink' : tone, note: m.local ? 'This machine' : [m.window && `${count(m.window)} context`, m.in && `${money(m.in)} in, ${money(m.out)} out`].filter(Boolean).join('   '), run: set(m) });
  const { families, local, other } = S.models, rows = [];
  if (S.level !== 'Local') for (const f of families) rows.push(...(f.ready ? (f.allow === 'off' ? [] : f.models.map((m) => rowOf(m, FAMILY[f.id]))) : [{ name: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' }[f.id], sq: FAMILY[f.id], note: 'Sign in', run: () => tell('login', f.id) }]));
  rows.push(...local.map((m) => rowOf(m, 'dim')), ...(S.level === 'Local' ? [] : other.map((m) => rowOf(m, 'violet'))));
  openList({ id: 'model', rows, at: Math.max(0, rows.findIndex((r) => r.sq === 'ink')), empty: S.level === 'Local' ? 'No local model runs. Start Ollama, llama.cpp or LM Studio' : 'No model' });
}
const modes = () => openList({ id: 'mode', at: ['ask', 'auto', 'plan'].indexOf(meta()?.mode), rows: Object.entries(MODES).map(([m, note]) => ({ name: cap(m), note, sq: MODE[m], run: () => mode(m) })) });
const mode = (m) => call('mode', { room: S.current, mode: m }).catch(say);
export const nextMode = () => { const all = ['ask', 'auto', 'plan']; if (meta() && !room().visit) void mode(all[(all.indexOf(meta().mode) + 1) % 3]); };
export function efforts() { const m = meta(); openList({ id: 'effort', at: Math.max(0, m?.efforts.indexOf(m.effort) ?? 0), empty: 'This model has one effort', rows: (m?.efforts ?? []).map((e) => ({ name: cap(e), note: THINKS[e], sq: EFFORT[e], run: () => call('effort', { room: S.current, effort: e }).catch(say) })) }); }
export async function level(l) {
  try { const r = await call('level', { level: l, room: S.current }); notice(NOTE[l], SIGNAL[l]); if (r?.none) { notice('No local model runs. Start Ollama, llama.cpp or LM Studio', 'local'); tell('panel', 'local'); } } catch (e) { say(e); }
}
export async function chooseFolder() { return isMac ? native('folder') : call('folder'); }
export function folders() { openList({ id: 'folder', title: 'New session in', rows: [...S.folders.map((f) => ({ name: base(f), note: f.replace(S.home, '~'), run: () => tell('new', f) })), { name: 'Another folder', note: 'Choose', run: async () => { const f = await chooseFolder(); if (f) tell('new', f); } }] }); }
export async function rewind() {
  const id = S.current, list = await call('points', { room: id }).catch(() => []);
  openList({ id: 'rewind', title: 'Back to before', empty: 'Nothing to go back to', rows: list.map((p) => ({ name: p.text, note: ago(p.at), async run() {
    const changed = await call('since', { room: id, id: p.id }).catch(() => []), go = (files) => async () => { try { setDraft(await call('rewind', { room: id, id: p.id, files })); } catch (e) { say(e); } };
    openList({ id: 'rewind2', title: p.text, rows: [...(changed.length ? [{ name: 'Conversation and files', note: `${changed.length} ${changed.length === 1 ? 'file goes' : 'files go'} back`, run: go(true) }] : []), { name: 'Conversation', note: 'files stay as they are', run: go(false) }, { name: 'Cancel' }] });
  } })) });
}
const compact = () => call('compact', { room: S.current }).catch(say);

export const COMMANDS = [
  { name: '/plan', note: 'Plan first, change nothing', run: () => mode(meta()?.mode === 'plan' ? 'ask' : 'plan') },
  { name: '/model', note: 'Choose the model', run: models }, { name: '/effort', note: 'How hard it thinks', run: efforts }, { name: '/mode', note: 'Ask, auto or plan', run: modes },
  { name: '/mask', note: 'Cloud, mask or local', run: () => openList({ id: 'mask', at: ['Cloud', 'Mask', 'Local'].indexOf(S.level), rows: Object.entries(NOTE).map(([l, note]) => ({ name: l, note, sq: SIGNAL[l], run: () => level(l) })) }) },
  { name: '/rewind', note: 'Back to a checkpoint', run: rewind }, { name: '/compact', note: 'Fold older turns', run: compact }, { name: '/tasks', note: 'Background work', run: () => call('tasks', { room: S.current }).catch(say) },
  { name: '/changes', note: 'What changed on disk', run: () => tell('panel', 'changes') }, { name: '/context', note: 'What the model sees', run: () => tell('panel', 'context') }, { name: '/notes', note: 'What the project remembers', run: () => tell('panel', 'notes') },
  { name: '/usage', note: 'Tokens, price and time', run: () => tell('panel', 'usage') }, { name: '/ledger', note: 'What left this machine', run: () => tell('panel', 'ledger') }, { name: '/share', note: 'Work with others', run: () => tell('panel', 'people') }, { name: '/join', note: 'Enter a friend\'s session', run: (code) => tell('join', code) },
  { name: '/new', note: 'New session', run: () => tell('new') }, { name: '/login', note: 'Sign in to a model', run: () => tell('page', 'models') }, { name: '/settings', note: 'Everything else', run: () => tell('page', 'general') },
];

export function buttons() {
  const r = room(), m = r?.meta, v = r?.visit;
  fill(modelBtn, v ? v.pays || 'Your model' : m?.model?.label ?? 'Choose a model');
  modeBtn.hidden = effortBtn.hidden = !m || !!v; effortBtn.hidden ||= (m?.efforts.length ?? 0) < 2;
  if (m && !v) {
    fill(modeBtn, m.mode !== 'ask' && sq(MODE[m.mode]), cap(m.mode));
    fill(effortBtn, !/^(off|minimal|max)$/.test(m.effort) && sq(EFFORT[m.effort]), h(`span.effort${m.effort === 'max' && S.settings.effects ? '.max' : ''}`, cap(m.effort)));
  }
  box.classList.toggle('aurora', !!m && !v && m.effort === 'max' && m.efforts.includes('max') && !!S.settings.effects);
  tell('extreme', !v && extreme(m) && !!S.settings.effects);
  for (const b of seg.children) { const now = b.dataset.level === S.level; b.classList.toggle('on', now); b.setAttribute('aria-checked', now); }
  const halt = busyEmpty(); send.replaceChildren(line(halt ? 'stop' : 'up')); send.setAttribute('aria-label', halt ? 'Stop' : 'Send'); send.disabled = !halt && !text.value.trim() && !r?.pics.length;
  fill(folder, m ? m.cwd.replace(S.home, '~') : 'Choose a folder');
  const c = m?.context; fill(used, c?.percent >= 80 && h('i.sq', { c: 'rose', style: 'display:inline-block;margin-right:8px;transform:translateY(-1px)' }), `${c?.percent ?? 0}%`);
}
export function showDock() { L = null; const r = room(); text.value = r?.draft ?? ''; grow(); drawPics(); draw(); fill(found); check(); text.focus(); }
export const focus = () => text.focus();
on('meta', () => { buttons(); if (!L || meta()?.ask) draw(); });
on('level settings models', () => { buttons(); check(); if (L?.id === 'model') models(); });
