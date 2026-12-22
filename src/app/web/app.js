// Puts the window together: sessions on the left, the conversation in the middle, one utility on the right.
import { $, about, ago, base, call, clock, fill, h, isMac, line, listen, mark, native, only, onlyPanel, raw } from './kit.js';
import { extreme, keep, meta, ofProject, on, room, S, tell } from './state.js';
import { addItems, beat, jump, reach, showLive, showTalk, showWaits, talk } from './talk.js';
import { show as preview } from './files.js';
import { heard, addFiles, addImages, buttons, closeList, dictate, dock, efforts, focus, folders, listKeys, models, nextMode, notice, openList, say, setDraft, showDock } from './composer.js';
import { openPlug, plugged } from './plug.js';
import { aimed, divider, keepLayout, PANELS, placeWeb, showSide, side, webMoved, wide as setWide } from './side.js';
import { againTerms, hearTerms, openTerm, showTerm } from './term.js';
import { showPage, signIn } from './pages.js';
import { guide, guideKeys, guiding, setup } from './guide.js';
import { konami, peck, snow, still, sweep } from './fx.js';
import { icon, outline } from './species.js';
import { noot } from './sound.js';

const app = $('#app');
const brand = h('button.brand', { 'aria-label': 'penguin', onclick: () => peck(brand) }, h('img', { src: 'wordmark.svg', alt: 'penguin', draggable: 'false' }));
const fold = () => h('button.tool.fold', { title: 'Left side  ⌘B', 'aria-label': 'Left side', onclick: () => openLeft(!S.left) }, line('left'));
const rooms = h('div.rooms'), me = h('button.me', { onclick: () => tell('page', 'profile') }), gear = h('button.gear', { title: 'Settings  ⌘,', 'aria-label': 'Settings', onclick: () => tell('page', 'general') }, line('gear'));
const nav = (id, sign, name, ...more) => h('button.nav', { 'data-page': id, onclick: () => tell('page', S.page === id ? null : id) }, line(sign), name, ...more);
const later = nav('schedule', 'clock', 'Scheduled', h('small')), files = nav('files', 'context', 'Context'), machines = nav('devices', 'devices', 'Devices', h('small'));
const left = h('div.left', h('div.top', brand, fold()), h('button.nav.search', { onclick: () => find() }, line('find'), 'Search', h('kbd', '⌘K')), h('button.nav', { onclick: () => fresh() }, line('plus'), 'New session', h('kbd', '⌘N')), later, files, machines, rooms, h('div.foot', me, gear));
const title = h('div.title.cut', { title: 'Rename', ondblclick: () => rename(S.current) }), track = h('div.track'), now = h('span.cut'), time = h('span', { style: 'flex:none;font-variant-numeric:tabular-nums' });
const work = h('button.work', { title: 'Steps', onclick: () => tell('panel', 'context') }, track, now, time), crowd = h('button.tool', { title: 'People', 'aria-label': 'People', onclick: () => tell('panel', 'people') }, line('share'));
const sideBtn = h('button.tool', { title: 'Right side  ⌘\\', 'aria-label': 'Right side', onclick: () => openSide(!S.open) }, line('side'));
const greet = h('div.greet');
const mid = h('div.mid', h('div.bar', fold(), title, work, crowd, only ? h('button.tool', { title: 'Close  ⌘D', 'aria-label': 'Close', onclick: () => parent.penguin.beside(null) }, line('close')) : sideBtn), talk, greet, dock);
const near = (to = S.near) => { S.near = Math.round(Math.max(200, Math.min(420, to))); document.documentElement.style.setProperty('--near', `${S.near}px`); };
const next = h('div.beside');
if (only) app.classList.add('solo', ...(onlyPanel ? ['panel'] : []));
app.append(left, mid, next, side, divider('Left side', 1, () => S.near, near, 248));

// Drawing the parts that belong to no other file.
function drawRooms() {
  const seen = new Set(), all = [];
  for (const r of S.rooms.values()) if (!r.visit && r.meta && (r.items.size || r.meta.busy)) { seen.add(r.id); const old = S.sessions.find((s) => s.id === r.id); all.push({ id: r.id, title: r.meta.title, cwd: r.meta.cwd, at: r.meta.busy ? Date.now() : old?.at ?? r.at ?? Date.now(), by: r.meta.model?.family, meta: r.meta }); }
  for (const s of S.sessions) if (!seen.has(s.id)) all.push(s);
  const by = new Map(); for (const s of all.sort((a, b) => b.at - a.at)) { const at = ofProject(s.cwd); by.set(at, [...(by.get(at) ?? []), s]); }
  const row = (id, name, m, more, by, where) => {
    const main = h(`button.room${S.current === id ? '.on' : ''}`, { onclick: () => go(id), title: where ? `${name}, ${where}` : null, 'data-id': id, oncontextmenu(e) { e.preventDefault(); if (more) options(id); } }, mark(by ?? 'none'), h('span.cut.grow', name || 'New session', where && h('span.dim', `  ${where}`)), status(id, m));
    return more ? h('div.head', main, h('button.add', { title: 'More', 'aria-label': `More for ${name || 'New session'}`, onclick: () => options(id) }, line('more', 14))) : main;
  };
  const pinned = S.pinned.map((id) => all.find((s) => s.id === id)).filter(Boolean);
  const visits = [...S.rooms.values()].filter((r) => r.visit), top = rooms.scrollTop;
  const from = new Map([['With others', visits.filter((r) => !r.visit.mac)]]);
  for (const r of visits) if (r.visit.mac) { const on = `On ${r.visit.mac.name}`; from.set(on, [...(from.get(on) ?? []), r]); }
  fill(rooms, [...from].map(([name, list]) => list.length > 0 && [h('h3.cut', name), list.map((r) => row(r.id, r.meta?.title || r.visit.people.find((p) => p.role === 'host')?.name || 'A friend', r.meta, false, r.meta?.model?.family))]),
    pinned.length > 0 && [h('h3', 'Pinned'), pinned.map((s) => row(s.id, s.title, s.meta, true, s.by, base(ofProject(s.cwd))))],
    h('h3.split', 'Projects', h('button.add', { title: 'Another folder', 'aria-label': 'Another folder', onclick: () => folders() }, line('plus', 14))),
    [...by].map(([cwd, list]) => {
      const shut = S.shut.includes(cwd), all = shut ? [] : list.slice(0, wide.has(cwd) ? 200 : 6);
      const flip = () => { S.shut = shut ? S.shut.filter((f) => f !== cwd) : [...S.shut, cwd]; opening = shut ? cwd : ''; drawRooms(); opening = ''; [...rooms.querySelectorAll('.head > .room')].find((b) => b.title === cwd)?.focus({ preventScroll: true }); void keepLayout(); };
      return h(`div.project${shut ? '.shut' : ''}${opening === cwd ? '.opens' : ''}`,
        h('div.head', h('button.room', { title: cwd, 'aria-expanded': !shut, onclick: flip }, line('next', 12), h('span.cut.grow', base(cwd)), shut && loudest(list)), h('button.add', { title: 'New session here', 'aria-label': `New session in ${base(cwd)}`, onclick: () => fresh(cwd) }, line('plus', 14))),
        !shut && h('div.kids', all.map((s) => row(s.id, s.title, s.meta, true, s.by, S.trees[s.cwd]?.branch)), list.length > all.length && h('button.room.dim', { onclick() { wide.add(cwd); drawRooms(); } }, `${list.length - all.length} more`)));
    }));
  rooms.scrollTop = top;
}
/** A folded project says what its most urgent session is doing. */
function loudest(list) {
  const what = (s) => (s.meta?.ask ? 0 : S.ends.get(s.id) === 'failed' ? 1 : s.meta?.busy ? 2 : S.ends.has(s.id) ? 3 : 4), s = [...list].sort((a, b) => what(a) - what(b))[0];
  return s && status(s.id, s.meta);
}
/** What a session is doing, at the end of its row. */
function status(id, m) {
  const is = m?.ask ? 'asks' : m?.busy ? 'busy' : S.ends.get(id); if (!is) return;
  return h(`span.status.${is}`, { role: 'img', 'aria-label': { asks: 'Waits for you', busy: 'Working', done: 'Done', failed: 'Failed' }[is], title: { asks: 'Waits for you', busy: 'Working', done: 'Done', failed: 'Failed' }[is] }, is === 'busy' ? [h('i'), h('i'), h('i')] : h('i'));
}
/** You are looking at it now, so its end is no news any more. */
const looked = () => { if (!away() && S.ends.delete(S.current)) drawRooms(); };
const wide = new Set(); let opening = '';
const drawMe = () => fill(me, raw(icon(S.settings.bird ?? 'emperor', 28, S.settings.tone ?? 'ink')), h('span.cut', S.settings.name === 'Me' ? 'Profile' : S.settings.name));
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
  fill(crowd, people.length > 1 ? h('span', { style: 'display:flex;gap:2px' }, people.slice(0, 4).map((p) => raw(icon(p.bird, 20, p.tone ?? 'ink')))) : line('share')); crowd.style.width = people.length > 1 ? 'auto' : '';
  const bare = !(r && (r.items.size || r.live.length)); app.classList.toggle('bare', bare); drawGreet();
  document.title = m?.title ? `${m.title} · penguin` : 'penguin';
}
/** An empty session asks what to do and says where you are. */
function drawGreet() {
  const m = meta(), a = m && S.around.get(m.cwd), name = S.settings.name === 'Me' ? '' : `, ${S.settings.name}`;
  fill(greet, raw(outline()), h('h1', `What are we building${name}?`), h('p', [m ? base(ofProject(m.cwd)) : 'Choose a folder first', a?.branch, a?.changed && `${a.changed} ${a.changed === 1 ? 'file' : 'files'} changed`].filter(Boolean).map((x) => h('span', x))));
}
/** Branch, changes and notes of the folder, for the greeting and the grey hint. */
async function look() { const r = room(); if (!r?.meta || r.visit) return; const a = await call('around', { room: r.id }).catch(() => null); if (a) { S.around.set(r.meta.cwd, a); if (S.current === r.id) { drawGreet(); tell('around'); } } }
const drawLater = () => { const n = S.tasks.filter((t) => t.on).length; later.lastChild.textContent = n || ''; };
const tick = () => { beat(); const m = meta(); if (m?.busy && m.since) time.textContent = [clock(Date.now() - m.since), m.left > 0 && !m.ask && about(m.left)].filter(Boolean).join('   '); };
setInterval(() => { if (!document.hidden) tick(); }, 1000);

// Going places.
async function go(id, item) {
  try {
    if (!S.rooms.has(id)) keep(await call('open', { id }));
    S.current = id; S.ends.delete(id); tell('page', null); show(); if (item) reach(item);
  } catch (e) { say(e); void refresh(); }
}
/** A second view next to this one: a session, or a panel of the one that is open. */
function beside(what) {
  if (only) return parent.penguin.beside(what);
  if (!what) { next.replaceChildren(); app.classList.remove('two'); next.dataset.what = ''; setTimeout(placeWeb, 280); return void focus(); }
  if (innerWidth < 900) return notice('The window is too narrow for two', 'dim');
  if (innerWidth - (S.left ? S.near : 0) - (S.open ? S.width : 0) < 780) { openSide(false); if (innerWidth - (S.left ? S.near : 0) < 780) openLeft(false); }
  const q = new URLSearchParams({ only: what.id, ...(what.panel && { panel: what.panel }) });
  document.documentElement.style.removeProperty('--beside'); app.classList.add('two'); next.dataset.what = q; fill(next, half, h('iframe', { src: `/?${q}`, title: 'Beside' })); setTimeout(placeWeb, 280);
}
const half = divider('Beside', -1, () => next.offsetWidth, (to) => document.documentElement.style.setProperty('--beside', `${Math.round(Math.max(340, Math.min(next.offsetWidth + mid.offsetWidth - 340, to)))}px`), 480);
function chooseBeside() {
  if (only || next.dataset.what) return beside(null);
  const r = room(); if (!r?.meta || r.visit) return notice('Open a session of your own first', 'dim');
  openList({ id: 'beside', title: 'Beside this session', rows: [
    ...['terminal', 'changes', 'files', 'notes', 'context'].map((id) => ({ name: PANELS[id], note: 'Of this session', run: () => beside({ id: r.id, panel: id }) })),
    ...S.sessions.filter((s) => s.id !== r.id).slice(0, 20).map((s) => ({ name: s.title, note: `${base(s.cwd)}   ${ago(s.at)}`, run: () => beside({ id: s.id }) })),
  ] });
}
/** A session on another of your Macs. */
async function far(at) {
  try { const { id } = await call('deviceOpen', at); await new Promise((ok) => setTimeout(ok, 120)); if (S.rooms.has(id)) { S.current = id; S.ends.delete(id); tell('page', null); show(); } } catch (e) { say(e); }
}
async function fresh(cwd = room()?.visit ? S.last : ofProject(meta()?.cwd) ?? S.last, stay) {
  if (!cwd) return folders();
  const spare = [...S.rooms.values()].find((r) => !r.visit && r.meta?.cwd === cwd && !r.items.size && !r.meta.busy && !(r.meta.people ?? []).length);
  try { const r = spare ?? keep(await call('new', { cwd })); S.last = cwd; S.folders = [cwd, ...S.folders.filter((f) => f !== cwd)].slice(0, 12); S.current = r.id; if (!stay) tell('page', null); show(); } catch (e) { say(e); }
}
function show() { closeList(); showTalk(); showDock(); buttons(); drawBar(); drawRooms(); showSide(); void look(); if (!only) guide(); }
const refresh = async () => { S.sessions = await call('sessions').catch(() => S.sessions); drawRooms(); };
/** The left side folds away. What was in its first row moves to the bar in the middle. */
function setLeft() { app.classList.toggle('folded', !S.left); left.inert = !S.left; setTimeout(placeWeb, 280); }
function openLeft(open) { if (only) return; S.left = open; setLeft(); void keepLayout(); }
function openSide(open) { if (only) return; S.open = open; app.classList.toggle('closed', !open); sideBtn.classList.toggle('on', open); if (open) showSide(true); setTimeout(placeWeb, 280); placeWeb(); }
// A narrow window keeps the conversation. The right side comes back when there is room, if it was open.
let narrow = false;
addEventListener('resize', () => { const n = innerWidth < 1000; if (n === narrow) return; narrow = n; if (n && S.open) { openSide(false); squeezed = true; } else if (!n && squeezed) { openSide(true); squeezed = false; } });
let squeezed = false;
// Under 640 px the left side folds too, for as long as the window is that narrow. The kept layout does not change.
let thin = false;
const thinner = () => { const n = innerWidth < 640; if (n === thin || only) return; thin = n; if (n && S.left) { S.left = false; setLeft(); folded = true; } else if (!n && folded) { S.left = true; setLeft(); folded = false; } };
let folded = false; addEventListener('resize', thinner);
addEventListener('focus', () => looked());
const asName = (id) => S.rooms.get(id)?.meta?.title ?? S.sessions.find((s) => s.id === id)?.title ?? '';
/** What can be done with a session. */
export function options(id) {
  const name = asName(id) || 'New session', cwd = S.rooms.get(id)?.meta?.cwd ?? S.sessions.find((s) => s.id === id)?.cwd, on = S.pinned.includes(id), saved = !!S.sessions.find((s) => s.id === id) || S.rooms.get(id)?.items.size;
  if (!saved) return notice('It has no messages yet', 'dim');
  openList({ id: 'session', title: name, rows: [
    id !== S.current && { name: 'Beside', note: 'Next to the open one', run: () => beside({ id }) },
    { name: 'Rename', note: 'Another title', run: () => rename(id) },
    { name: on ? 'Unpin' : 'Pin', note: on ? 'Back to its project only' : 'Keep it at the top', run: () => pin(id, !on) },
    { name: 'Move', note: 'To another project', run: () => moveTo(id, name, cwd) },
    { name: 'Copy', note: 'Another way from here', async run() { try { const r = keep(await call('fork', { id })); await refresh(); void go(r.id); } catch (e) { say(e); } } },
    { name: 'Move to the Trash', note: 'Asks once', run: () => openList({ id: 'trash', title: `Move “${name}” to the Trash`, rows: [{ name: 'Move to the Trash', note: S.trees[cwd] ? 'Its branch stays if it has commits' : 'The files it changed stay', key: 'y', run: () => bin(id) }, { name: 'Cancel', note: '', key: 'n' }] }) },
  ].filter(Boolean) });
}
async function pin(id, on) { try { S.pinned = await call('pin', { id, on }); drawRooms(); } catch (e) { say(e); } }
async function bin(id) { const was = S.sessions; S.sessions = was.filter((s) => s.id !== id); try { S.sessions = await call('remove', { id }); S.rooms.delete(id); S.pinned = S.pinned.filter((p) => p !== id); if (S.current === id) await fresh(); else drawRooms(); } catch (e) { S.sessions = was; say(e); } }
/** A session that works in a copy of the project, on its own branch. Nothing it does shows in the project until you bring it in. */
async function branch(cwd = room()?.visit ? S.last : meta()?.cwd ?? S.last) {
  if (!cwd) return folders(); notice('Making a branch', 'mask');
  try { const r = keep(await call('branch', { cwd })); notice(''); S.current = r.id; tell('page', null); show(); } catch (e) { say(e); }
}
function moveTo(id, name, from) {
  const move = async (cwd) => {
    const here = S.current === id;
    try { S.sessions = await call('move', { id, cwd }); S.rooms.delete(id); S.folders = [cwd, ...S.folders.filter((f) => f !== cwd)]; S.shut = S.shut.filter((f) => f !== cwd); drawRooms(); if (here) await go(id); notice(`Now in ${base(cwd)}`, 'dim'); } catch (e) { say(e); }
  };
  const all = [...new Set([...S.folders, ...S.sessions.map((s) => s.cwd)])].filter((f) => f !== from && !S.trees[f]);
  openList({ id: 'move', title: `Move “${name}” to`, rows: [...all.map((f) => ({ name: base(f), note: f.replace(S.home, '~'), run: () => move(f) })), { name: 'Another folder', note: 'Choose', async run() { const f = await chooseFolder(); if (f && f !== from) await move(f); } }] });
}
function rename(id) {
  const old = asName(id), at = [...rooms.querySelectorAll('.room[data-id]')].find((b) => b.dataset.id === id), here = id === S.current;
  const field = h('input.field.name', { value: old, maxlength: 80, 'aria-label': 'Title', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') field.blur(); if (e.key === 'Escape') { field.value = ''; field.blur(); } }, onblur() { const name = field.value.trim(); if (name && name !== old) void call('rename', { room: id, name }).then(refresh, say); else drawRooms(); if (here) drawBar(); } });
  if (at && S.left) at.replaceChildren(field); else if (here) fill(title, field); else return;
  if (at && S.left) { at.replaceWith(h('div.room', field)); }
  field.focus(); field.select();
}
function find() {
  let at = 0, hits = []; const field = h('input', { placeholder: 'Search sessions, files and commands', 'aria-label': 'Search' }), list = h('div.list'), veil = h('div.veil', { onclick: () => close() }), card = h('div.card.find', { role: 'dialog' }, field, list);
  const close = () => { veil.remove(); card.remove(); finding = false; placeWeb(); focus(); };
  const all = [...[...S.rooms.values()].filter((r) => r.visit).map((r) => ({ name: r.meta?.title || 'A friend', note: r.visit.mac ? `On ${r.visit.mac.name}` : 'With others', run: () => go(r.id) })), ...S.sessions.map((s) => ({ name: s.title, note: `${base(s.cwd)}   ${ago(s.at)}`, run: () => go(s.id) })), ...Object.entries(PANELS).map(([id, name]) => ({ name, note: 'Right side', run: () => tell('panel', id) })), ...plugged().map((p) => ({ name: p.name, note: `Plugin   ${p.of}`, run: () => openPlug(p.id) })), ...S.terms.map((t) => ({ name: t.name, note: `Terminal   ${base(t.cwd)}`, run: () => showTerm(t.id) })), ...S.devices.macs.flatMap((m) => (m.sessions ?? []).map((s) => ({ name: s.title || 'New session', note: `On ${m.name}`, run: () => far({ id: m.id, session: s.id }) }))), { name: 'New shell', note: 'Terminal', run: () => openTerm() }, { name: 'Beside', note: '⌘D', run: chooseBeside }, { name: 'New session', note: '⌘N', run: () => fresh() }, { name: 'Scheduled', note: 'Tasks for later', run: () => tell('page', 'schedule') }, { name: 'Context', note: 'Files that go along', run: () => tell('page', 'files') }, { name: 'Devices', note: 'Your other Macs', run: () => tell('page', 'devices') }, { name: 'Settings', note: '⌘,', run: () => tell('page', 'general') }];
  // Titles and commands answer at once; what was said in old conversations follows below them.
  let said = [], paths = [], timer = 0;
  const ask = () => { clearTimeout(timer); const q = field.value.trim(); said = []; paths = []; if (q.length > 1) timer = setTimeout(async () => { const own = meta() && !room().visit, [got, near] = await Promise.all([call('search', { q }).catch(() => []), own ? call('files', { room: S.current, query: q }).catch(() => []) : []]); if (field.value.trim() !== q || !card.isConnected) return; paths = near.map((f) => ({ name: base(f), note: f, run: () => tell('preview', `${meta().cwd}/${f}`) })); said = got.map((x) => ({ name: x.title || 'New session', note: base(x.cwd), said: x, run: () => go(x.id, x.item) })); draw(); }, 160); };
  const piece = ({ text, marks, mine }) => { const out = [mine && 'You  ']; let i = 0; for (const [a, b] of marks) { out.push(text.slice(i, a), h('b', text.slice(a, b))); i = b; } return [...out, text.slice(i)]; };
  const draw = () => { const q = low(field.value); hits = [...all.filter((x) => low(`${x.name} ${x.note}`).includes(q)).slice(0, 40), ...paths, ...said]; at = Math.min(at, Math.max(0, hits.length - 1)); fill(list, hits.map((x, i) => h(`button.row${i === at ? '.on' : ''}`, { tabindex: -1, onclick() { close(); void x.run(); } }, h('span.cut', x.name), h('span.cut', x.said ? piece(x.said) : x.note), h('span', x.said && ago(x.said.at))))); list.children[at]?.scrollIntoView({ block: 'nearest' }); };
  field.oninput = () => { at = 0; ask(); draw(); };
  field.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (e.key === 'Enter') { const x = hits[at]; close(); void x?.run(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % Math.max(1, hits.length); draw(); } };
  finding = true; document.body.append(veil, card); draw(); field.focus(); placeWeb();
}
let finding = false;
const low = (t) => t.replace(/İ/g, 'I').toLowerCase().replace(/[^\x00-\x7f]/g, (c) => (c === 'ı' ? 'i' : c.normalize('NFD')[0]));
function join(code) {
  const enter = async (c) => { try { notice('Connecting', 'mask'); const { id } = await call('join', { code: c }); notice(''); await new Promise((ok) => setTimeout(ok, 120)); if (S.rooms.has(id)) { S.current = id; show(); tell('panel', 'people'); } } catch (e) { say(e); } };
  if (/^penguin:/.test(code ?? '')) return void enter(code);
  const field = h('input.field', { placeholder: 'penguin:', spellcheck: 'false', 'aria-label': 'Invite', style: 'margin-top:14px;width:100%', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') { close(); void enter(field.value.trim()); } if (e.key === 'Escape') close(); } }), veil = h('div.veil', { onclick: () => close() });
  const card = h('div.card.mid2', { role: 'dialog' }, h('h1', 'Join a friend'), h('p.dim', 'Paste the invite. You both need the same network or VPN.'), field, h('div.btns', h('button.btn.go', { onclick() { close(); void enter(field.value.trim()); } }, 'Join'), h('button.btn', { onclick: () => close() }, 'Cancel')));
  const close = () => { veil.remove(); card.remove(); placeWeb(); };
  document.body.append(veil, card); field.focus(); placeWeb();
}

on('panel', (id) => { if (S.page) tell('page', null); if (S.open && S.panel === id && $('.pane')) return showSide(true); S.panel = id; if (!S.open) openSide(true); showSide(); setTimeout(() => guide(), 280); });
on('page', (id) => { if (id === S.page) return; if (id && !S.page) document.activeElement?.blur(); S.page = id; showPage(app); setLeft(); me.classList.toggle('on', id === 'profile'); for (const b of [later, files, machines]) b.classList.toggle('on', b.dataset.page === id); gear.classList.toggle('on', !!id && !['profile', 'schedule', 'files', 'devices'].includes(id)); placeWeb(); if (id) guide(); else focus(); });
on('go', (id) => void go(id)); on('tasks', drawLater); on('far', (at) => void far(at));
on('machines', () => { machines.lastChild.textContent = S.devices.macs.filter((m) => m.here).length || ''; });
on('beside', () => chooseBeside()); on('new', (cwd) => void fresh(cwd)); on('look', () => void look()); on('branch', () => void branch()); on('login', signIn); on('join', join); on('jump', jump); on('guide', guide); on('guided', placeWeb);
on('extreme', snow);
on('settings', () => { document.documentElement.style.setProperty('--size', `${S.settings.textSize}px`); document.documentElement.classList.toggle('still', S.settings.motion === true); drawMe(); drawGreet(); snow(extreme(meta()) && !!S.settings.effects && !still()); });

// What the server tells.
function hear(e) {
  const r = S.rooms.get(e.room), here = e.room === S.current;
  switch (e.type) {
    case 'meta': {
      if (!r) return;
      const old = r.meta; r.meta = e.meta;
      if (old?.busy && !e.meta.busy) { r.at = Date.now(); if (!here || away()) S.ends.set(r.id, e.meta.failed ? 'failed' : 'done'); if (away()) void native('attention'); if (!r.visit) sing('done'); void refresh(); if (here) { tell('settled'); void look(); } }
      if (old?.busy !== e.meta.busy) void native('busy', { count: [...S.rooms.values()].filter((x) => !x.visit && x.meta?.busy).length });
      if (e.meta.ask?.rows && !old?.ask) { if (away()) void native('attention'); if (old) sing('ask'); }
      if (here) { if (old?.effort !== e.meta.effort && old && e.meta.effort === 'agentic') sweep('violet'); if (old && old.mode !== e.meta.mode) sweep({ ask: 'ink', auto: 'cloud', plan: 'violet' }[e.meta.mode]); tell('meta'); drawBar(); showWaits(); }
      if (!old || old.busy !== e.meta.busy || !!old.ask !== !!e.meta.ask || old.title !== e.meta.title || old.model?.family !== e.meta.model?.family) drawRooms();
      return;
    }
    case 'items': {
      if (!r) return;
      const first = !r.items.size;
      if (e.all) { r.items = new Map(e.all.map((i) => [i.id, i])); r.live = e.live ?? []; if (here) showTalk(); }
      for (const i of e.add ?? []) r.items.set(i.id, i);
      if (e.live) r.live = e.live;
      if (here) { if (e.add) addItems(e.room, e.add); if (e.live) showLive(); if (first) drawBar(); if (e.add?.some((i) => i.kind === 'tool' && i.state === 'ok' && /^(edit|write|bash|agent)$/.test(i.tool))) tell('worked'); }
      if (first && r.items.size) drawRooms();
      return;
    }
    case 'visit': { const v = S.rooms.get(e.visit.id); if (!v) keep({ visit: e.visit, items: [], live: [] }); else { v.visit = e.visit; } drawRooms(); if (S.current === e.visit.id) { tell('meta'); drawBar(); } return; }
    case 'notice': if (!e.room || here) notice(e.text, { error: 'rose', warning: 'cloud' }[e.tone]); return;
    case 'level': { const was = S.level; S.level = e.level; if (was !== e.level) sweep({ Cloud: 'cloud', Mask: 'mask', Local: 'local' }[e.level]); tell('level'); return; }
    case 'update': S.update = { ...e.update, asked: e.update.state === 'none' }; tell('update'); return;
    case 'settings': S.settings = e.settings; tell('settings'); return;
    case 'models': S.models = e.models; tell('models'); return;
    case 'limits': S.limits = e.limits; tell('limits'); return;
    case 'schedule': S.tasks = e.tasks; tell('tasks'); tell('tasks-heard'); return;
    case 'devices': S.devices = e.devices; tell('machines'); return;
    case 'room': if (!S.rooms.has(e.meta.id)) keep(e); drawRooms(); return;
    case 'login': tell('login-step', e.step); return;
    case 'term': case 'terms': hearTerms(e); return;
    case 'show': void go(e.id); return;
    case 'trees': S.trees = e.trees; drawRooms(); return;
    case 'closed': S.rooms.delete(e.room); if (here) void (S.sessions.some((s) => s.id === e.room) ? go(e.room) : fresh(S.last, true)); drawRooms(); return;
  }
}
const away = () => document.hidden || !document.hasFocus();
const sing = (what) => { if (only) return; const s = S.settings.sound; if (s === 'on' || (s === 'back' && away())) noot(what); };

// Keys, the same in every part of the window.
addEventListener('keydown', (e) => {
  konami(e);
  if (e.isComposing) return;
  const field = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName), done = () => { e.preventDefault(); e.stopPropagation(); };
  if (guiding()) { if (guideKeys(e)) done(); return; }
  if (finding || $('.veil')) return;
  if (document.activeElement?.closest('.term') && !e.metaKey) return; // these keys are for the program
  if (e.metaKey && e.shiftKey && e.key.toLowerCase() === 'd') { done(); return void (isMac && dictate()); }
  if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'd') { done(); return chooseBeside(); }
  if (only && e.metaKey && /^[nb,\\0-9]$/.test(e.key)) return done();
  if (e.metaKey && !e.ctrlKey && !e.altKey) {
    const f = { n: () => fresh(), k: find, j: () => S.page || models(), e: () => S.page || efforts(), ',': () => tell('page', S.page ? null : 'general'), '\\': () => openSide(!S.open), b: () => openLeft(!S.left), l: focus, o: folders }[e.key] ?? (/^[0-9]$/.test(e.key) ? () => tell('panel', Object.keys(PANELS)[(+e.key + 9) % 10]) : null);
    if (f) { done(); f(); } return;
  }
  if (S.page) { if (e.key === 'Escape') { done(); if (field) document.activeElement.blur(); else tell('page', null); } else if (e.key === '?' && !field) { done(); guide(true); } return; }
  if (e.key === 'Tab' && e.shiftKey && document.activeElement?.matches('.box textarea, body')) { done(); return nextMode(); }
  // On a line of the changes these keys mean the line, never the answer to a question.
  const near = document.activeElement?.closest('.marks, .comment');
  if (near && (/^(Enter| |ArrowUp|ArrowDown)$/.test(e.key) || (field && e.key === 'Escape'))) return;
  if (listKeys(e)) return done();
  if (e.key === 'Escape') { if (field && !document.activeElement.matches('.box textarea')) document.activeElement.blur(); else if (meta()?.busy) { done(); void call('stop', { room: S.current }).catch(say); } return; }
  if (e.key === '?' && (!field || (document.activeElement.matches('.box textarea') && !document.activeElement.value))) { done(); return guide(true); }
  if (!field && e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement?.tagName !== 'BUTTON') focus();
}, true);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault(); const path = e.dataTransfer.getData('application/x-penguin'); if (path) return void addFiles([path]);
  if (!isMac) addImages([...e.dataTransfer.files]); // the Mac app says where they are, see drop below
});
on('preview', (path) => { if (path.endsWith('/')) return; preview(path); tell('panel', 'files'); });
on('panel-again', () => showSide(true)); on('plugins', () => showSide(true));
// The empty top of the window moves it, as in every Mac app.
addEventListener('mousedown', (e) => { if (isMac && e.button === 0 && e.clientY < 52 && !e.target.closest('button,input,a,select,.pane,.page nav,.page main > *,.card')) void native(e.detail === 2 ? 'zoom' : 'drag'); });
// What the Mac window calls: a menu item, or a page change in the browser.
window.penguin = { beside, drop: addFiles, aimed, heard, menu: (what) => ({ new: () => fresh(), settings: () => tell('page', 'general'), side: () => openSide(!S.open), find, guide: () => guide(true), folder: folders }[what]?.()), web: webMoved, draft: setDraft, full: (on) => document.documentElement.classList.toggle('lights', !on) };
document.documentElement.classList.toggle('lights', isMac);

async function start(again) {
  const b = await call('boot');
  Object.assign(S, { spec: b.spec, settings: b.settings, level: b.level, seen: b.seen, folders: b.folders, last: S.last ?? b.last, home: b.home, models: b.models, limits: b.limits, tasks: b.tasks, devices: b.devices, phone: b.phone, plugins: b.plugins, trees: b.trees, update: b.update, sessions: b.sessions, pinned: b.pinned, ...b.layout });
  setWide(); near(); setLeft(); tell('tasks'); tell('machines');
  const old = S.rooms; S.rooms = new Map(); for (const r of [...b.rooms, ...b.visits]) { const o = old.get(r.meta?.id ?? r.visit.id); const n = keep(r); if (o) Object.assign(n, { draft: o.draft, pics: o.pics, files: o.files }); }
  tell('settings'); tell('level');
  void againTerms().catch(say);
  if (again && $('.veil')) return;
  if (again) { if (!S.rooms.has(S.current)) await fresh(S.last); else show(); return; }
  if (only) { if (onlyPanel) S.panel = onlyPanel; return go(only); }
  sideBtn.classList.add('on');
  if (!S.seen.includes('setup')) S.last = await setup();
  const open = [...S.rooms.values()].filter((r) => !r.visit).at(-1);
  if (open && open.items.size) { S.current = open.id; show(); } else await fresh(S.last);
}
void listen(hear, () => start(true));
start(false).catch((e) => { fill(greet, h('p', e.message)); say(e); });
