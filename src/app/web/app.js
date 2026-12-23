// Puts the window together: sessions on the left, the conversation in the middle, one utility on the right.
import { $, about, ago, base, call, clock, fill, h, isMac, line, listen, mark, native, only, onlyPanel, own, raw, spoken, sq, steady, t } from './kit.js';
import { asks, extreme, hostOf, keep, loose, machineOf, meta, ofProject, on, room, S, tell, tidy } from './state.js';
import { addMachine, again as reconnect, byHand, chooseFar, heading, standing } from './machines.js';
import { addItems, beat, jump, reach, showLive, showTalk, showWaits, talk } from './talk.js';
import { show as preview } from './files.js';
import { askPulls, pullOf, pullSign } from './pulls.js';
import { chooseFolder, heard, addFiles, addImages, buttons, closeList, dictate, dock, efforts, focus, folders, halt, listKeys, models, nextMode, notice, openList, say, setDraft, showDock } from './composer.js';
import { openPlug, plugged } from './plug.js';
import { aimed, divider, keepLayout, PANELS, placeWeb, showSide, side, webMoved, wide as setWide, WIDGETS, work as webWork } from './side.js';
import { againTerms, hearTerms, openTerm, showTerm } from './term.js';
import { restart, showPage, signIn, stays, TONES } from './pages.js';
import { guide, guideKeys, guiding, setup } from './guide.js';
import { konami, levelUp, peck, snow, still, sweep } from './fx.js';
import { icon } from './species.js';
import { art } from './art.js';
import { mine, myLevel } from './ranks.js';
import { noot } from './sound.js';

const app = $('#app');
const brand = h('button.brand', { 'aria-label': 'waddle', onclick: () => peck(brand) }, h('img', { src: 'wordmark.svg', alt: 'waddle', draggable: 'false' }));
const fold = () => h('button.tool.fold', { title: 'Left side  ⌘B', 'aria-label': 'Left side', onclick: () => openLeft(!S.left) }, line('left'));
const rooms = h('div.rooms'), me = h('button.me', { onclick: () => tell('page', 'profile') }), gear = h('button.gear', { title: 'Settings  ⌘,', 'aria-label': 'Settings', onclick: () => tell('page', 'general') }, line('gear'));
const nav = (id, sign, name, ...more) => h('button.nav', { 'data-page': id, onclick: () => tell('page', S.page === id ? null : id) }, line(sign), name, ...more);
const later = nav('schedule', 'clock', 'Scheduled', h('small')), files = nav('files', 'context', 'Context'), extras = nav('extensions', 'extensions', 'Extensions'), post = h('button.gear', { title: 'Inbox', 'aria-label': 'Inbox', onclick: () => tell('page', S.page === 'inbox' ? null : 'inbox') }, line('inbox'), h('i'));
const left = h('div.left', h('div.top', brand, fold()), h('button.nav.search', { onclick: () => find() }, line('find'), 'Search', h('kbd', '⌘K')), h('button.nav', { onclick: () => fresh() }, line('plus'), 'New session', h('kbd', '⌘N')), files, extras, later, rooms, h('div.foot', me, post, gear));
const far = h('button.far-sign', { hidden: true, onclick: () => tell('page', 'machines') });
const title = h('div.title.cut', { title: 'Rename', ondblclick: () => rename(S.current) }), track = h('div.track'), now = h('span.cut'), time = h('span', { style: 'flex:none;font-variant-numeric:tabular-nums' });
const work = h('button.work', { title: 'Steps', onclick: () => tell('panel', 'context') }, track, now, time), crowd = h('button.tool', { title: 'People', 'aria-label': 'People', onclick: () => tell('panel', 'people') }, line('share'));
const sideBtn = h('button.tool', { title: 'Right side  ⌘\\', 'aria-label': 'Right side', onclick: () => openSide(!S.open) }, line('side'));
const words = h('div'), greet = h('div.greet', art(false), words);
const mid = h('div.mid', h('div.bar', fold(), title, far, work, crowd, only ? h('button.tool', { title: 'Close  ⌘D', 'aria-label': 'Close', onclick: () => parent.waddle.beside(null) }, line('close')) : sideBtn), talk, greet, dock);
const near = (to = S.near) => { S.near = Math.round(Math.max(200, Math.min(420, to))); document.documentElement.style.setProperty('--near', `${S.near}px`); };
const next = h('div.beside');
if (only) app.classList.add('solo', ...(onlyPanel ? ['panel'] : []));
app.append(left, mid, next, side, divider('Left side', 1, () => S.near, near, 248));

// Drawing the parts that belong to no other file.
function drawRooms() {
  if (dragged) return; // drawn when it is put down
  if (rooms.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // a title is being written
  const seen = new Set(), all = [];
  for (const r of S.rooms.values()) if (!r.visit && r.meta && (r.items.size || r.meta.busy)) { seen.add(r.id); const old = S.sessions.find((s) => s.id === r.id); all.push({ id: r.id, title: r.meta.title, cwd: r.meta.cwd, at: r.meta.busy ? Date.now() : old?.at ?? r.at ?? Date.now(), by: r.meta.model?.family, meta: r.meta }); }
  for (const s of S.sessions) if (!seen.has(s.id)) all.push(s);
  const alone = all.filter((s) => loose(s.cwd) && !hostOf(s.cwd)).sort((a, b) => b.at - a.at), by = new Map(); for (const s of all.filter((s) => !loose(s.cwd)).sort((a, b) => b.at - a.at)) { const at = ofProject(s.cwd); by.set(at, [...(by.get(at) ?? []), s]); }
  const others = [...by].filter(([at]) => !S.projects.includes(at) && !hostOf(at)).flatMap(([, list]) => list).sort((a, b) => b.at - a.at);
  const row = (id, name, m, more, by, where, group = '') => {
    const tree = S.trees[all.find((s) => s.id === id)?.cwd];
    const key = `${group}${id}`, opened = more && menu?.key === key;
    const main = h(`button.room${S.current === id ? '.on' : ''}`, { onclick: () => go(id), title: where ? `${name}, ${where}` : null, 'data-id': id, oncontextmenu(e) { e.preventDefault(); if (more) options(id, key); } }, mark(by ?? 'none'), h('span.cut.grow', name ? own(name) : 'New session', where && h('span.dim', own(`  ${where}`))), tree && pullSign(pullOf(tree.parent, tree.branch)), group && hostOf(all.find((s) => s.id === id)?.cwd) && h('span.sign.dim', { title: hostOf(all.find((s) => s.id === id).cwd) }, line('server', 12)), status(id, m));
    return more ? h('div.limb', h(`div.head${opened ? '.opened' : ''}`, main, h('button.add', { title: 'More', 'aria-label': 'More', 'aria-expanded': opened, onclick: () => options(id, key) }, line('more', 14))), opened && drawMenu()) : main;
  };
  const pinned = S.pinned.map((id) => all.find((s) => s.id === id)).filter(Boolean);
  const visits = [...S.rooms.values()].filter((r) => r.visit), top = rooms.scrollTop;
  const from = new Map([['With others', visits]]);
  fill(rooms, [...from].map(([name, list]) => list.length > 0 && [h('h3.cut', name), list.map((r) => row(r.id, r.meta?.title || r.visit.people.find((p) => p.role === 'host')?.name || 'A friend', r.meta, false, r.meta?.model?.family))]),
    pinned.length > 0 && [h('h3', 'Pinned'), pinned.map((s) => row(s.id, s.title, s.meta, true, s.by, loose(s.cwd) ? '' : base(ofProject(s.cwd)), 'pin '))],
    alone.length > 0 && [h('h3.split', 'Sessions', h('button.add', { title: 'New session without a folder', 'aria-label': 'New session without a folder', onclick: () => fresh(null) }, line('plus', 14))), alone.slice(0, wide.has(S.loose) ? 200 : 8).map((s) => row(s.id, s.title, s.meta, true, s.by)), alone.length > 8 && !wide.has(S.loose) && h('button.room.dim', { onclick() { wide.add(S.loose); drawRooms(); } }, `${alone.length - 8} more`)],
    h('h3.split', 'Projects', h('button.add', { title: 'New project', 'aria-label': 'New project', onclick: () => newProject() }, line('plus', 14))),
    S.projects.filter((cwd) => !hostOf(cwd)).map((cwd) => project(cwd, base(cwd), by.get(cwd) ?? [], row)),
    // Sessions that began somewhere else, in the terminal for one. They never make a project of themselves.
    others.length > 0 && project(OTHERS, 'Other folders', others, row),
    // Each other machine has a heading of its own, so that where a session works is seen before it is read.
    S.machines.map((m) => { const key = `machine ${m.host}`, rest = all.filter((s) => hostOf(s.cwd) === m.host && !S.projects.includes(ofProject(s.cwd))).sort((a, b) => b.at - a.at); return [heading(m, menu?.key === key, () => machineMenu(m, key), drawMenu),
      S.projects.filter((cwd) => hostOf(cwd) === m.host).map((cwd) => project(cwd, base(cwd), by.get(cwd) ?? [], row)), rest.slice(0, 8).map((s) => row(s.id, s.title, s.meta, true, s.by, loose(s.cwd) ? '' : base(s.cwd)))]; }),
    !S.machines.length && h('h3.split', 'Another machine', h('button.add', { title: 'Add a machine', 'aria-label': 'Add a machine', onclick: () => addMachine().catch(say) }, line('plus', 14))));
  rooms.scrollTop = top;
  if (menu) { const all = [...rooms.querySelectorAll('.menu button')]; if (!all.length) menu = null; else if (menu.at >= 0) (all[menu.at] ?? all[0]).focus({ preventScroll: true }); }
}
const OTHERS = 'others';
/** One project with its sessions. The list is yours: a session never adds a project to it. */
function project(cwd, name, list, row) {
  const other = cwd === OTHERS, shut = other ? !S.shut.includes(OTHERS) : S.shut.includes(cwd), all = shut ? [] : list.slice(0, wide.has(cwd) ? 200 : 6), key = `project ${cwd}`, opened = menu?.key === key;
  const flip = () => { S.shut = S.shut.includes(cwd) ? S.shut.filter((f) => f !== cwd) : [...S.shut, cwd]; opening = shut ? cwd : ''; drawRooms(); opening = ''; [...rooms.querySelectorAll('.head > .room')].find((b) => b.dataset.cwd === cwd)?.focus({ preventScroll: true }); void keepLayout(); };
  const tone = S.tones[cwd];
  return h(`div.project${shut ? '.shut' : ''}${opening === cwd ? '.opens' : ''}${tone ? '.toned' : ''}`, { c: tone, 'data-project': other ? null : cwd },
    h(`div.head${opened ? '.opened' : ''}`, h(`button.room${other ? '.dim' : ''}`, { title: other ? null : cwd, 'data-cwd': cwd, 'aria-expanded': !shut, onclick: flip, ...(!other && drag(cwd)), oncontextmenu(e) { e.preventDefault(); if (!other) projectMenu(cwd, key); } }, line('next', 12), tone && sq(tone), h('span.cut.grow', other ? name : own(name)), !other && pullSign(pullOf(cwd)), shut && loudest(list)),
      !other && h('button.add.second', { title: 'More', 'aria-label': 'More', 'aria-expanded': opened, onclick: () => projectMenu(cwd, key) }, line('more', 14)), !other && h('button.add', { title: 'New session here', 'aria-label': 'New session here', onclick: () => fresh(cwd) }, line('plus', 14))),
    opened && drawMenu(),
    !shut && h('div.kids', all.map((s) => row(s.id, s.title, s.meta, true, s.by, S.trees[s.cwd]?.branch ?? (other ? base(s.cwd) : ''))), list.length > all.length && h('button.room.dim', { onclick() { wide.add(cwd); drawRooms(); } }, `${list.length - all.length} more`)));
}
// A project is dragged by its row and takes its sessions along.
let dragged = null;
const drag = (cwd) => ({
  draggable: 'true',
  ondragstart(e) { const el = e.target.closest('.project'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', base(cwd)); setTimeout(() => { dragged = el; el.classList.add('held'); }); },
  ondragend() { dragged?.classList.remove('held'); dragged = null; void order([...rooms.querySelectorAll('[data-project]')].map((p) => p.dataset.project)); },
});
rooms.addEventListener('dragover', (e) => {
  if (!dragged) return; e.preventDefault(); const over = e.target.closest('[data-project]'); if (!over || over === dragged) return;
  const b = over.getBoundingClientRect(); if (e.clientY < b.y + b.height / 2) over.before(dragged); else over.after(dragged);
});
async function order(list) {
  const old = S.projects; if (list.join('\n') === old.join('\n')) return drawRooms();
  S.projects = list; drawRooms(); try { S.projects = await call('projectOrder', { projects: list }); } catch (e) { S.projects = old; say(e); } drawRooms();
}
async function shift(cwd, by) { const list = S.projects.filter((p) => p !== cwd); list.splice(S.projects.indexOf(cwd) + by, 0, cwd); await order(list); [...rooms.querySelectorAll('.head > .room')].find((b) => b.dataset.cwd === cwd)?.focus({ preventScroll: true }); }
// What can be done with a row opens under that row, in the left side, and nowhere else.
let menu = null;
function openMenu(key, rows, title = '') { const same = menu?.key === key && !title; menu = same ? null : { key, rows: rows.filter(Boolean), title, at: 0 }; drawRooms(); rooms.querySelector('.menu')?.scrollIntoView({ block: 'nearest' }); }
function closeMenu(back) { if (!menu) return; const id = menu.key; menu = null; drawRooms(); if (back) [...rooms.querySelectorAll('.room')].find((b) => id.endsWith(b.dataset.id ?? b.dataset.cwd))?.focus({ preventScroll: true }); }
function drawMenu() {
  const place = (b) => [...rooms.querySelectorAll('.menu button')].indexOf(b);
  const step = (by) => { const all = [...rooms.querySelectorAll('.menu button')]; menu.at = (menu.at + by + all.length) % all.length; all[menu.at]?.focus(); };
  return h('div.menu', { role: 'menu', onkeydown(e) { const by = { ArrowDown: 1, ArrowUp: -1, ...(e.target.closest('.swatches') && { ArrowRight: 1, ArrowLeft: -1 }) }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); step(by); } } }, menu.title && h('p', menu.title),
    menu.rows.map((x) => (x.pick ? h('div.swatches', { role: 'group', 'aria-label': x.name }, Object.entries(TONES).map(([id, name]) => h('button', { role: 'menuitemradio', 'aria-checked': (x.now ?? 'ink') === id, 'aria-label': name, title: name, onfocus() { menu.at = place(this); }, onclick: () => x.pick(id) }, h('i', { c: id === 'ink' ? 'dim' : id })))) : h(`button${x.c ? '.loud' : ''}`, { role: 'menuitem', c: x.c, title: x.note, onfocus() { menu.at = place(this); }, onclick() { if (!x.stays) menu = null; if (!x.stays) drawRooms(); void x.run?.(); } }, h('span.cut', x.name)))));
}
addEventListener('mousedown', (e) => { if (menu && !e.target.closest('.menu, .head.opened')) closeMenu(); });
function machineMenu(m, key) {
  const drop = (all) => async () => { try { S.machines = await call('machineDrop', { host: m.host, all }); S.projects = S.projects.filter((p) => hostOf(p) !== m.host); S.sessions = S.sessions.filter((s) => s.host !== m.host); drawRooms(); tell('machines'); } catch (e) { say(e); } };
  openMenu(key, [
    m.state === 'here' && { name: 'New project there', run: () => newProject(m.host) }, m.state === 'here' && { name: 'New session without a folder', run: () => fresh(m.loose) },
    m.state !== 'here' && m.state !== 'connects' && { name: 'Connect again', run: () => reconnect(m.host) }, m.state === 'refused' && { name: 'Open ssh in a terminal', run: () => byHand(m.host) },
    { name: 'Add another machine', run: () => addMachine().catch(say) },
    { name: 'Remove', stays: true, run: () => openMenu(key, [{ name: 'From this list', note: 'What is there stays', run: drop(false) }, m.state === 'here' && { name: 'With everything there', c: 'rose', run: drop(true) }, { name: 'Cancel' }], 'Your project folders stay in any case') },
  ]);
}
function projectMenu(cwd, key) {
  openMenu(key, [
    { name: 'New session', run: () => fresh(cwd) },
    { name: 'New session on a branch', run: () => branch(cwd) },
    isMac && !hostOf(cwd) && { name: 'Show in Finder', run: () => call('reveal', { path: cwd }).catch(say) },
    { name: 'Color', now: S.tones[cwd], async pick(tone) { try { S.tones = await call('projectTone', { cwd, tone }); menu = null; drawRooms(); } catch (e) { say(e); } } },
    S.projects.indexOf(cwd) > 0 && { name: 'Up', run: () => shift(cwd, -1) },
    S.projects.indexOf(cwd) < S.projects.length - 1 && { name: 'Down', run: () => shift(cwd, 1) },
    { name: 'Remove from the list', note: 'Its files and sessions stay', async run() { try { S.projects = await call('project', { cwd, on: false }); drawRooms(); } catch (e) { say(e); } } },
  ]);
}
/** Only this adds a project: you choose a folder. Its first session starts empty and shows once you write. */
async function newProject(host) {
  try { const cwd = await (host ? chooseFar(host) : chooseFolder()); if (!cwd) return; S.projects = await call('project', { cwd, on: true }); S.shut = S.shut.filter((f) => f !== cwd); await fresh(ofProject(cwd)); } catch (e) { say(e); }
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
const drawMe = () => fill(me, raw(icon(S.settings.bird ?? 'emperor', 28, S.settings.tone ?? 'ink')), h('span.cut', S.settings.name === 'Me' ? 'Profile' : S.settings.name), myLevel());
function drawBar() {
  const r = room(), m = r?.meta;
  fill(title, m?.title ? own(m.title) : (m && r.items.size ? 'New session' : ''));
  const busy = !!m?.busy; work.classList.toggle('on', busy); work.disabled = !busy;
  if (busy) {
    const steps = m.steps.filter(() => m.steps.some((s) => s.state !== 'done'));
    const shape = steps.map((s) => s.state).join() || 'one';
    if (track.dataset.shape !== shape) { track.dataset.shape = shape; const all = steps.length ? steps.map((s) => (s.state === 'todo' ? '' : s.state)) : ['now']; if (track.children.length !== all.length) fill(track, all.map(() => h('i'))); all.forEach((c, i) => { if (track.children[i].className !== c) track.children[i].className = c; }); steady(track); }
    const step = steps.find((s) => s.state === 'now');
    fill(now, asks(m) ? 'Waits for you' : step ? own(step.text) : m.now, step && !asks(m) && h('span', { style: 'opacity:.7' }, `  ${m.now}`));
    tick();
  }
  const at = machineOf(m), says = at && standing(at); far.hidden = !m?.host; if (m?.host) { far.title = at?.text || (at?.state === 'here' ? 'This session runs there, also while this Mac sleeps' : 'What runs there goes on'); fill(far, line('server', 14), h('span.cut', own(m.host)), at && at.state !== 'here' && [sq(at.state === 'refused' ? 'rose' : 'cloud'), h('span.cut', says)]); }
  const people = (r?.visit?.people ?? m?.people ?? []).filter((p) => p.here);
  fill(crowd, people.length > 1 ? h('span', { style: 'display:flex;gap:2px' }, people.slice(0, 4).map((p) => raw(icon(p.bird, 20, p.tone ?? 'ink')))) : line('share')); crowd.style.width = people.length > 1 ? 'auto' : '';
  const bare = !(r && (r.items.size || r.live.length)); app.classList.toggle('bare', bare); art(bare); drawGreet();
  document.title = m?.title ? `${m.title} · waddle` : 'waddle';
}
/** An empty session asks what to do and says where you are. */
function drawGreet() {
  const m = meta(), a = m && S.around.get(m.cwd), name = S.settings.name === 'Me' ? '' : `, ${S.settings.name}`;
  fill(words, h('h1', `What are we building${name}?`), h('p', [m?.host && own(m.host), m && !loose(m.cwd) && own(base(ofProject(m.cwd))), a?.branch && own(a.branch), a?.changed && `${a.changed} ${a.changed === 1 ? 'file' : 'files'} changed`].filter(Boolean).map((x) => h('span', x))));
}
/** Branch, changes and notes of the folder, for the greeting and the grey hint. */
async function look() { const r = room(); if (!r?.meta || r.visit) return; if (!loose(r.meta.cwd)) void askPulls([ofProject(r.meta.cwd)]); const a = await call('around', { room: r.id }).catch(() => null); if (a) { S.around.set(r.meta.cwd, a); if (S.current === r.id) { drawGreet(); tell('around'); } } }
const drawLater = () => { const n = S.tasks.filter((t) => t.on).length; later.lastChild.textContent = n || ''; };
const tick = () => { beat(); const m = meta(); if (m?.busy && m.since) time.textContent = [clock(Date.now() - m.since), m.left > 0 && !asks(m) && about(m.left)].filter(Boolean).join('   '); };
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
  if (only) return parent.waddle.beside(what);
  if (!what) { next.replaceChildren(); app.classList.remove('two'); next.dataset.what = ''; setTimeout(placeWeb, 280); return void focus(); }
  if (innerWidth < 900) return notice('The window is too narrow for two', 'dim');
  if (innerWidth - (S.left ? S.near : 0) - (S.open ? Math.min(S.width, 340) : 0) < 780) { openSide(false); if (innerWidth - (S.left ? S.near : 0) < 780) openLeft(false); }
  const q = new URLSearchParams({ only: what.id, ...(what.panel && { panel: what.panel }) });
  document.documentElement.style.removeProperty('--beside'); app.classList.add('two'); next.dataset.what = q; fill(next, half, h('iframe', { src: `/?${q}`, title: 'Beside' })); setTimeout(placeWeb, 280);
}
const half = divider('Beside', -1, () => next.offsetWidth, (to) => document.documentElement.style.setProperty('--beside', `${Math.round(Math.max(340, Math.min(next.offsetWidth + mid.offsetWidth - 340, to)))}px`), 480);
function chooseBeside() {
  if (only || next.dataset.what) return beside(null);
  const r = room(); if (!r?.meta || r.visit) return notice('Open a session of your own first', 'dim');
  openList({ id: 'beside', title: 'Beside this session', rows: [
    ...['terminal', 'changes', 'files', 'context'].map((id) => ({ name: PANELS[id], note: 'Of this session', run: () => beside({ id: r.id, panel: id }) })),
    ...S.sessions.filter((s) => s.id !== r.id).slice(0, 20).map((s) => ({ name: s.title, note: `${base(s.cwd)}   ${ago(s.at)}`, run: () => beside({ id: s.id }) })),
  ] });
}
/** A new session goes into the project you are in. Without a project you choose one first. */
async function fresh(cwd, stay) {
  // null is a session without a folder; nothing at all is one where you are now.
  const now = room()?.visit ? null : meta()?.cwd;
  if (cwd === undefined) cwd = now ? (loose(now) ? (hostOf(now) ? S.machines.find((m) => m.host === hostOf(now))?.loose ?? null : null) : ofProject(now)) : S.projects.includes(S.last) ? S.last : S.projects[0] ?? null;
  // The place of a machine itself stands for a session without a folder there.
  const free = cwd && S.machines.find((m) => m.loose === cwd); if (free) { try { const r = keep(await call('new', { host: free.host })); S.current = r.id; tell('page', null); show(); } catch (e) { say(e); } return; }
  const spare = [...S.rooms.values()].find((r) => !r.visit && r.meta && (cwd ? r.meta.cwd === cwd : loose(r.meta.cwd) && !r.meta.host) && !r.items.size && !r.meta.busy && !(r.meta.people ?? []).length);
  try { const r = spare ?? keep(await call('new', { cwd })); if (cwd) S.last = cwd; S.current = r.id; if (!stay) tell('page', null); show(); } catch (e) { say(e); }
}
function show() { closeList(); showTalk(); showDock(); buttons(); drawBar(); drawRooms(); showSide(); void look(); if (!only) guide(); }
on('wiped', (list) => { S.sessions = list; S.pinned = []; for (const [id, r] of S.rooms) if (!r.visit) S.rooms.delete(id); void fresh(undefined, true); });
const refresh = async () => { S.sessions = await call('sessions').catch(() => S.sessions); drawRooms(); };
/** The left side folds away. What was in its first row moves to the bar in the middle. */
function setLeft() { app.classList.toggle('folded', !S.left); left.inert = !S.left; placeNewer(); setTimeout(placeWeb, 280); }
function openLeft(open) { if (only) return; S.left = open; gave = false; setLeft(); if (open && S.open && tight()) openSide(false); void keepLayout(); }
/** Both sides open leave the conversation less than it needs. */
const tight = () => innerWidth - S.near - S.width < 420; let gave = false;
function openSide(open) { if (only) return; S.open = open; if (open && S.left && tight()) { S.left = false; gave = true; setLeft(); } else if (!open && gave) { S.left = true; gave = false; setLeft(); } app.classList.toggle('closed', !open); sideBtn.classList.toggle('on', open); if (open) showSide(true); setTimeout(placeWeb, 280); placeWeb(); }
// A narrow window keeps the conversation. The right side comes back when there is room, if it was open.
let narrow = false;
addEventListener('resize', () => { const n = innerWidth < 1000; if (n === narrow) return; narrow = n; if (n && S.open) { openSide(false); squeezed = true; } else if (!n && squeezed) { openSide(true); squeezed = false; } });
let squeezed = false;
// Under 640 px the left side folds too, for as long as the window is that narrow. The kept layout does not change.
let thin = false;
const thinner = () => { const n = innerWidth < 640; if (n === thin || only) return; thin = n; if (n && S.left) { S.left = false; setLeft(); folded = true; } else if (!n && folded) { S.left = true; setLeft(); folded = false; } };
let folded = false; addEventListener('resize', thinner);
addEventListener('focus', () => { looked(); if (!only) void askPulls(S.projects); });
// While checks run, their count moves on by itself.
setInterval(() => { if (!document.hidden && !only) void askPulls([...S.pulls].filter(([, p]) => p.list?.some((x) => x.checks === 'running')).map(([cwd]) => cwd)); }, 61_000);
on('pulls', () => drawRooms());
// A newer Waddle: a note above your profile at the bottom left, or above the composer while the left side is folded.
const newer = h('div.newer', { role: 'status', hidden: true }); let put = '';
function placeNewer() { if (only) return; if (S.left) left.querySelector('.foot').before(newer); else dock.prepend(newer); drawNewer(); }
function drawNewer() {
  const u = S.update, step = u && `${u.next} ${/^(ready|restarts)$/.test(u.state)}`, shows = !!u?.next && /^(loads|opens|ready|restarts|failed)$/.test(u.state) && put !== step && (S.left || !/^(loads|opens)$/.test(u.state)); newer.hidden = !shows; if (!shows) return;
  const says = { loads: `Loading, ${u.part ?? 0}%`, opens: 'Checking the download', restarts: 'Restarting', failed: u.text }[u.state], later = h('button.btn', { onclick() { put = step; drawNewer(); } }, u.state === 'ready' ? 'Later' : 'Close');
  if (newer.dataset.state === u.state && u.state === 'loads') { newer.children[1].textContent = t(says); newer.querySelector('.meter i').style.width = `${u.part ?? 0}%`; return; }
  newer.dataset.state = u.state;
  fill(newer, h('div', u.state === 'ready' ? `Waddle ${u.next} is ready` : `Waddle ${u.next} is out`), says && h('p', says), u.state === 'loads' && h('div.meter', h('i', { c: 'ink', style: `width:${u.part ?? 0}%` })), u.state === 'ready' && h('div.btns', h('button.btn.go', { onclick: restart }, 'Restart'), later), u.state === 'failed' && h('div.btns', h('button.btn.go', { onclick: () => call('outside', { url: 'https://github.com/Kungie/waddle/releases/latest' }).catch(say) }, 'Open'), later));
}
on('update', drawNewer);
const asName = (id) => S.rooms.get(id)?.meta?.title ?? S.sessions.find((s) => s.id === id)?.title ?? '';
/** What can be done with a session. */
function options(id, key = id) {
  const cwd = S.rooms.get(id)?.meta?.cwd ?? S.sessions.find((s) => s.id === id)?.cwd, on = S.pinned.includes(id), saved = !!S.sessions.find((s) => s.id === id) || S.rooms.get(id)?.items.size;
  if (!saved) return;
  openMenu(key, [
    { name: 'Rename', run: () => rename(id) },
    { name: on ? 'Unpin' : 'Pin', run: () => pin(id, !on) },
    !hostOf(cwd) && { name: 'Move', stays: true, run: () => moveTo(id, key, cwd) },
    { name: 'Copy', async run() { try { const r = keep(await call('fork', { id })); await refresh(); void go(r.id); } catch (e) { say(e); } } },
    id !== S.current && { name: 'Open beside', run: () => beside({ id }) },
    isMac && loose(cwd) && !hostOf(cwd) && { name: 'Show in Finder', run: () => call('reveal', { path: cwd }).catch(say) },
    { name: 'Delete', stays: true, run: () => openMenu(key, [{ name: 'Delete', c: 'rose', run: () => bin(id) }, { name: 'Cancel' }], S.trees[cwd] ? 'Its branch stays if it has commits' : 'It goes to the Trash, files stay') },
  ]);
}
async function pin(id, on) { try { S.pinned = await call('pin', { id, on }); drawRooms(); } catch (e) { say(e); } }
async function bin(id) { const was = S.sessions; S.sessions = was.filter((s) => s.id !== id); try { S.sessions = await call('remove', { id }); S.rooms.delete(id); S.pinned = S.pinned.filter((p) => p !== id); if (S.current === id) await fresh(); else drawRooms(); } catch (e) { S.sessions = was; say(e); } }
/** A session that works in a copy of the project, on its own branch. Nothing it does shows in the project until you bring it in. */
async function branch(cwd = room()?.visit ? S.last : meta()?.cwd ?? S.last) {
  if (!cwd) return folders(); notice('Making a branch', 'mask');
  try { const r = keep(await call('branch', { cwd })); notice(''); S.current = r.id; tell('page', null); show(); } catch (e) { say(e); }
}
function moveTo(id, key, from) {
  const move = async (cwd) => {
    const here = S.current === id;
    try { S.sessions = await call('move', { id, cwd }); S.projects = await call('project', { cwd, on: true }); S.rooms.delete(id); S.shut = S.shut.filter((f) => f !== cwd); drawRooms(); if (here) await go(id); notice(`Now in ${base(cwd)}`, 'dim'); } catch (e) { say(e); }
  };
  openMenu(key, [...S.projects.filter((f) => f !== from && !hostOf(f)).map((f) => ({ name: own(base(f)), note: tidy(f), run: () => move(f) })), { name: 'Another folder', async run() { try { const f = await chooseFolder(); if (f && f !== from) await move(f); } catch (e) { say(e); } } }], 'Move to');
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
  const all = [...[...S.rooms.values()].filter((r) => r.visit).map((r) => ({ name: r.meta?.title || 'A friend', note: 'With others', run: () => go(r.id) })), ...S.sessions.map((s) => ({ name: s.title, note: `${s.host ? `${s.host}   ` : ''}${loose(s.cwd) ? '' : `${base(s.cwd)}   `}${ago(s.at)}`, run: () => go(s.id) })), ...Object.entries(PANELS).map(([id, name]) => ({ name, note: 'Right side', run: () => tell('panel', id) })), ...plugged().map((p) => ({ name: p.name, note: `Plugin   ${p.of}`, run: () => openPlug(p.id) })), ...S.terms.map((t) => ({ name: t.name, note: `Terminal   ${base(t.cwd)}`, run: () => showTerm(t.id) })), { name: 'New shell', note: 'Terminal', run: () => openTerm() }, { name: 'Beside', note: '⌘D', run: chooseBeside }, { name: 'New session', note: '⌘N', run: () => fresh() }, { name: 'New project', note: 'Choose a folder', run: () => newProject() }, { name: 'Context', note: 'Files that go along', run: () => tell('page', 'files') }, { name: 'Extensions', note: 'Servers and plugins', run: () => tell('page', 'extensions') }, { name: 'Scheduled', note: 'Tasks for later', run: () => tell('page', 'schedule') }, { name: 'Inbox', note: 'Invitations and news', run: () => tell('page', 'inbox') }, { name: 'Settings', note: '⌘,', run: () => tell('page', 'general') }];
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
  if (/^(?:waddle|penguin):/.test(code ?? '')) return void enter(code);
  const field = h('input.field', { placeholder: 'waddle:', spellcheck: 'false', 'aria-label': 'Invite', style: 'margin-top:14px;width:100%', onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') { close(); void enter(field.value.trim()); } if (e.key === 'Escape') close(); } }), veil = h('div.veil', { onclick: () => close() });
  const card = h('div.card.mid2', { role: 'dialog' }, h('h1', 'Join a friend'), h('p.dim', 'Paste the invite. You both need the same network or VPN.'), field, h('div.btns', h('button.btn.go', { onclick() { close(); void enter(field.value.trim()); } }, 'Join'), h('button.btn', { onclick: () => close() }, 'Cancel')));
  const close = () => { veil.remove(); card.remove(); placeWeb(); };
  document.body.append(veil, card); field.focus(); placeWeb();
}

on('panel', (id) => { if (S.page) tell('page', null); if (S.open && S.panel === id && $('.pane')) return showSide(true); S.panel = id; if (!S.open) openSide(true); showSide(); setTimeout(() => guide(), 280); });
on('page', (id) => { if (id === S.page) return; if (id && !S.page) document.activeElement?.blur(); S.page = id; showPage(app); setLeft(); me.classList.toggle('on', id === 'profile'); for (const b of [later, files, extras]) b.classList.toggle('on', b.dataset.page === id); post.classList.toggle('on', id === 'inbox'); gear.classList.toggle('on', !!id && !['profile', 'schedule', 'files', 'extensions', 'inbox'].includes(id)); placeWeb(); if (id) guide(); else focus(); });
on('go', (id) => void go(id)); on('tasks', drawLater);
on('inbox', () => post.classList.toggle('news', S.inbox.new > 0));
on('beside', () => chooseBeside()); on('new', (cwd) => void fresh(cwd)); on('new-project', () => void newProject()); on('far-project', (host) => void newProject(host)); on('machine', () => void addMachine().catch(say)); on('opened-card', placeWeb); on('closed-card', () => { placeWeb(); focus(); });
on('machines', () => { if (only && !meta()?.host) return; drawRooms(); drawBar(); if (meta()?.host) tell('models'); }); on('look', () => void look()); on('branch', () => void branch()); on('login', (x) => (x.id ? signIn(x.id, 'oauth', x.host) : signIn(x))); on('join', join); on('jump', jump); on('guide', guide); on('guided', placeWeb);
on('extreme', snow);
let theme = '';
on('settings', () => {
  // Another language: every word is drawn anew, on the page where you chose it.
  if (S.settings.language !== spoken) { sessionStorage.setItem('back', JSON.stringify({ id: S.current, page: S.page })); return location.reload(); }
  if (S.settings.theme !== theme) { theme = document.documentElement.dataset.theme = S.settings.theme; if (!only) void native('theme', { theme }); }
  document.documentElement.style.setProperty('--size', `${S.settings.textSize}px`); document.documentElement.classList.toggle('still', S.settings.motion === true); drawMe(); drawGreet(); snow(extreme(meta()) && !!S.settings.effects && !still());
});

// What the server tells.
function hear(e) {
  const r = S.rooms.get(e.room), here = e.room === S.current;
  switch (e.type) {
    case 'meta': {
      if (!r) return;
      const old = r.meta; r.meta = e.meta;
      if (old?.busy && !e.meta.busy) { r.at = Date.now(); if (!here || away()) S.ends.set(r.id, e.meta.failed ? 'failed' : 'done'); if (away()) void native('attention'); if (!r.visit) { sing('done'); if (!loose(e.meta.cwd)) void askPulls([ofProject(e.meta.cwd)], true); } void refresh(); if (here) { tell('settled'); void look(); } }
      if (old?.busy !== e.meta.busy) void native('busy', { count: [...S.rooms.values()].filter((x) => !x.visit && x.meta?.busy).length });
      if ((e.meta.ask?.rows && !old?.ask) || (e.meta.hand && !old?.hand)) { if (away()) void native('attention'); if (old) sing('ask'); }
      if (here) { if (old?.effort !== e.meta.effort && old && e.meta.effort === 'agentic') sweep('violet'); if (old && old.mode !== e.meta.mode) sweep({ ask: 'ink', auto: 'cloud', plan: 'violet' }[e.meta.mode]); tell('meta'); drawBar(); showWaits(); }
      if (!old || old.busy !== e.meta.busy || !!asks(old) !== !!asks(e.meta) || old.title !== e.meta.title || old.model?.family !== e.meta.model?.family) drawRooms();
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
    case 'notice': if (!e.room || here) notice(e.text, { error: 'rose', warning: 'cloud' }[e.tone], e.page); return;
    case 'servers': tell('servers'); return;
    case 'servers-away': S.servers = e.servers; tell('servers'); return;
    case 'machines': S.machines = e.machines; tell('machines'); return;
    // A machine is back: its lists, and the sessions that are open there, as they are now.
    case 'far': {
      S.sessions = [...S.sessions.filter((s) => s.host !== e.host), ...e.sessions].sort((a, b) => b.at - a.at); for (const w of e.rooms) keep(w);
      const now = room(), gone = now?.meta?.host === e.host && !e.rooms.some((w) => w.meta.id === now.id);
      for (const [id, r] of S.rooms) if (r.meta?.host === e.host && !e.rooms.some((w) => w.meta.id === id)) S.rooms.delete(id);
      if (gone) void (e.sessions.some((s) => s.id === now.id) ? go(now.id) : fresh(undefined, true)); else if (now?.meta?.host === e.host) show(); else drawRooms(); return;
    }
    case 'level': { const was = S.level; S.level = e.level; if (was !== e.level) sweep({ Cloud: 'cloud', Mask: 'mask', Local: 'local' }[e.level]); tell('level'); return; }
    case 'update': S.update = { ...e.update, asked: e.update.state === 'none' }; tell('update'); return;
    case 'settings': S.settings = e.settings; tell('settings'); return;
    case 'models': S.models = e.models; tell('models'); return;
    case 'levels': S.levels = e.levels; if (e.up && S.settings.levels) levelUp(e.bird, e.up); if (e.you && mine('you')) levelUp('you', e.you); tell('levels'); return;
    case 'limits': S.limits = e.limits; tell('limits'); return;
    case 'schedule': S.tasks = e.tasks; tell('tasks'); tell('tasks-heard'); return;
    case 'me': S.me = e.me; tell('me'); return;
    case 'inbox': S.inbox = e.inbox; tell('inbox'); return;
    case 'room': if (!S.rooms.has(e.meta.id) || !S.rooms.get(e.meta.id).meta) keep(e); drawRooms(); return;
    case 'login': tell('login-step', { ...e.step, host: e.host }); return;
    case 'web': void webWork(e); return;
    case 'term': case 'terms': hearTerms(e); return;
    case 'show': void go(e.id); return;
    case 'trees': S.trees = e.trees; drawRooms(); return;
    case 'closed': S.rooms.delete(e.room); if (here) void (S.sessions.some((s) => s.id === e.room) ? go(e.room) : fresh(S.last ?? undefined, true)); drawRooms(); return;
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
  if (menu && e.key === 'Escape') { done(); return closeMenu(true); }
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
  if (e.key === 'Escape') { if (field && !document.activeElement.matches('.box textarea')) document.activeElement.blur(); else if (meta()?.busy) { done(); void halt(); } return; }
  if (e.key === '?' && (!field || (document.activeElement.matches('.box textarea') && !document.activeElement.value))) { done(); return guide(true); }
  if (!field && e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement?.tagName !== 'BUTTON') focus();
}, true);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault(); const path = e.dataTransfer.getData('application/x-waddle'); if (path) return void addFiles([path]);
  if (!isMac) addImages([...e.dataTransfer.files]); // the Mac app says where they are, see drop below
});
on('preview', (path) => { if (path.endsWith('/')) return; preview(path); tell('panel', 'files'); });
on('panel-again', () => showSide(true)); on('plugins', () => showSide(true));
// The empty top of the window moves it, as in every Mac app.
addEventListener('mousedown', (e) => { if (isMac && e.button === 0 && e.clientY < 52 && !e.target.closest('button,input,a,select,.pane,.page nav,.page main > *,.card')) void native(e.detail === 2 ? 'zoom' : 'drag'); });
// What the Mac window calls: a menu item, or a page change in the browser.
window.waddle = { beside, drop: addFiles, aimed, heard, menu: (what) => ({ new: () => fresh(), settings: () => tell('page', 'general'), side: () => openSide(!S.open), find, guide: () => guide(true), folder: folders }[what]?.()), web: webMoved, draft: setDraft, stays, full: (on) => document.documentElement.classList.toggle('lights', !on) };
document.documentElement.classList.toggle('lights', isMac);

async function start(again) {
  const b = await call('boot');
  Object.assign(S, { machines: b.machines ?? [], loose: b.loose, levels: b.levels ?? S.levels, spec: b.spec, settings: b.settings, level: b.level, seen: b.seen, folders: b.folders, last: S.last ?? b.last, home: b.home, models: b.models, limits: b.limits, tasks: b.tasks, me: b.me ?? S.me, phone: b.phone, plugins: b.plugins, trees: b.trees, update: b.update, projects: b.projects, tones: b.tones ?? {}, inbox: b.inbox ?? S.inbox, sessions: b.sessions, pinned: b.pinned, ...b.layout }); S.mine = S.mine.filter((id) => WIDGETS[id]);
  setWide(); near(); setLeft(); tell('tasks'); tell('me'); tell('inbox'); drawNewer();
  const old = S.rooms; S.rooms = new Map(); for (const r of [...b.rooms, ...b.visits]) { const o = old.get(r.meta?.id ?? r.visit.id); const n = keep(r); if (o) Object.assign(n, { draft: o.draft, pics: o.pics, files: o.files }); }
  tell('settings'); tell('level');
  void againTerms().catch(say); if (!only) void askPulls(S.projects);
  if (again && $('.veil')) return;
  if (again) { if (!S.rooms.has(S.current)) await (S.sessions.some((s) => s.id === S.current && s.host) ? go(S.current) : fresh(S.last ?? undefined)); else show(); return; }
  if (only) { if (onlyPanel) S.panel = onlyPanel; return go(only); }
  sideBtn.classList.add('on');
  const back = JSON.parse(sessionStorage.getItem('back') ?? 'null'); sessionStorage.removeItem('back');
  if (back) { if (S.rooms.has(back.id) || S.sessions.some((s) => s.id === back.id)) await go(back.id); else await fresh(S.last ?? undefined, true); return void tell('page', back.page); }
  if (!S.seen.includes('setup')) { S.last = await setup(); if (S.last && !loose(S.last)) S.projects = await call('project', { cwd: S.last, on: true }).catch(() => S.projects); }
  await fresh(S.last ?? undefined, true);
}
void listen(hear, () => start(true));
start(false).catch((e) => { fill(words, h('p', e.message)); say(e); });
