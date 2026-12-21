// Puts the window together: sessions on the left, the conversation in the middle, one utility on the right.
import { $, about, ago, base, call, clock, fill, h, isMac, line, listen, native, raw, sq } from './kit.js';
import { extreme, keep, meta, on, room, S, tell } from './state.js';
import { addItems, jump, showLive, showTalk, showWaits, talk } from './talk.js';
import { addImages, buttons, closeList, dock, efforts, focus, folders, listKeys, models, nextMode, notice, openList, say, setDraft, showDock } from './composer.js';
import { PANELS, placeWeb, showSide, side, webMoved } from './side.js';
import { showPage, signIn } from './pages.js';
import { guide, guideKeys, guiding, setup } from './guide.js';
import { konami, peck, snow, still, sweep } from './fx.js';
import { icon } from './species.js';

const app = $('#app');
const brand = h('button.brand', { 'aria-label': 'penguin', style: 'width:100%', onclick: () => peck(brand) }, h('img', { src: 'wordmark.svg', alt: 'penguin', draggable: 'false' }));
const rooms = h('div.rooms'), me = h('button.me', { onclick: () => tell('page', 'profile') }), gear = h('button.gear', { title: 'Settings  ⌘,', 'aria-label': 'Settings', onclick: () => tell('page', 'general') }, line('gear'));
const left = h('div.left', h('div.top'), brand, h('button.nav', { onclick: () => fresh() }, line('plus'), 'New session', h('kbd', '⌘N')), h('button.nav', { onclick: () => find() }, line('find'), 'Search', h('kbd', '⌘K')), rooms, h('div.foot', me, gear));
const title = h('div.title.cut', { title: 'Rename', ondblclick: () => rename(S.current) }), track = h('div.track'), now = h('span.cut'), time = h('span', { style: 'flex:none;font-variant-numeric:tabular-nums' });
const work = h('button.work', { title: 'Steps', onclick: () => tell('panel', 'context') }, track, now, time), crowd = h('button.tool', { title: 'People', 'aria-label': 'People', onclick: () => tell('panel', 'people') }, line('share'));
const sideBtn = h('button.tool', { title: 'Right side  ⌘\\', 'aria-label': 'Right side', onclick: () => openSide(!S.open) }, line('side'));
const empty = h('div.empty', { onclick: () => peck(empty) }, h('img', { src: 'wordmark.svg', alt: '', draggable: 'false' }));
const mid = h('div.mid', h('div.bar', title, work, crowd, sideBtn), empty, talk, dock);
app.append(left, mid, side);

// Drawing the parts that belong to no other file.
function drawRooms() {
  const seen = new Set(), all = [];
  for (const r of S.rooms.values()) if (!r.visit && r.meta && (r.items.size || r.meta.busy)) { seen.add(r.id); const old = S.sessions.find((s) => s.id === r.id); all.push({ id: r.id, title: r.meta.title, cwd: r.meta.cwd, at: r.meta.busy ? Date.now() : old?.at ?? r.at ?? Date.now(), meta: r.meta }); }
  for (const s of S.sessions) if (!seen.has(s.id)) all.push(s);
  const by = new Map(); for (const s of all.sort((a, b) => b.at - a.at)) by.set(s.cwd, [...(by.get(s.cwd) ?? []), s]);
  const row = (id, name, m, more) => h(`button.room${S.current === id ? '.on' : ''}${m?.ask ? '.asks' : m?.busy ? '.busy' : ''}`, { title: m?.ask ? 'Waits for you' : undefined, onclick: () => go(id), oncontextmenu(e) { e.preventDefault(); if (more) options(id, name); } }, h('span.cut.grow', name || 'New session'), sq());
  const visits = [...S.rooms.values()].filter((r) => r.visit), top = rooms.scrollTop;
  fill(rooms, visits.length > 0 && [h('h3', 'With others'), visits.map((r) => row(r.id, r.meta?.title || r.visit.people.find((p) => p.role === 'host')?.name || 'A friend', r.meta, false))],
    [...by].map(([cwd, list]) => [h('h3.cut', { title: cwd }, base(cwd)), list.slice(0, wide.has(cwd) ? 200 : 6).map((s) => row(s.id, s.title, s.meta, true)), list.length > 6 && !wide.has(cwd) && h('button.room.dim', { onclick() { wide.add(cwd); drawRooms(); } }, `${list.length - 6} more`)]));
  rooms.scrollTop = top;
}
const wide = new Set();
const drawMe = () => fill(me, raw(icon(S.settings.bird ?? 'emperor', 28)), h('span.cut', S.settings.name === 'Me' ? 'Profile' : S.settings.name));
function drawBar() {
  const r = room(), m = r?.meta;
  fill(title, m?.title || (m && r.items.size ? 'New session' : ''));
  const busy = !!m?.busy; work.classList.toggle('on', busy); work.disabled = !busy;
  if (busy) {
    const steps = m.steps.filter(() => m.steps.some((s) => s.state !== 'done'));
    const shape = steps.map((s) => s.state).join() || 'one';
    if (track.dataset.shape !== shape) { track.dataset.shape = shape; fill(track, steps.length ? steps.map((s) => h(`i.${s.state === 'todo' ? '' : s.state}`.replace(/\.$/, ''))) : h('i.now')); }
    const step = steps.find((s) => s.state === 'now');
    fill(now, m.ask ? 'Waits for you' : step ? step.text : m.now, step && !m.ask && h('span', { style: 'opacity:.7' }, `  ${m.now}`));
    tick();
  }
  const people = (r?.visit?.people ?? m?.people ?? []).filter((p) => p.here);
  fill(crowd, people.length > 1 ? h('span', { style: 'display:flex;gap:2px' }, people.slice(0, 4).map((p) => raw(icon(p.bird, 20)))) : line('share')); crowd.style.width = people.length > 1 ? 'auto' : '';
  const bare = !(r && (r.items.size || r.live.length)); empty.style.opacity = bare ? 1 : 0; empty.style.transform = bare ? '' : 'translateY(-8px)'; app.classList.toggle('bare', bare); empty.style.pointerEvents = bare ? 'auto' : 'none'; // one logo at a time
  document.title = m?.title ? `${m.title} · penguin` : 'penguin';
}
const tick = () => { const m = meta(); if (m?.busy && m.since) time.textContent = [clock(Date.now() - m.since), m.left > 0 && !m.ask && about(m.left)].filter(Boolean).join('   '); };
setInterval(() => { if (!document.hidden) tick(); }, 1000);

// Going places.
async function go(id) {
  try {
    if (!S.rooms.has(id)) keep(await call('open', { id }));
    S.current = id; tell('page', null); show();
  } catch (e) { say(e); void refresh(); }
}
async function fresh(cwd = room()?.visit ? S.last : meta()?.cwd ?? S.last) {
  if (!cwd) return folders();
  const spare = [...S.rooms.values()].find((r) => !r.visit && r.meta?.cwd === cwd && !r.items.size && !r.meta.busy && !(r.meta.people ?? []).length);
  try { const r = spare ?? keep(await call('new', { cwd })); S.last = cwd; S.folders = [cwd, ...S.folders.filter((f) => f !== cwd)].slice(0, 12); S.current = r.id; tell('page', null); show(); } catch (e) { say(e); }
}
function show() { closeList(); showTalk(); showDock(); buttons(); drawBar(); drawRooms(); showSide(); guide(); }
const refresh = async () => { S.sessions = await call('sessions').catch(() => S.sessions); drawRooms(); };
function openSide(open) { S.open = open; app.classList.toggle('closed', !open); sideBtn.classList.toggle('on', open); if (open) showSide(true); setTimeout(placeWeb, 280); placeWeb(); }
// A narrow window keeps the conversation. The right side comes back when there is room, if it was open.
let narrow = false;
addEventListener('resize', () => { const n = innerWidth < 1000; if (n === narrow) return; narrow = n; if (n && S.open) { openSide(false); squeezed = true; } else if (!n && squeezed) { openSide(true); squeezed = false; } });
let squeezed = false;
const asName = (id) => S.rooms.get(id)?.meta?.title ?? S.sessions.find((s) => s.id === id)?.title ?? '';
function options(id, name) { openList({ id: 'session', title: name, rows: [{ name: 'Rename', run: () => rename(id) }, { name: 'Move to the Trash', async run() { try { S.sessions = await call('remove', { id }); S.rooms.delete(id); if (S.current === id) await fresh(); else drawRooms(); } catch (e) { say(e); } } }, { name: 'Cancel' }] }); }
async function rename(id) {
  if (!id || room()?.visit) return;
  if (id !== S.current) await go(id);
  const field = h('input', { value: asName(id), maxlength: 80, 'aria-label': 'Title', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') field.blur(); if (e.key === 'Escape') { field.value = ''; field.blur(); } }, onblur() { const name = field.value.trim(); if (name) void call('rename', { room: id, name }).then(refresh, say); drawBar(); } });
  fill(title, field); field.focus(); field.select();
}
function find() {
  let at = 0, hits = []; const field = h('input', { placeholder: 'Search sessions and commands', 'aria-label': 'Search' }), list = h('div.list'), veil = h('div.veil', { onclick: () => close() }), card = h('div.card.find', { role: 'dialog' }, field, list);
  const close = () => { veil.remove(); card.remove(); finding = false; placeWeb(); focus(); };
  const all = [...[...S.rooms.values()].filter((r) => r.visit).map((r) => ({ name: r.meta?.title || 'A friend', note: 'With others', run: () => go(r.id) })), ...S.sessions.map((s) => ({ name: s.title, note: `${base(s.cwd)}   ${ago(s.at)}`, run: () => go(s.id) })), ...Object.entries(PANELS).map(([id, name]) => ({ name, note: 'Right side', run: () => tell('panel', id) })), { name: 'New session', note: '⌘N', run: () => fresh() }, { name: 'Settings', note: '⌘,', run: () => tell('page', 'general') }];
  const draw = () => { const q = field.value.toLowerCase(); hits = all.filter((x) => `${x.name} ${x.note}`.toLowerCase().includes(q)).slice(0, 40); at = Math.min(at, Math.max(0, hits.length - 1)); fill(list, hits.map((x, i) => h(`button.row${i === at ? '.on' : ''}`, { tabindex: -1, onclick() { close(); void x.run(); } }, h('span.cut', x.name), h('span.cut', x.note), h('span')))); list.children[at]?.scrollIntoView({ block: 'nearest' }); };
  field.oninput = () => { at = 0; draw(); };
  field.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (e.key === 'Enter') { const x = hits[at]; close(); void x?.run(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % Math.max(1, hits.length); draw(); } };
  finding = true; document.body.append(veil, card); draw(); field.focus(); placeWeb();
}
let finding = false;
function join(code) {
  const enter = async (c) => { try { notice('Connecting', 'mask'); const { id } = await call('join', { code: c }); notice(''); await new Promise((ok) => setTimeout(ok, 120)); if (S.rooms.has(id)) { S.current = id; show(); tell('panel', 'people'); } } catch (e) { say(e); } };
  if (/^penguin:/.test(code ?? '')) return void enter(code);
  const field = h('input.field', { placeholder: 'penguin:', spellcheck: 'false', 'aria-label': 'Invite', style: 'margin-top:14px;width:100%', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') { close(); void enter(field.value.trim()); } if (e.key === 'Escape') close(); } }), veil = h('div.veil', { onclick: () => close() });
  const card = h('div.card.mid2', { role: 'dialog' }, h('h1', 'Join a friend'), h('p.dim', 'Paste the invite. You both need the same network or VPN.'), field, h('div.btns', h('button.btn.go', { onclick() { close(); void enter(field.value.trim()); } }, 'Join'), h('button.btn', { onclick: () => close() }, 'Cancel')));
  const close = () => { veil.remove(); card.remove(); placeWeb(); };
  document.body.append(veil, card); field.focus(); placeWeb();
}

on('panel', (id) => { if (S.page) tell('page', null); if (S.open && S.panel === id && $('.pane')) return showSide(true); S.panel = id; if (!S.open) openSide(true); showSide(); setTimeout(() => guide(), 280); });
on('page', (id) => { if (id === S.page) return; if (id && !S.page) document.activeElement?.blur(); S.page = id; showPage(app); if ($('.page')) $('.page').style.left = `${left.offsetWidth}px`; me.classList.toggle('on', id === 'profile'); gear.classList.toggle('on', !!id && id !== 'profile'); placeWeb(); if (id) guide(); else focus(); });
on('new', (cwd) => void fresh(cwd)); on('login', signIn); on('join', join); on('jump', jump); on('guide', guide); on('guided', placeWeb);
on('extreme', snow);
on('settings', () => { document.documentElement.style.setProperty('--size', `${S.settings.textSize}px`); document.documentElement.classList.toggle('still', S.settings.motion === true); drawMe(); snow(extreme(meta()) && !!S.settings.effects && !still()); });

// What the server tells.
function hear(e) {
  const r = S.rooms.get(e.room), here = e.room === S.current;
  switch (e.type) {
    case 'meta': {
      if (!r) return;
      const old = r.meta; r.meta = e.meta;
      if (old?.busy && !e.meta.busy) { r.at = Date.now(); if (document.hidden || !document.hasFocus()) { void native('attention'); if (S.settings.sound) noot(); } void refresh(); if (here) tell('settled'); }
      if (old?.busy !== e.meta.busy) void native('busy', { count: [...S.rooms.values()].filter((x) => !x.visit && x.meta?.busy).length });
      if (e.meta.ask && !old?.ask && !document.hasFocus()) void native('attention');
      if (here) { if (old?.effort !== e.meta.effort && old && e.meta.effort === 'max') sweep('violet'); if (old && old.mode !== e.meta.mode) sweep({ ask: 'ink', auto: 'cloud', plan: 'violet' }[e.meta.mode]); tell('meta'); drawBar(); showWaits(); }
      if (!old || old.busy !== e.meta.busy || !!old.ask !== !!e.meta.ask || old.title !== e.meta.title) drawRooms();
      return;
    }
    case 'items': {
      if (!r) return;
      const first = !r.items.size;
      if (e.all) { r.items = new Map(e.all.map((i) => [i.id, i])); r.live = e.live ?? []; if (here) showTalk(); }
      for (const i of e.add ?? []) r.items.set(i.id, i);
      if (e.live) r.live = e.live;
      if (here) { if (e.add) addItems(e.room, e.add); if (e.live) showLive(); if (first) drawBar(); }
      if (first && r.items.size) drawRooms();
      return;
    }
    case 'visit': { const v = S.rooms.get(e.visit.id); if (!v) keep({ visit: e.visit, items: [], live: [] }); else { v.visit = e.visit; } drawRooms(); if (S.current === e.visit.id) { tell('meta'); drawBar(); } return; }
    case 'notice': if (!e.room || here) notice(e.text, { error: 'rose', warning: 'cloud' }[e.tone]); return;
    case 'level': { const was = S.level; S.level = e.level; if (was !== e.level) sweep({ Cloud: 'cloud', Mask: 'mask', Local: 'local' }[e.level]); tell('level'); return; }
    case 'settings': S.settings = e.settings; tell('settings'); return;
    case 'models': S.models = e.models; tell('models'); return;
    case 'login': tell('login-step', e.step); return;
    case 'closed': S.rooms.delete(e.room); if (here) void fresh(S.last); drawRooms(); return;
  }
}
/** Two low notes, for the penguin it is. */
function noot() {
  const a = new AudioContext(), t = a.currentTime;
  [[0, 233], [0.16, 196]].forEach(([at, f]) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t + at); g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(0.12, t + at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + at + 0.14); o.connect(g).connect(a.destination); o.start(t + at); o.stop(t + at + 0.15); });
  setTimeout(() => a.close(), 600);
}

// Keys, the same in every part of the window.
addEventListener('keydown', (e) => {
  konami(e);
  if (e.isComposing) return;
  const field = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName), done = () => { e.preventDefault(); e.stopPropagation(); };
  if (guiding()) { if (guideKeys(e)) done(); return; }
  if (finding || $('.veil')) return;
  if (e.metaKey && !e.ctrlKey && !e.altKey) {
    const f = { n: () => fresh(), k: find, j: () => S.page || models(), e: () => S.page || efforts(), ',': () => tell('page', S.page ? null : 'general'), '\\': () => openSide(!S.open), l: focus, o: folders }[e.key] ?? (/^[1-9]$/.test(e.key) ? () => tell('panel', Object.keys(PANELS)[e.key - 1]) : null);
    if (f) { done(); f(); } return;
  }
  if (S.page) { if (e.key === 'Escape') { done(); if (field) document.activeElement.blur(); else tell('page', null); } else if (e.key === '?' && !field) { done(); guide(true); } return; }
  if (e.key === 'Tab' && e.shiftKey && document.activeElement?.matches('.box textarea, body')) { done(); return nextMode(); }
  if (listKeys(e)) return done();
  if (e.key === 'Escape') { if (field && !document.activeElement.matches('.box textarea')) document.activeElement.blur(); else if (meta()?.busy) { done(); void call('stop', { room: S.current }).catch(say); } return; }
  if (e.key === '?' && (!field || (document.activeElement.matches('.box textarea') && !document.activeElement.value))) { done(); return guide(true); }
  if (!field && e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement?.tagName !== 'BUTTON') focus();
}, true);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); addImages([...e.dataTransfer.files]); });
// The empty top of the window moves it, as in every Mac app.
addEventListener('mousedown', (e) => { if (isMac && e.button === 0 && e.clientY < 52 && !e.target.closest('button,input,a,select,.pane,.page nav,.page main > *,.card')) void native(e.detail === 2 ? 'zoom' : 'drag'); });
// What the Mac window calls: a menu item, or a page change in the browser.
window.penguin = { menu: (what) => ({ new: () => fresh(), settings: () => tell('page', 'general'), side: () => openSide(!S.open), find, guide: () => guide(true), folder: folders }[what]?.()), web: webMoved, draft: setDraft };

async function start(again) {
  const b = await call('boot');
  Object.assign(S, { spec: b.spec, settings: b.settings, level: b.level, seen: b.seen, folders: b.folders, last: S.last ?? b.last, home: b.home, models: b.models, sessions: b.sessions });
  const old = S.rooms; S.rooms = new Map(); for (const r of [...b.rooms, ...b.visits]) { const o = old.get(r.meta?.id ?? r.visit.id); const n = keep(r); if (o) Object.assign(n, { draft: o.draft, pics: o.pics }); }
  tell('settings'); tell('level');
  if (again && $('.veil')) return;
  if (again) { if (!S.rooms.has(S.current)) await fresh(S.last); else show(); return; }
  sideBtn.classList.add('on');
  if (!S.seen.includes('setup')) S.last = await setup();
  const open = [...S.rooms.values()].filter((r) => !r.visit).at(-1);
  if (open && open.items.size) { S.current = open.id; show(); } else await fresh(S.last);
}
void listen(hear, () => start(true));
start(false).catch((e) => { fill(empty, h('p', e.message)); say(e); });
