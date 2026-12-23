// The composer, the list above it, questions, and the status row.
import { ago, base, call, cap, count, EFFORT, FAMILY, fill, h, spanOf, later, line, MODE, money, native, isMac, own, SIGNAL, sq, t } from './kit.js';
import { extreme, loose, meta, modelsOf, ofProject, on, room, S, tell, tidy } from './state.js';
import { diff } from './text.js';
import { egg } from './fx.js';

const NOTE = { Cloud: 'Sent as written', Mask: 'Personal data stays here', Local: 'Nothing leaves this machine' };
const THINKS = { off: 'No thinking', minimal: 'A glance', low: 'Quick', medium: 'Balanced', high: 'Careful', xhigh: 'Very careful', max: 'Everything it has', agentic: 'Works through agents' };
/** What the mode Ask means with your permissions: some things you may have allowed for good. */
export function asksFirst(all = 'Asks before it changes anything') { const edit = S.settings['may.edit'] === 'allow', run = S.settings['may.run'] === 'allow'; return edit && run ? 'Edits and runs, as you allowed' : edit ? 'Edits, asks before commands' : run ? 'Runs commands, asks before edits' : all; }
const MODES = { plan: 'Plans first, changes nothing', get ask() { return asksFirst(); }, auto: 'Works without asking', bypass: 'Asks nothing at all' };

const over = h('div'), notices = h('div');
const text = h('textarea', { rows: 1, spellcheck: 'false', 'aria-label': 'Message' });
const pics = h('div.pics', { hidden: true }), clipBtn = h('button.pickbtn', { title: 'Attach', 'aria-label': 'Attach', onclick: () => toggle('attach', attach) }, line('plus', 14)), found = h('span.pickbtn', { style: 'pointer-events:none' });
const modelBtn = h('button.pickbtn', { title: 'Model  ⌘J', onclick: () => toggle('model', models) }), modeBtn = h('button.pickbtn', { title: 'Mode  ⇧Tab', onclick: () => toggle('mode', modes) }), effortBtn = h('button.pickbtn', { title: 'Effort  ⌘E', onclick: () => toggle('effort', efforts) });
const seg = h('div.seg', { role: 'radiogroup', 'aria-label': 'Privacy' }, ['Cloud', 'Mask', 'Local'].map((l) => h('button', { role: 'radio', title: NOTE[l], onclick: () => level(l), 'data-level': l }, sq(SIGNAL[l]), l)));
const tab = h('button.tab', { tabindex: -1, hidden: true, 'aria-label': 'Use this message', onclick: () => take() }, 'Tab');
const send = h('button.send', { 'aria-label': 'Send', onclick: () => (busyEmpty() ? stop() : submit()) });
export const box = h('div.box', pics, text, tab, h('div.under', clipBtn, modelBtn, modeBtn, effortBtn, found, seg, send));
const folder = h('button.link.cut', { onclick: () => toggle('folder', folders) }), used = h('button.link', { onclick: () => tell('panel', 'context') });
export const dock = h('div.dock', over, notices, box, h('div.foot2', folder, used));

// The one list. `pick` closes it unless it opens another.
let L = null, asked = null, askedAt = 0, typedAt = 0;
export function openList(list) { L = { at: 0, filter: '', ...list }; draw(); }
export function closeList() { if (L) { L = null; draw(); } }
const toggle = (id, open) => { if (L?.id === id) closeList(); else { open(); if (L) L.id = id; } text.focus(); };
const rowsOf = () => { const q = L.filter.toLowerCase(); return q && !L.driven ? L.rows.filter((r) => `${r.name} ${r.note ?? ''} ${r.also ?? ''}`.toLowerCase().includes(q)) : L.rows; };
const row = (r, at, i, pick, over) => h(`button.row${i === at ? '.on' : ''}`, { tabindex: -1, onclick: () => pick(i), onmousemove: () => over(i) }, h(`span.name${r.note ? '' : '.alone'}`, r.icon, r.sq && sq(r.sq), h('span.cut', r.name)), r.note && h('span.cut', r.note), r.key ? h('kbd', r.key) : h('span'));

function draw() {
  const a = meta()?.ask;
  if (a && a.id !== asked?.id) { asked = { id: a.id, at: 0, on: new Set() }; askedAt = Date.now(); if (!text.value && Date.now() - typedAt > 700) text.blur(); } else if (!a) asked = null;
  if (L) {
    const rows = rowsOf(); L.at = Math.max(0, Math.min(L.at, rows.length - 1));
    const el = h('div.list', { role: 'listbox' }, (L.title || L.filter) && h('div.q', h('p', L.title ?? '', L.filter && !L.driven ? h('span.dim', `  ${L.filter}`) : null), L.body), rows.length ? rows.map((r, i) => row(r, L.at, i, pick, (n) => { if (L && L.at !== n) { L.at = n; mark(el, n); } })) : h('div.q.dim', L.empty ?? 'Nothing found'));
    swap(el, L.at);
  } else if (a?.rows) {
    const el = h('div.list.asks', { role: 'dialog', 'aria-label': a.title }, h('div.q', h('div.turn', h('p', own(a.title)), a.step && h('span.dim', `${a.step[0]} of ${a.step[1]}`), a.step?.[0] > 1 && h('button.link', { tabindex: -1, onclick: () => reply({ at: [], back: true }) }, 'Back')), a.body && h('div.body', a.diff ? diff(a.body) : a.body)), a.rows.map((r, i) => row(a.many ? { ...r, icon: h(`i.tickbox${asked.on.has(i) ? '.on' : ''}`) } : r, asked.at, i, answer, (n) => { if (asked && asked.at !== n) { asked.at = n; mark(el, n); } })), a.many && h('div.q.dim', 'Space ticks, Enter confirms', h('button.link', { tabindex: -1, onclick: confirm }, 'Done')));
    swap(el, asked.at);
  } else if (a) swap(h('div.list.asks', h('div.q.dim', `Waiting for the host: ${a.title}`)), 0);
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
/** An answer that is more than one row. */
function reply(more) { const a = meta()?.ask; if (!a) return; void call('answer', { room: S.current, id: a.id, at: null, more }).catch(say); meta().ask = null; draw(); hint(); text.focus(); }
const confirm = () => reply({ at: asked.on.size ? [...asked.on].sort() : [asked.at] });
function answer(i) { const a = meta()?.ask; if (!a?.rows[i] || Date.now() - askedAt < 250) return; if (a.many) { asked.at = i; asked.on.has(i) ? asked.on.delete(i) : asked.on.add(i); return draw(); } void call('answer', { room: S.current, id: a.id, at: i }).catch(say); meta().ask = null; draw(); text.focus(); }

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
  if (e.key === 'Enter') { if (Date.now() - askedAt >= 250) a.many ? confirm() : answer(asked.at); return true; }
  if (e.key === ' ' && a.many) { answer(asked.at); return true; }
  if (e.key === 'ArrowLeft' && a.step?.[0] > 1) { reply({ at: [], back: true }); return true; }
  if (e.key === 'Escape') { void call('answer', { room: S.current, id: a.id, at: null }).catch(say); return true; }
  const by = plain ? a.rows.findIndex((r) => r.key === e.key) : -1;
  if (by >= 0 && document.activeElement !== text) { answer(by); return true; }
  return false;
}

// One line above the composer, gone after five seconds.
let gone;
export function notice(words, tone, page) { clearTimeout(gone); if (!words) return notices.replaceChildren(); fill(notices, h('div.notice', { role: 'status' }, tone && sq(tone), h('span', words), page && h('button.link', { onclick() { notices.replaceChildren(); tell('page', page); } }, 'Open'))); gone = setTimeout(() => notices.replaceChildren(), Math.max(5000, words.length * 70)); }
export const say = (e) => notice(e.message ?? String(e), 'rose');

const busyEmpty = () => !!meta()?.busy && !text.value.trim() && !room()?.pics.length && !room()?.files.length;
/** Ends the run. What still waited comes back into the draft. */
export async function halt() { const id = S.current, back = await call('stop', { room: id }).catch(say); if (back?.length && S.current === id) before(back.join('\n\n')); }
const stop = halt;
/** Puts something above what you already wrote. */
const before = (words) => { const old = text.value.trim(); setDraft(old ? `${words}\n\n${old}` : words); };
on('take', before);
// A long answer is quoted by its beginning: the agent knows the rest.
on('reply', (words) => { const all = words.trim(), some = all.split('\n').filter((l) => l.trim()).slice(0, 4).join('\n'), part = some.length > 280 ? `${some.slice(0, 280).trimEnd()} …` : some.length < all.replace(/\n\s*\n/g, '\n').length ? `${some} …` : some; before(`${part.split('\n').map((l) => `> ${l}`.trimEnd()).join('\n')}\n\n`); });
async function submit() {
  if (hearing !== null) void dictate();
  const r = room(), words = text.value.trim();
  if (!r || (!words && !r.pics.length && !r.files.length)) return;
  // While a question of the agent is open, what you write is the answer.
  if (words && !r.visit && r.meta?.ask?.words) { const at = asked ? [...asked.on].sort() : []; setDraft(''); return reply({ at, text: words }); }
  if (egg(words)) return setDraft('');
  const command = /^\/(\S+)\s*(.*)$/s.exec(words), hit = command && commands().find((c) => c.name === `/${command[1]}`);
  if (hit) { setDraft(''); return void hit.run(command[2].trim()); }
  if (!ready(r)) return;
  const images = r.pics, files = r.files; setDraft(''); r.pics = []; r.files = []; drawPics();
  if (!await post(r, words, images, files)) { if (S.current === r.id && !text.value) setDraft(words); r.pics = images; r.files = files; drawPics(); }
}
/** Whether this session can take a message now. Says why not. */
export function ready(r) {
  if (!r.visit && !r.meta?.model) { notice('Choose a model first', 'rose'); models(); return false; }
  if (r.visit && r.visit.role !== 'editor') { notice('You are a viewer in this session', 'dim'); return false; }
  return true;
}
/** Sends a message. False when it did not go out. */
export async function post(r, words, images = [], files = []) {
  tell('jump');
  try { await call('send', { room: r.id, text: words, images: images.map(({ data, mimeType }) => ({ data, mimeType })), files: files.map((f) => f.path) }); return true; } catch (e) { say(e); return false; }
}

// What you will probably write next, in grey. Rules on this side decide it, no model is asked. Tab takes it.
const TESTS = /(?:^|[\s/&;])(?:test|tests|vitest|jest|pytest|rspec|phpunit|check)\b/i;
function guess() {
  const r = room(), m = r?.meta; if (!m || r.visit) return '';
  const all = [...r.items.values()], from = all.findLastIndex((i) => i.kind === 'you' && !i.who), run = all.slice(from + 1), a = S.around.get(m.cwd);
  if (from < 0) return !a ? '' : a.changed ? `Review the ${a.changed === 1 ? 'change' : `${a.changed} changes`} in this folder` : a.core ? '' : 'Look around and write down how this project works';
  const last = run.at(-1), said = run.findLast((i) => i.kind === 'text')?.text.trim() ?? '';
  if (last?.kind === 'note' && last.tone === 'error') return 'Try again';
  if (/\?$/.test(said)) return 'Yes, go ahead';
  if (m.mode === 'plan') return '';
  const edit = run.findLastIndex((i) => i.kind === 'tool' && /^(edit|write)$/.test(i.tool) && i.state === 'ok'), test = run.findLastIndex((i) => i.kind === 'tool' && (i.tool === 'bash' ? TESTS.test(i.on) : i.tool === 'agent' && i.input.who === 'rockhopper'));
  if (test > edit && run[test].state === 'error') return 'Find out why it fails and fix it';
  if (edit >= 0) return test > edit ? 'Commit these changes' : 'Run the tests';
  return '';
}
let ghost = '';
function hint() {
  const r = room(), m = r?.meta, v = r?.visit;
  ghost = m?.busy || m?.ask ? '' : t(guess());
  text.placeholder = ghost || t(v ? (v.role === 'editor' ? (v.own ? 'Write here' : 'Write to everyone here') : 'You read along') : m?.ask?.words ? 'Or answer in your own words' : m?.ask ? 'Or say what to do instead' : m?.busy ? 'Add something while it works' : '/ for commands, @ for files');
  tab.hidden = !ghost || !!text.value;
}
const take = () => { if (!ghost || text.value) return false; setDraft(ghost); return true; };

/** Puts something under what you already wrote, with the cursor above it when there is nothing yet. */
export function addWords(words) { const old = text.value.trimEnd(); setDraft(old ? `${old}\n\n${words}` : `\n\n${words}`); if (!old) text.setSelectionRange(0, 0); }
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
  if (/^\/\S*$/.test(text.value)) { const q = text.value.toLowerCase(), rows = commands().filter((c) => c.name.startsWith(q)); if (rows.length) return openList({ id: 'commands', driven: true, rows: rows.map((c) => ({ ...c, run: () => { setDraft(''); void c.run(''); } })) }); }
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
  if (e.key === 'Tab' && !e.shiftKey && take()) return e.preventDefault();
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); }
  if (e.key === 'ArrowUp' && !text.value) { const last = [...(room()?.items.values() ?? [])].findLast((i) => i.kind === 'you' && !i.who); if (last) { e.preventDefault(); setDraft(last.text); } }
};
const PIC = /^image\/(png|jpeg|gif|webp)$/;
export function addPic(mimeType, data) { const r = room(); if (!r) return; r.pics.push({ mimeType, url: `data:${mimeType};base64,${data}`, data }); drawPics(); if (S.level === 'Mask') notice('Pictures cannot be masked. They are blocked at the level Mask', 'mask'); }
const theirs = () => { if (room()?.visit) notice('Files go only to your own sessions', 'dim'); return !!room()?.visit; };
/** Files and folders by their place on the disk. A picture goes along as a picture, the rest is read by the agent. */
export async function addFiles(paths) {
  const r = room(); if (!r || !paths?.length || theirs()) return;
  for (const path of paths) try {
    if (/\.(?:png|jpe?g|gif|webp)$/i.test(path)) { const f = await call('peek', { path }); if (f.data && PIC.test(f.type) && f.size < 6e6) { addPic(f.type, f.data); continue; } }
    if (!r.files.some((f) => f.path === path)) r.files.push({ path });
  } catch (e) { say(e); }
  drawPics(); text.focus();
}
/** Files without a place on the disk: from the clipboard, or dropped into a browser. */
export function addImages(list) {
  for (const f of list) {
    if (f.size > 25e6) { notice(`${f.name} is larger than 25 MB`, 'rose'); continue; }
    const r = new FileReader(); r.onerror = () => notice(`${f.name} cannot be read here. Use the plus`, 'rose');
    r.onload = async () => { const data = r.result.split(',')[1] ?? ''; if (PIC.test(f.type) && f.size < 6e6) addPic(f.type, data); else if (!theirs()) try { await addFiles([await call('attach', { name: f.name, data })]); } catch (e) { say(e); } };
    r.readAsDataURL(f);
  }
}
// Dictation: what you say comes in where the text ends. Only the Mac app has an ear.
let hearing = null;
const micBtn = h('button.pickbtn', { title: 'Dictate  ⇧⌘D', 'aria-label': 'Dictate', hidden: !isMac, onclick: () => dictate() }, line('mic', 14)); clipBtn.after(micBtn);
export async function dictate() {
  if (!isMac) return notice('Dictation is in the Mac app', 'dim');
  if (hearing !== null) { hearing = null; micBtn.classList.remove('live'); return void native('dictate', { on: false }); }
  hearing = text.value && !/\s$/.test(text.value) ? `${text.value} ` : text.value; micBtn.classList.add('live');
  try { await native('dictate', { on: true }); } catch (e) { hearing = null; micBtn.classList.remove('live'); say(e); }
}
export function heard(words, end) { if (hearing === null) return; if (words) setDraft(hearing + words); if (end) { hearing = null; micBtn.classList.remove('live'); } }
const pickFiles = async (kind) => { const list = await (isMac ? native('pick', { kind }) : call('pick', { kind })).catch(say); await addFiles(list); };
export function attach() {
  openList({ id: 'attach', title: 'Attach', rows: [
    { name: 'Files', note: 'Read by the agent', icon: line('file', 14), run: () => pickFiles('files') },
    { name: 'Photos', note: S.level === 'Mask' ? 'Blocked at the level Mask' : 'Seen by the model', icon: line('photo', 14), run: () => pickFiles('photos') },
    { name: 'Folder', note: 'Everything in it', icon: line('folder', 14), run: () => pickFiles('folder') },
    { name: 'From this project', note: 'Pick in the list', icon: line('context', 14), run: () => tell('panel', 'files') },
  ] });
}
text.onpaste = (e) => { const list = [...e.clipboardData.files]; if (list.length) { e.preventDefault(); addImages(list); } };
function drawPics() { const list = room()?.pics ?? [], files = room()?.files ?? []; pics.hidden = !list.length && !files.length; fill(pics, files.map((f, i) => h('button.att', { title: `Remove ${f.path}`, onclick() { files.splice(i, 1); drawPics(); } }, line('file', 14), h('span.cut', base(f.path)), line('close', 12))), list.map((p, i) => h('button', { title: 'Remove', onclick() { list.splice(i, 1); drawPics(); } }, h('img', { src: p.url, alt: '' })))); buttons(); }

// Lists behind the buttons.
export function models() {
  const set = (m) => () => call('model', { room: S.current, provider: m.provider, id: m.id }).catch(say), now = room()?.visit ? null : meta()?.model;
  const rowOf = (m, tone) => ({ name: m.name, also: m.provider, sq: now?.id === m.id && now.provider === m.provider ? 'ink' : tone, note: m.local || m.at ? [m.at ? own(m.at) : here?.host ? own(here.host) : t('This machine'), t(`${spanOf(m.window)} context`)].join('   ') : [m.window && `${count(m.window)} context`, m.in && `${money(m.in)} in, ${money(m.out)} out`].filter(Boolean).join('   '), run: set(m) });
  const here = room()?.visit ? null : meta(), { families, local, other } = modelsOf(here), rows = [];
  if (S.level !== 'Local') for (const f of families) rows.push(...(f.ready ? (f.allow === 'off' ? [] : f.models.map((m) => rowOf(m, FAMILY[f.id]))) : [{ name: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' }[f.id], sq: FAMILY[f.id], note: 'Sign in', run: () => tell('login', { id: f.id, host: here?.host }) }]));
  rows.push(...local.map((m) => rowOf(m, 'dim')), ...(S.level === 'Local' ? [] : other.map((m) => rowOf(m, m.at ? 'dim' : 'violet'))));
  openList({ id: 'model', rows, at: Math.max(0, rows.findIndex((r) => r.sq === 'ink')), empty: S.level === 'Local' ? 'No local model runs. Start Ollama, llama.cpp or LM Studio' : 'No model' });
  // A server may have started since. The list is drawn again when there is something new.
  if (!here?.host && Date.now() - lookedAt > 5000) { lookedAt = Date.now(); const was = JSON.stringify([S.models.local, S.models.other]); void call('local').then(() => { if (L?.id === 'model' && !L.filter && was !== JSON.stringify([S.models.local, S.models.other])) models(); }).catch(() => {}); }
}
let lookedAt = 0;
const modes = () => openList({ id: 'mode', at: Object.keys(MODES).indexOf(meta()?.mode), rows: Object.entries(MODES).map(([m, note]) => ({ name: cap(m), note, sq: MODE[m], run: () => mode(m) })) });
const mode = (m) => call('mode', { room: S.current, mode: m }).catch(say);
export const nextMode = () => { const all = Object.keys(MODES); if (meta() && !room().visit) void mode(all[(all.indexOf(meta().mode) + 1) % all.length]); };
/** Most local models think or do not. For them the one level in the middle is called On. */
const effortName = (e, m) => (e === 'medium' && m.efforts.filter((x) => x !== 'agentic').join() === 'off,medium' ? 'On' : cap(e));
export function efforts() { const m = meta(); openList({ id: 'effort', at: Math.max(0, m?.efforts.indexOf(m.effort) ?? 0), empty: 'This model has one effort', rows: (m?.efforts ?? []).map((e) => ({ name: effortName(e, m), note: THINKS[e], sq: EFFORT[e], run: () => call('effort', { room: S.current, effort: e }).catch(say) })) }); }
export async function level(l) {
  try { const r = await call('level', { level: l, room: S.current }); notice(NOTE[l], SIGNAL[l]); if (r?.none) { notice('No local model runs. Start Ollama, llama.cpp or LM Studio', 'local'); tell('panel', 'local'); } } catch (e) { say(e); }
}
export async function chooseFolder() { return isMac ? native('folder') : call('folder'); }
export function folders() { openList({ id: 'folder', title: 'New session in', rows: [...S.projects.map((f) => ({ name: own(base(f)), note: own(tidy(f)), run: () => tell('new', f) })), { name: 'No folder', note: 'Only a conversation', run: () => tell('new', null) }, ...(meta() && !room().visit && !loose(meta().cwd) ? [{ name: 'Own branch', note: 'A copy of this project', run: () => tell('branch') }] : []), { name: 'New project', note: 'Choose a folder', run: () => tell('new-project') }] }); }
export async function rewind() {
  const id = S.current, list = await call('points', { room: id }).catch(() => []);
  openList({ id: 'rewind', title: 'Back to before', empty: 'Nothing to go back to', rows: list.map((p) => ({ name: p.text, note: ago(p.at), async run() {
    const changed = await call('since', { room: id, id: p.id }).catch(() => []), go = (files) => async () => { try { setDraft(await call('rewind', { room: id, id: p.id, files })); } catch (e) { say(e); } };
    openList({ id: 'rewind2', title: p.text, rows: [...(changed.length ? [{ name: 'Conversation and files', note: `${changed.length} ${changed.length === 1 ? 'file goes' : 'files go'} back`, run: go(true) }] : []), { name: 'Conversation', note: 'files stay as they are', run: go(false) }, { name: 'Cancel' }] });
  } })) });
}
export function relays() {
  const now = meta()?.relay ?? null, all = { ask: ['Ask', 'Before another account goes on'], auto: ['Switch on its own', 'The next account goes on at once'], off: ['Stop', 'Wait until the limit is over'] };
  openList({ id: 'relay', title: 'When an account reaches its limit in this session', at: [null, ...Object.keys(all)].indexOf(now), rows: [{ name: 'As in settings', note: all[S.settings.relay][0], how: null }, ...Object.entries(all).map(([how, [name, note]]) => ({ name, note, how }))].map((r) => ({ ...r, sq: r.how === now ? 'ink' : 'line', run: () => call('relay', { room: S.current, how: r.how }).catch(say) })).concat({ name: 'Order and limits', note: 'Settings', run: () => tell('page', 'accounts') }) });
}
const compact = () => call('compact', { room: S.current }).catch(say);

/** With the ones plugins bring. Those put their words in the prompt; you read and send them. */
const commands = () => [...COMMANDS, ...S.plugins.filter((p) => p.on).flatMap((p) => p.commands).map((c) => ({ name: `/${c.name}`, note: c.about, run: (more) => setDraft(more ? `${c.prompt}\n\n${more}` : c.prompt) }))];
export const COMMANDS = [
  { name: '/plan', note: 'Plan first, change nothing', run: () => mode(meta()?.mode === 'plan' ? 'ask' : 'plan') },
  { name: '/model', note: 'Choose the model', run: models }, { name: '/effort', note: 'How hard it thinks', run: efforts }, { name: '/mode', note: 'Ask, auto or plan', run: modes },
  { name: '/mask', note: 'Cloud, mask or local', run: () => openList({ id: 'mask', at: ['Cloud', 'Mask', 'Local'].indexOf(S.level), rows: Object.entries(NOTE).map(([l, note]) => ({ name: l, note, sq: SIGNAL[l], run: () => level(l) })) }) },
  { name: '/mcp', note: 'Servers: sign in, switch on or off', run: () => tell('page', 'extensions') }, { name: '/rewind', note: 'Back to a checkpoint', run: rewind }, { name: '/compact', note: 'Older turns become a note', run: compact }, { name: '/tasks', note: 'Background work', run: () => call('tasks', { room: S.current }).catch(say) },
  { name: '/changes', note: 'What changed on disk', run: () => tell('panel', 'changes') }, { name: '/context', note: 'What the model sees', run: () => tell('panel', 'context') },
  { name: '/usage', note: 'Tokens, price and time', run: () => tell('panel', 'usage') }, { name: '/share', note: 'Work with others', run: () => tell('panel', 'people') }, { name: '/join', note: 'Enter a friend\'s session', run: (code) => tell('join', code) },
  { name: '/limits', note: 'What happens at a limit', run: relays }, { name: '/schedule', note: 'Tasks for later', run: () => tell('page', 'schedule') },
  { name: '/files', note: 'Files of the folder', run: () => tell('panel', 'files') }, { name: '/terminal', note: 'A shell and the project\'s scripts', run: () => tell('panel', 'terminal') }, { name: '/beside', note: 'Two at a time', run: () => tell('beside') }, { name: '/new', note: 'New session', run: () => tell('new') }, { name: '/branch', note: 'New session on its own branch', run: () => tell('branch') }, { name: '/machine', note: 'Work on another machine', run: () => tell('machine') }, { name: '/login', note: 'Sign in to a model', run: () => tell('page', meta()?.host ? 'machines' : 'models') }, { name: '/settings', note: 'Everything else', run: () => tell('page', 'general') },
];

export function buttons() {
  const r = room(), m = r?.meta, v = r?.visit;
  fill(modelBtn, v ? v.pays || 'Your model' : m?.model?.label ?? 'Choose a model');
  modeBtn.hidden = effortBtn.hidden = !m || !!v; effortBtn.hidden ||= (m?.efforts.length ?? 0) < 2;
  if (m && !v) {
    fill(modeBtn, m.mode !== 'ask' && sq(MODE[m.mode]), cap(m.mode)); modeBtn.classList.toggle('bypass', m.mode === 'bypass');
    fill(effortBtn, !/^(off|minimal|agentic)$/.test(m.effort) && sq(EFFORT[m.effort]), h(`span.effort${m.effort === 'agentic' && S.settings.effects ? '.agentic' : ''}`, effortName(m.effort, m)));
  }
  box.classList.toggle('aurora', !!m && !v && m.effort === 'agentic' && !!S.settings.effects);
  tell('extreme', !v && extreme(m) && !!S.settings.effects);
  for (const b of seg.children) { const now = b.dataset.level === S.level; b.classList.toggle('on', now); b.setAttribute('aria-checked', now); }
  const halt = busyEmpty(); send.replaceChildren(line(halt ? 'stop' : 'up')); send.setAttribute('aria-label', t(halt ? 'Stop' : 'Send')); send.disabled = !halt && !text.value.trim() && !r?.pics.length && !r?.files.length;
  fill(folder, !m ? 'Choose a folder' : loose(m.cwd) ? (m.host ? own(m.host) : 'No folder') : own(tidy(m.cwd)));
  hint();
  const c = m?.context; fill(used, c?.percent >= 80 && h('i.sq', { c: 'rose', style: 'display:inline-block;margin-right:8px;transform:translateY(-1px)' }), `${c?.percent ?? 0}%`);
}
export function showDock() { L = null; const r = room(); text.value = r?.draft ?? ''; grow(); drawPics(); draw(); fill(found); check(); text.focus(); }
export const focus = () => text.focus();
on('around', () => hint());
on('meta', () => { buttons(); if (!L || meta()?.ask) draw(); });
on('level settings models', () => { buttons(); check(); if (L?.id === 'model') models(); });
