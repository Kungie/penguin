// The right side: one utility at a time.
import { drawFiles } from './files.js';
import { drawTerminal } from './term.js';
import { drawPhone } from './phone.js';
import { drawPlugins, plugged } from './plug.js';
import { ago, base, bytes, call, cap, clock, count, familyTone, fill, h, isMac, line, money, native, raw, spanOf, sq, until, own, spoken, steady, t } from './kit.js';
import { meta, ofProject, on, room, S, tell } from './state.js';
import { addPic, focus, notice, rewind, say, setDraft } from './composer.js';
import { callFriends } from './friends.js';
import { badge, mine, myBadge, way } from './ranks.js';
import { icon, SPECIES, speciesOf } from './species.js';
import { link } from './text.js';
import { leftOver, marks, review, sendMarks } from './review.js';
import { keepPulls, pullRow } from './pulls.js';

let opening = false;
export const PANELS = { mine: 'Overview', context: 'Context', changes: 'Changes', files: 'Files', terminal: 'Terminal', browser: 'Browser', phone: 'Phone', github: 'GitHub', usage: 'Usage', people: 'People and agents', local: 'This machine', plugins: 'Plugins' };
const tabs = h('div.tabs', { role: 'tablist' }, Object.entries(PANELS).map(([id, name]) => h('button.tool', { role: 'tab', title: name, 'aria-label': name, 'data-panel': id, onclick: () => tell('panel', id) }, line(id))));
/** How full the context may get before older turns become a note. */
const autoRow = () => !room()?.visit && h('div.kv', h('span.dim', 'Compact on its own at'), ownPick(S.spec.find((s) => s.key === 'huddle.auto'), S.settings['huddle.auto'], (value) => { S.settings['huddle.auto'] = value; call('set', { key: 'huddle.auto', value }).catch(say); }));
/** The line between two columns. Drag it, use the arrow keys, or double-click for the usual width. `way` is 1 where dragging right makes the column wider. */
export function divider(name, way, now, set, usual) {
  const done = () => { document.documentElement.classList.remove('drags'); el.classList.remove('held'); void keepLayout(); refresh(); };
  const el = h(`div.edge${way > 0 ? '.near' : ''}`, { title: 'Drag to resize', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': name, tabindex: 0, onpointerdown(e) {
    el.setPointerCapture(e.pointerId); const from = e.clientX, was = now(); document.documentElement.classList.add('drags'); el.classList.add('held');
    el.onpointermove = (x) => { set(was + way * (x.clientX - from)); placeWeb(); };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; done(); };
  }, onkeydown(e) { const to = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (!to) return; e.preventDefault(); e.stopPropagation(); set(now() + way * to); placeWeb(); done(); }, ondblclick() { set(usual); placeWeb(); done(); } });
  return el;
}
export const wide = (to = S.width) => { S.width = Math.round(Math.max(160, Math.min(innerWidth, to))); document.documentElement.style.setProperty('--wide', `${S.width}px`); };
export const keepLayout = () => call('layout', { mine: S.mine, width: S.width, left: S.left, near: S.near, shut: S.shut }).catch(say);
const edge = divider('Right side', -1, () => S.width, wide, 340);
export const side = h('div.right', edge, tabs);
let pane = null, shown = '', turn = 0, poll = 0;

/** Draws the chosen panel. `quiet` keeps it from fading in again. */
export function showSide(quiet) {
  const id = S.panel, key = `${id} ${S.current}`;
  if (quiet && !S.open) return;
  for (const t of tabs.children) { const now = t.dataset.panel === id; if (t.dataset.panel === 'phone') t.hidden = !S.phone && !now; if (t.dataset.panel === 'plugins') t.hidden = !plugged().length && !now; t.classList.toggle('on', now); t.setAttribute('aria-selected', now); }
  clearInterval(poll);
  if (shown !== key || !pane) { pane?.remove(); pane = h('div.pane'); shown = key; side.append(pane); }
  if (id !== 'browser') hideWeb();
  const mine = ++turn, box = pane, live = () => mine === turn && box === pane;
  const put = (...kids) => { if (!live()) return; const top = box.scrollTop; fill(box, ...kids); box.scrollTop = top; steady(box); };
  Promise.resolve(draw[id](put, live)).catch((e) => put(h('h2', PANELS[id]), h('p.dim', e.message)));
}
const refresh = () => { if (S.open) showSide(true); };
const nothing = (name, why) => [h('h2', name), h('p.dim', why)];
const kv = (c, name, detail, value, props) => h('div.kv', props, c && sq(c), h('span.cut', name, detail && h('span.dim', `  ${detail}`)), h('span', value));

const RINGS = [['rules', 'cloud'], ['notes', 'mask'], ['near', 'local'], ['far', 'violet']];
/** The same parts from left to right. */
const share = (rings, size) => RINGS.map(([id, c]) => { const r = rings.find((x) => x.id === id); return r?.tokens > 0 && h('i', { c, title: `${r.name}  ${count(r.tokens)}`, style: `width:${Math.max(1, r.tokens / Math.max(1, size) * 100)}%` }); });
/** Nested arches. The width of each is the root of its share, so the areas compare. */
function arches(rings, size) {
  const W = 299, H = 190, all = Math.max(size, 1), arch = (k) => { const w = Math.max(6, W * k) - 1, hi = Math.max(6, H * k), x = (W - w) / 2, r = Math.min(w / 2, hi); return `M${x} ${H}V${H - hi + r}A${w / 2} ${r} 0 0 1 ${x + w} ${H - hi + r}V${H}Z`; };
  let sum = 0;
  const parts = RINGS.map(([id, c]) => { const r = rings.find((x) => x.id === id); sum += r?.tokens ?? 0; return { c, r, k: Math.min(0.985, Math.sqrt(sum / all)) }; }).filter((p) => p.r?.tokens);
  // The names can come from a friend's Waddle, and here they stand between markup.
  const safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return raw(`<svg class="arches" viewBox="0 0 ${W} ${H + 1}" height="${H}">${parts.reverse().map((p) => `<path d="${arch(p.k)}" fill="var(--${p.c})" stroke="var(--bg)" stroke-width="2"><title>${safe(p.r.name)}  ${safe(count(+p.r.tokens))}</title></path>`).join('')}<path d="${arch(0.998)}" fill="none" stroke="var(--line)" pointer-events="none"/></svg>`);
}

/** The rows of the overview and of other things you put in your own order. Drag them, or use the arrows. */
export function orderList(rows, done) {
  const el = h('div.order'); let held = null;
  const at = (node) => [...el.children].indexOf(node), finish = () => done([...el.children].map((n) => ({ id: n.dataset.id, on: n.querySelector('.switch').getAttribute('aria-checked') === 'true' })));
  const move = (node, by) => { const to = at(node) + by; if (to < 0 || to >= el.children.length) return; by < 0 ? el.children[to].before(node) : el.children[to].after(node); finish(); };
  for (const r of rows) {
    const node = h('div.orow', { draggable: 'true', 'data-id': r.id, ondragstart(e) { held = node; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.name); setTimeout(() => node.classList.add('held')); }, ondragend() { node.classList.remove('held'); if (held) finish(); held = null; }, ondragover(e) { if (!held || held === node) return; e.preventDefault(); const b = node.getBoundingClientRect(); e.clientY < b.y + b.height / 2 ? node.before(held) : node.after(held); } },
      h('span.dim.hold', line('grip')), h('div.grow', h('div.cut', r.name), r.note && h('div.dim.cut', { style: 'font-size:.93em' }, r.note)), r.more,
      h('button.tool.small', { title: 'Up', 'aria-label': `${r.name} up`, onclick: () => move(node, -1) }, line('rise')), h('button.tool.small', { title: 'Down', 'aria-label': `${r.name} down`, onclick: () => move(node, 1) }, line('fall')), toggle(r.on, finish, r.name));
    el.append(node);
  }
  return el;
}
export const toggle = (value, done, label) => { const b = h('button.switch', { role: 'switch', 'aria-checked': !!value, 'aria-label': label, onclick() { const now = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', now); done(now, b); } }, h('i')); return b; };

/** How much of each account is used. `all` shows the ones that say nothing too. */
export function limitsView(all) {
  const list = S.limits.filter((l) => l.ready && l.id !== 'local');
  if (!list.length) return h('p.dim', 'Sign in to an account to see its limits');
  const bar = (name, used, reset, tone) => { const p = Math.round(used * 100); return h('div.limit', h('div.kv', h('span.dim.cut', name), h('span', `${p}%`, reset > Date.now() && h('span.dim', `   again in ${until(reset)}`))), h('div.meter', { role: 'img', 'aria-label': `${name}, ${p} percent used` }, h('i', { c: used >= 0.8 ? 'rose' : tone, style: `width:${Math.min(100, p)}%` }))); };
  const out = list.map((l) => {
    const tone = familyTone(l.family), some = l.windows.length || l.budget;
    if (!some && !all) return null;
    return h('div.account', h('div.kv', sq(tone), h('span.cut', own(l.name)), h('span.dim', l.rest ? `rests for ${until(l.rest)}` : '')), l.windows.map((w) => bar(w.name, w.used, w.reset, tone)), l.budget && bar(`Your own limit, ${count(l.budget.limit)}`, l.budget.used, 0, tone), !some && h('p.dim', { style: 'font-size:.93em' }, l.family === 'gemini' ? 'Does not say how much is used. Set a limit of your own' : 'Known after the first answer'));
  }).filter(Boolean);
  return out.length ? h('div', out) : h('p.dim', 'Known after the first answer');
}

// The overview: small versions of the other panels, chosen and ordered by you.
let editing = false;
const held = new Map();
/** What a widget has asked the server, for ten seconds or until something happened. */
const ask = async (name, args = {}) => { const key = `${name} ${JSON.stringify(args)}`, old = held.get(key); if (old && Date.now() - old.at < 10e3) return old.data; const data = await call(name, args); held.set(key, { at: Date.now(), data }); return data; };
const hosted = () => !meta() || !!room().visit;
export const WIDGETS = {
  steps: ['Steps', 'context', () => { const s = meta()?.steps ?? []; return s.length ? [h('div.kv', { style: 'padding-top:0' }, h('span.dim', `${s.filter((x) => x.state === 'done').length} of ${s.length}`)), h('div.track.full', s.map((x) => h(`i${x.state === 'todo' ? '' : `.${x.state}`}`))), stepsOf(s)] : h('p.dim', 'None yet'); }],
  context: ['Context', 'context', () => { const c = meta()?.context; if (!c) return h('p.dim', 'No session'); const used = Math.max(c.used, c.rings.reduce((n, r) => n + r.tokens, 0)); return [h('div.meter', share(c.rings, c.size)), h('div.kv', h('span.dim', `${count(used)} of ${count(c.size)}`), h('span', `${c.percent}%`)), autoRow()]; }],
  limits: ['Limits', 'usage', () => limitsView()],
  usage: ['Usage', 'usage', async () => { const u = await ask('usage', { days: 7 }), tokens = S.settings['usage.unit'] === 'tokens', v = (k) => (tokens ? count(u.tokens[k]) : money(u[k])); return [h('div.kv', h('span.dim', 'Today'), h('span', v('today'))), h('div.kv', h('span.dim', '7 days'), h('span', v('week')))]; }],
  changes: ['Changes', 'changes', async () => { const c = hosted() ? null : await ask('changes', { room: S.current }); return !c ? h('p.dim', 'No git repository') : !c.files.length ? h('p.dim', 'Nothing changed') : [c.files.slice(0, 5).map((f) => h('div.file', { title: f.file }, h('span.cut.grow', h('bdi', base(f.file))), h('small', f.state === 'changed' ? `+${f.plus} −${f.minus}` : f.state))), c.files.length > 5 && h('p.dim', `${c.files.length - 5} more`)]; }],
  // Nothing to say about a folder without GitHub, so the part is left out there.
  pulls: ['Pull requests', 'github', () => { const list = !hosted() && S.pulls.get(ofProject(meta().cwd))?.list; return list?.length ? list.slice(0, 5).map((p) => pullRow(p)) : null; }],
  agents: ['Agents', 'people', () => { const on = meta()?.agents?.filter((a) => a.state === 'works') ?? []; return on.length ? on.map((a) => worker(a)) : h('div.flock', Object.entries(SPECIES).map(([id, s]) => h('button', { title: `${s.name}  ${s.does}`, disabled: hosted() || !S.settings[`agent.${id}`], onclick: () => setDraft(`${s.name}: `) }, hosted() ? raw(icon(id, 26)) : myBadge(id, 26), !hosted() && mine(id) > 0 && way(id), h('span', s.name)))); }],
  people: ['People', 'people', () => { const all = room()?.visit?.people ?? meta()?.people ?? []; return all.length ? all.map((p) => h('div.kv', raw(icon(p.bird, 20, p.tone ?? 'ink')), h('span.cut', p.name ? own(p.name) : 'Invited'), h('span.dim', p.typing ? 'typing' : p.here ? cap(p.role) : 'not here'))) : h('p.dim', 'Only you'); }],
  schedule: ['Scheduled', null, () => { const l = S.tasks.filter((t) => t.on && t.next).sort((a, b) => a.next - b.next); return l.length ? l.slice(0, 4).map((t) => h('div.kv', h('span.cut', own(t.name)), h('span.dim', `in ${until(t.next)}`))) : h('p.dim', 'Nothing planned'); }],
  local: ['This machine', 'local', async () => { const { machine: x } = await ask('watch'), used = x.free === null ? null : x.total - x.free; return [used !== null && [h('div.meter', h('i', { c: used / x.total > 0.9 ? 'rose' : 'dim', style: `width:${used / x.total * 100}%` })), h('div.kv', h('span.dim', 'Memory'), h('span', `${bytes(used)} of ${bytes(x.total)}`))], h('div.kv', h('span.dim', 'Processor'), h('span', `${Math.round(x.load * 100)}%`))]; }],
};
const stepsOf = (s) => s.map((x) => h('div.step', sq(x.state === 'todo' ? 'line' : x.state === 'now' ? 'mask' : 'ink'), h(`span${x.state === 'now' ? '' : '.dim'}`, own(x.text))));
const worker = (a) => h('div.agent.run', { style: `--c:var(--${speciesOf(a.bird).tone})` }, badge(a.bird, 26, { level: a.level }), h('div.grow', h('div.cut', speciesOf(a.bird).name, h('span.dim', `  ${clock(Date.now() - a.at)}`)), h('div.now.cut', own(a.now))));

const draw = {
  async mine(put, live) {
    const head = h('h2.split', 'Overview', h('button.link', { onclick() { editing = !editing; showSide(true); } }, editing ? 'Done' : 'Edit'));
    if (editing) return put(head, h('p.dim', 'Drag to change the order'), orderList([...S.mine, ...Object.keys(WIDGETS).filter((w) => !S.mine.includes(w))].map((id) => ({ id, name: WIDGETS[id][0], on: S.mine.includes(id) })), (rows) => { S.mine = rows.filter((x) => x.on).map((x) => x.id); void keepLayout(); }));
    const parts = await Promise.all(S.mine.map(async (id) => { const [name, panel, body] = WIDGETS[id], what = await Promise.resolve().then(body).catch((e) => h('p.dim', e.message)); return what !== null && h('section.widget', h('button.wname', { onclick: () => (panel ? tell('panel', panel) : tell('page', 'schedule')) }, name, line('next', 12)), what); }));
    if (live()) put(head, parts.length ? parts : h('p.dim', 'Nothing chosen. Edit adds something'));
  },

  context(put) {
    const m = meta(); if (!m) return put(nothing('Context', 'No session'));
    const c = m.context, used = Math.max(c.used, c.rings.reduce((n, r) => n + r.tokens, 0)), view = S.settings['huddle.view'] ?? 'arches', draw = (v) => { S.settings['huddle.view'] = v; void showSide(true); call('set', { key: 'huddle.view', value: v }).catch(say); };
    put(
      m.steps.length > 0 && [h('h2', 'Steps'), stepsOf(m.steps), h('div.gap')],
      h('h2.split', 'Context', h('span.ways', [['arches', 'Arches'], ['bar', 'Bar']].map(([v, name]) => h(`button.link${view === v ? '.on' : ''}`, { 'aria-pressed': view === v, onclick: () => draw(v) }, name)))),
      view === 'bar' ? h('div.meter.big', share(c.rings, c.size)) : arches(c.rings, c.size),
      c.rings.filter((r) => r.tokens || r.id !== 'far').map((r) => kv(RINGS.find(([id]) => id === r.id)[1], r.name, r.detail, count(r.tokens))),
      kv('line', 'Free', '', c.size ? count(Math.max(0, c.size - used)) : ''),
      h('div.thin'), h('div.kv.dim', h('span', 'In use'), h('span', `${count(used)} of ${count(c.size)}`)), autoRow(),
      !room().visit && h('div.btns', h('button.btn', { disabled: m.busy, onclick: () => call('compact', { room: m.id }).catch(say) }, 'Compact'), h('button.btn', { disabled: m.busy, onclick: rewind }, 'Go back')),
    );
  },

  async changes(put, live) {
    const m = meta(), r = room(); if (!m || r.visit) return put(nothing('Changes', 'The files are on the host\'s machine'));
    late = false;
    const c = await call('changes', { room: m.id }); if (!live()) return;
    if (!c) return put(nothing('Changes', 'This folder is not a git repository'));
    const plus = c.files.reduce((n, f) => n + f.plus, 0), minus = c.files.reduce((n, f) => n + f.minus, 0), touched = new Map(m.touches.map((t) => [t.file, t.who]));
    const go = h('button.btn.go', { onclick: () => sendMarks(r, told) }), rest = c.files.length > 0 ? [h('button.btn', { onclick: () => save(false) }, 'Commit'), h('button.btn', { onclick: () => save(true) }, 'Commit and push'), h('button.btn', { onclick: () => setDraft('Let Emperor review the changes in this folder.') }, 'Review')] : S.trees[m.cwd] ? [h('button.btn', { async onclick() { try { notice(`In ${await call('bring', { room: m.id })} now`, 'local'); } catch (e) { say(e); } } }, `Bring into ${base(ofProject(m.cwd))}`)] : [], bar = h('div.btns', go, rest);
    const message = h('input.field', { placeholder: 'Message, optional', title: 'Left empty, the agent writes it', 'aria-label': 'Commit message', value: r.message ?? '', oninput() { r.message = message.value; sure = false; }, onkeydown(e) { if (e.key === 'Enter') void save(false); } }); let sure = false;
    const save = async (push) => {
      if (!message.value.trim()) return setDraft(t(`Commit these changes with a clear message${push ? ' and push' : ''}.`));
      for (const b of rest) b.disabled = true;
      try { const a = await call('commit', { room: m.id, message: message.value, push, sure }); if (a.keys) { sure = true; notice(`${a.keys === 1 ? 'A key is' : `${a.keys} keys are`} in these changes. Press again to commit anyway`, 'cloud'); } else { r.message = ''; notice(push ? `${a.done} committed and pushed` : `${a.done} committed`, 'local'); tell('look'); return refresh(); } } catch (e) { say(e); if (/^Committed/.test(e.message)) { r.message = ''; return refresh(); } }
      for (const b of rest) b.disabled = false;
    };
    // With comments waiting, sending them is the one thing to do here.
    const tally = () => { const n = marks(r).length; go.hidden = !n; for (const b of rest) b.hidden = n > 0; message.hidden = n > 0 || !c.files.length; go.textContent = t(n === 1 ? 'Send 1 comment' : `Send ${n} comments`); bar.classList.toggle('stuck', n > 0); };
    // Files that changed while a comment was open are read again once it closes.
    const told = (why) => { tally(); if (S.panel === 'changes' && (why === 'sent' || (why && late && !side.querySelector('textarea')))) refresh(); };
    const lines = async (f) => review(await call('diff', { room: m.id, file: f.file }).catch((e) => e.message), f.file, r, told);
    // The open ones come first, so the panel does not jump.
    const ready = new Map(await Promise.all(c.files.filter((f) => opened.has(f.file)).map(async (f) => [f.file, await lines(f)]))); if (!live()) return;
    tally();
    put(h('h2', 'Changes'), h('p.dim', c.files.length ? `${c.branch}   +${plus} −${minus}` : `${c.branch}   nothing changed`),
      c.files.map((f) => {
        const row = h('button.file', { title: f.file, 'aria-expanded': opened.has(f.file), async onclick() {
          if (opened.has(f.file)) { opened.delete(f.file); row.setAttribute('aria-expanded', false); return row.nextElementSibling?.classList.contains('diff') && row.nextElementSibling.remove(); }
          opened.add(f.file); row.setAttribute('aria-expanded', true); const d = await lines(f); if (opened.has(f.file) && !row.nextElementSibling?.classList.contains('diff')) row.after(d);
        } }, h('span.cut.grow', h('bdi', base(f.file)), touched.has(f.file) && h('span.dim', `  ${touched.get(f.file)}`)), h('small', f.state === 'changed' ? `+${f.plus} −${f.minus}` : f.state));
        return [row, ready.get(f.file)];
      }),
      leftOver(r, c.files.map((f) => f.file), told), h('div.commit', message), bar);
  },

  files: drawFiles,
  terminal: (put, live) => drawTerminal(put, live, pane, (to) => { tell('panel', 'browser'); go(to); }),

  phone: drawPhone, plugins: (put, live) => drawPlugins(put, live, pane),

  browser(put) {
    if (web.parentNode !== pane) { put(); pane.style.cssText = 'padding:0;display:flex;flex-direction:column;overflow:hidden'; pane.append(addressBar, web); }
    placeWeb();
  },

  async github(put, live) {
    if (!meta() || room().visit) return put(nothing('GitHub', 'The files are on the host\'s machine'));
    put(h('h2', 'GitHub'), h('p.dim', 'Loading'));
    const at = ofProject(meta().cwd); let g; try { g = await call('pulls', { room: S.current }); } catch (e) { return put(nothing('GitHub', /not installed/.test(e.message) ? 'The gh command is not installed' : /auth|log ?in/i.test(e.message) ? 'Sign in with gh auth login in a terminal' : 'This folder has no GitHub repository')); }
    keepPulls(at, { ...S.pulls.get(at), list: g.pulls });
    if (!live()) return;
    const row = (p, state, tone, next) => h('div', { style: 'padding:7px 0' }, h('div.cut', link(p.url, own(p.title))), h('div.dim', { style: 'display:flex;gap:8px;align-items:center;font-size:.93em' }, tone && sq(tone), h('span.cut.grow', state), next));
    const act = (words, text) => h('button.link', { onclick: () => setDraft(text) }, words);
    if (opening) {
      const title = h('input.field', { value: await call('subject', { room: S.current }), placeholder: 'Title', 'aria-label': 'Title' }), body = h('textarea.note.short', { placeholder: 'What it does', 'aria-label': 'What it does', style: 'margin-top:8px' }), back = () => { opening = false; refresh(); };
      const send = h('button.btn.go', { async onclick() { send.disabled = true; try { const url = await call('pull', { room: S.current, title: title.value, body: body.value }); notice(`Opened ${url.split('/').slice(-1)[0] ? `#${url.split('/').at(-1)}` : ''}`, 'local'); back(); } catch (e) { say(e); send.disabled = false; } } }, 'Push and open');
      if (!live()) return; return put(h('h2.crumb', h('button.link', { onclick: back }, 'GitHub'), h('span', 'New pull request')), title, body, h('div.btns', send, h('button.btn', { onclick() { opening = false; setDraft('Open a pull request for this branch.'); refresh(); } }, 'Let the agent')));
    }
    put(h('h2', 'GitHub'), h('p', link(g.repo.url, own(g.repo.nameWithOwner))),
      h('p.dim', 'Pull requests'), g.pulls.length ? g.pulls.map((p) => pullRow(p, [p.review && h('span', p.review, '  '), own(p.branch)], p.checks === 'failed' && act('Fix', `The checks of pull request #${p.number} failed. Read them with gh pr checks ${p.number} and gh run view --log-failed, then fix the cause.`))) : h('p', 'None yet'),
      h('div.gap'), h('p.dim', 'Issues'), g.issues.length ? g.issues.map((p) => row(p, `#${p.number}  ${ago(p.updatedAt ? +new Date(p.updatedAt) : Date.now())}`, null, act('Start', `Work on issue #${p.number}. Read it with gh issue view ${p.number} --comments first.`))) : h('p', 'None open'),
      h('div.btns', h('button.btn', { onclick() { opening = true; refresh(); } }, 'New pull request')));
  },

  async usage(put, live) { const el = await usageView(); if (live()) put(h('h2', 'Limits'), limitsView(true), h('div.btns', h('button.btn', { onclick: () => tell('page', 'accounts') }, 'Order and own limits')), h('div.gap'), h('h2', 'Usage'), el); },

  people(put) {
    const m = meta(), r = room(); if (!m) return put(nothing('People and agents', 'No session'));
    if (m.host) return put(h('h2', 'People'), h('p.dim', 'Only a session on this Mac can be shared'), h('div.gap'), h('h2', 'Agents'), m.agents.filter((a) => a.state === 'works').map(worker));
    const v = r.visit, all = v ? v.people : m.people ?? [], bird = (p) => { const b = badge(p.bird, 26, { level: p.level, tone: p.tone ?? 'ink' }); if (!p.here) b.classList.add('away'); return b; };
    const role = (p) => (v || p.role === 'host' ? h('span.dim', { style: 'margin-left:auto' }, p.role === 'host' ? 'Host' : cap(p.role)) : select([['viewer', 'Viewer'], ['editor', 'Editor']], p.role, (x) => call('role', { id: p.id, role: x }).catch(say)));
    const invite = async () => { try { const code = await call('invite', { room: m.id, role: S.settings['share.role'] }); await copy(code); notice('The invite is copied. It is for one person', 'local'); } catch (e) { say(e); } };
    put(h('h2', 'People'),
      all.map((p) => [h('div.person', bird(p), h('div.grow', h('div.cut', p.name ? own(p.name) : 'Invited'), h('div.dim.cut', { style: 'font-size:.93em' }, p.typing ? 'typing' : !p.here ? 'not here' : p.doing ? p.doing : p.role === 'host' ? '' : p.pays ? `pays with ${p.pays}` : p.role === 'editor' ? 'you pay' : 'reads along')), role(p)),
        p.code && h('div', { style: 'display:flex;gap:18px;padding:0 0 10px 38px;font-size:.93em' }, !p.here && h('button.link', { onclick: () => copy(p.code).then(() => notice('Copied')) }, 'Copy invite'), h('button.link', { onclick: () => call('revoke', { id: p.id }).catch(say) }, p.here ? 'Remove' : 'Take back'), p.lane && h('button.link', { onclick: () => tell('go', p.lane) }, 'Their session'))]),
      !all.length && h('p.dim', 'Only you'),
      v ? h('div.btns', h('button.btn', { onclick: () => call('leave', { room: r.id }).catch(say) }, 'Leave')) : h('div.btns', h('button.btn', { onclick: invite }, 'Invite'), h('button.btn', { onclick: () => tell('join') }, 'Join a friend')),
      !v && callFriends(m.id, all.filter((p) => p.here).map((p) => p.name)),
      h('div.gap'), h('p.dim', v ? 'You see stand-ins in place of personal data. Your messages run on your own model.' : S.settings['share.pays'] === 'sender' ? 'Each person pays for their own messages. The link is encrypted and goes straight from Mac to Mac.' : 'All messages run on your account. The link is encrypted and goes straight from Mac to Mac.'),
      m.touches?.some((t) => t.over) && [h('div.gap'), h('h2', 'Changed by both'), m.touches.filter((t) => t.over).map((t) => kv('rose', base(t.file), '', `${t.who} after ${t.over}`))],
      h('div.gap'), h('h2', 'Agents'),
      m.agents.filter((a) => a.state === 'works').map(worker),
      Object.entries(SPECIES).map(([id, s]) => { const on = S.settings[`agent.${id}`]; return h('button.person', { style: `width:100%;${!on ? 'opacity:.45' : ''}`, title: `Ask ${s.name}`, disabled: !on || !!v, onclick: () => setDraft(`${s.name}: `) }, v ? badge(id, 26) : myBadge(id, 26), h('div.grow', h('div', s.name), h('div.dim.cut', { style: 'font-size:.93em' }, s.does), !v && mine(id) > 0 && way(id, true)), !on && h('span.dim', 'Off')); }));
  },

  async local(put, live) {
    const show = async (first) => {
      const { servers, machine: x } = await call(first ? 'local' : 'watch'); if (!live()) return;
      const used = x.free === null ? null : x.total - x.free, held = servers.filter((s) => !s.at).flatMap((s) => s.models).reduce((n, m) => n + (m.memory ?? 0), 0);
      put(h('h2', 'This machine'), h('p.dim', x.chip),
        used !== null && [h('div.kv', h('span', 'Memory'), h('span', `${bytes(used)} of ${bytes(x.total)}`)), h('div.meter', { role: 'img', 'aria-label': `${Math.round(used / x.total * 100)} percent of memory in use` }, h('i', { c: 'local', style: `width:${held / x.total * 100}%` }), h('i', { c: used / x.total > 0.9 ? 'rose' : 'dim', style: `width:${(used - held) / x.total * 100}%` })), held > 0 && h('div.keys', h('span', sq('local'), 'Models'), h('span', sq('dim'), 'Everything else'))],
        h('div.gap'), h('div.kv', h('span', 'Processor'), h('span', `${Math.round(x.load * 100)}%`)), h('div.meter', h('i', { c: x.load > 0.9 ? 'rose' : 'dim', style: `width:${x.load * 100}%` })),
        h('div.gap'), h('div.kv', h('span', 'Waddle itself'), h('span', bytes(x.own))), h('div.thin'), h('h2', 'Models'),
        servers.length ? servers.map((s) => [h('p.dim', own(`${s.at ? `${s.at}  ` : ''}${s.name}  :${s.port}`)), s.models.map((m) => h('button.kv.click', { style: 'width:100%', onclick: () => call('model', { room: S.current, provider: m.provider, id: m.id }).then(() => notice(`${m.id} answers now`, 'local'), say) }, sq(m.loaded ? 'local' : 'line'), h('span.cut', own(m.id)), h('span.dim', own([spanOf(m.window), m.memory ? bytes(m.memory) : m.size ? bytes(m.size) : ''].filter(Boolean).join('   '))))), h('div.gap')]) : h('p.dim', 'None. Waddle finds Ollama, LM Studio, llama.cpp and vLLM as soon as they run.'), h('button.link', { onclick: () => tell('page', 'models') }, 'Servers elsewhere'));
    };
    await show(true); clearInterval(poll);
    if (live()) poll = setInterval(() => { if (!live()) clearInterval(poll); else if (!document.hidden && S.open) void show().catch(() => {}); }, 3000);
  },
};
const opened = new Set();
let late = false;
export const copy = (words) => (isMac ? native('copy', { text: words }) : navigator.clipboard.writeText(words));
export const select = (options, value, done, more) => { const el = h('select', { ...more, onchange: () => done(el.value) }, options.map(([v, l]) => h('option', { value: v }, l))); el.value = value; return h('span.pick', { style: 'margin-left:auto' }, el); };

/** A choice that also takes a number of your own. Your own opens a small field in its place: Enter keeps it, Escape does not. */
export function ownPick(s, value, done) {
  const box = h('span', { style: 'margin-left:auto' }), list = s.options.map((o) => [o.value, o.label]);
  const draw = () => { const mine = !list.some(([v]) => v === value); fill(box, select([...list, ...(mine ? [[value, `${value}${s.own}`]] : []), ['own', 'Your own']], value, (v) => { if (v === 'own') return type(); value = v; done(v); }, { 'aria-label': s.label })); };
  const type = () => {
    let over = false; const end = (keep) => { if (over) return; over = true; const n = Math.round(+field.value); if (keep && field.value.trim() && Number.isFinite(n)) { value = String(Math.max(s.min, Math.min(s.max, n))); done(value); } draw(); };
    const field = h('input.field', { type: 'number', min: s.min, max: s.max, value: /^\d+$/.test(value) ? value : '', 'aria-label': s.label, onblur: () => end(true), onkeydown(e) { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); } });
    fill(box, h('span.ownfield', field, h('span.dim', s.own))); field.focus(); field.select();
  };
  draw(); return box;
}

// Usage: price by day, stacked by provider. Shown at the side and in settings.
const ORDER = ['claude', 'gemini', 'chatgpt', 'other'], NAMES = { claude: 'Claude', gemini: 'Gemini', chatgpt: 'ChatGPT', other: 'Other' };
let scope = 'all', unit = 'tokens', days = 30;
export async function usageView(big = false) {
  const box = h('div');
  const draw = async () => {
    unit = S.settings['usage.unit'] ?? 'tokens'; const tokens = unit === 'tokens', say2 = (n, price) => (tokens ? count(n) : money(price)), show = (v) => { S.settings['usage.unit'] = v; void call('set', { key: 'usage.unit', value: v }).catch(say); };
    const u = await call('usage', { days, room: scope === 'session' ? S.current : undefined }), pick = (l, now, v, set) => h(`button.link`, { style: now === v ? 'color:var(--ink)' : '', 'aria-pressed': now === v, onclick() { set(v); void draw(); } }, l);
    const stat = (name, value) => h('div', h('div.dim', name), h('div.big', { style: 'font-size:1.5em' }, value)), plan = u.models.some((m) => m.plan);
    fill(box,
      h('div', { style: 'display:flex;gap:16px;margin-bottom:16px;font-size:.93em' }, pick('All', scope, 'all', (v) => { scope = v; }), pick('This session', scope, 'session', (v) => { scope = v; }), h('span', { style: 'margin-left:auto' }), pick('Tokens', unit, 'tokens', show), pick('Price', unit, 'price', show)),
      h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:18px' }, stat('Today', say2(u.tokens.today, u.today)), stat('7 days', say2(u.tokens.week, u.week)), stat(`${days} days`, say2(u.tokens.month, u.month))),
      u.models.length ? [chart(u.days, big ? 700 : 299, big ? 180 : 120), h('div.gap')] : h('p.dim', 'No answers yet'),
      u.models.map((m) => h('div', { style: 'padding:6px 0' }, h('div.kv', { style: 'padding:0' }, m.family === 'local' ? sq('dim') : sq(familyTone(m.family)), h('span.cut', m.model), h('span', tokens ? count(m.in + m.out + m.cached) : m.family === 'local' ? 'free' : money(m.cost))), h('div.dim.cut', { style: 'padding-left:16px;font-size:.93em' }, [`${count(m.in + m.cached)} in`, `${count(m.out)} out`, m.speed && `${m.speed} a second`, `${m.answers} ${m.answers === 1 ? 'answer' : 'answers'}`].filter(Boolean).join('   ')))),
      u.models.length > 0 && [h('div.thin'), h('div.kv', h('span.dim', 'An answer, on average'), h('span', say2(u.perAnswerTokens, u.perAnswer))), u.forecast !== null && h('div.kv', h('span.dim', 'A month at this pace'), h('span', `about ${say2(u.forecastTokens, u.forecast)}`)), u.paidByOthers > 0 && h('div.kv', h('span.dim', 'Answers friends paid for'), h('span', u.paidByOthers))],
      plan && !tokens && h('p.dim', { style: 'margin-top:12px' }, 'With a subscription this is what the same work costs by the token, not what you are charged.'));
  };
  await draw(); return box;
}
function chart(list, W, H) {
  const n = list.length, slot = W / n, wide = Math.min(24, slot - 2), of = (d) => { const src = unit === 'price' ? d.by : d.tokens, out = { other: 0 }; for (const [f, v] of Object.entries(src)) if (f !== 'local') { if (NAMES[f]) out[f] = (out[f] ?? 0) + v; else out.other += v; } return out; };
  const rows = list.map((d) => ({ day: d.day, of: of(d) })), top = Math.max(...rows.map((r) => ORDER.reduce((s, f) => s + (r.of[f] ?? 0), 0)), 1e-9), word = unit === 'price' ? money : count, used = ORDER.filter((f) => rows.some((r) => r.of[f] > 0));
  const day = (d) => new Date(`${d}T12:00`).toLocaleDateString(spoken, { day: 'numeric', month: 'short' });
  let svg = `<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="var(--line)"/><line x1="0" x2="${W}" y1=".5" y2=".5" stroke="var(--line)" stroke-dasharray="1 4"/>`;
  rows.forEach((r, i) => { let y = H; const x = i * slot + (slot - wide) / 2; svg += `<g data-i="${i}">`; for (const f of ORDER) { const v = r.of[f] ?? 0; if (!v) continue; const high = Math.max(1.5, v / top * (H - 4)); y -= high; svg += `<rect class="seg2" x="${x}" y="${y}" width="${wide}" height="${Math.max(1, high - (y + high < H ? 2 : 0))}" fill="var(--${familyTone(f === 'other' ? '' : f)})"/>`; } svg += `<rect class="hit" x="${i * slot}" y="0" width="${slot}" height="${H}"/></g>`; });
  svg += `<text x="0" y="${H + 16}">${day(rows[0].day)}</text><text x="${W}" y="${H + 16}" text-anchor="end">Today</text>`;
  const el = raw(`<svg viewBox="0 0 ${W} ${H + 20}" role="img">${svg}</svg>`), tip = h('div.tip', { hidden: true }), box = h('div.chart', h('div.dim', { style: 'font-size:.86em;margin-bottom:4px' }, word(top)), el, tip);
  el.setAttribute('aria-label', t(`${unit === 'price' ? 'Price' : 'Tokens'} by day, at most ${word(top)}`));
  el.onmousemove = (e) => { const g = e.target.closest('g'); tip.hidden = !g; if (!g) return; const r = rows[g.dataset.i], sum = ORDER.reduce((s, f) => s + (r.of[f] ?? 0), 0); fill(tip, h('div.kv', h('span', day(r.day)), h('span', word(sum))), used.filter((f) => r.of[f]).map((f) => h('div.kv', sq(familyTone(f === 'other' ? '' : f)), h('span.dim', NAMES[f]), h('span', word(r.of[f]))))); const b = box.getBoundingClientRect(), x = e.clientX - b.left; tip.style.left = `${Math.max(0, Math.min(b.width - tip.offsetWidth, x - tip.offsetWidth / 2))}px`; tip.style.bottom = '100%'; tip.style.marginBottom = '-14px'; };
  el.onmouseleave = () => { tip.hidden = true; };
  if (used.length > 1) box.append(h('div.keys', used.map((f) => h('span', sq(familyTone(f === 'other' ? '' : f)), NAMES[f]))));
  return box;
}


// The browser. In the Mac app it is a real web view laid over this place; elsewhere it is a frame.
const address = h('input', { placeholder: 'localhost:3000', spellcheck: 'false', 'aria-label': 'Address', onkeydown(e) { if (e.key === 'Enter') { address.blur(); go(address.value); } } });
const tool = (name, label, f) => h('button.tool', { title: label, 'aria-label': label, onclick: f }, line(name));
const addressBar = h('div.addr', { style: 'padding-top:4px' }, isMac && tool('back', 'Back', () => native('web', { do: 'back' })), isMac && tool('next', 'Forward', () => native('web', { do: 'forward' })), tool('again', 'Reload', () => (isMac ? native('web', { do: 'reload' }) : go(address.value))), address, isMac && tool('aim', 'Point at an element', aim), tool('out', 'Open in your browser', () => at && call('outside', { url: at }).catch(say)));
const web = h('div.web'); let at = '', visible = false;
export function go(to) {
  to = to.trim(); if (!to) return;
  if (!/^https?:\/\//i.test(to)) to = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|[\w.-]+\.local)(:|\/|$)/i.test(to) || /^:\d+/.test(to) ? `http://${to.startsWith(':') ? `localhost${to}` : to}` : `https://${to}`;
  try { to = new URL(to).href; } catch { return notice('That is not an address', 'rose'); }
  at = address.value = to;
  if (S.level === 'Local' && !/^http:\/\/(localhost|127\.|\[::1\])/.test(to)) notice('This page is outside. Only models and tools are held back by Local', 'local');
  if (isMac) { void native('web', { do: 'go', url: to }); placeWeb(); } else fill(web, h('iframe', { src: to, sandbox: 'allow-scripts allow-forms allow-same-origin allow-popups', referrerpolicy: 'no-referrer' }));
}
/** Point at something on the page. What it is goes to the composer, with a picture where pictures may be sent. */
let aiming = false;
async function aim() {
  if (!at) return notice('Open a page first', 'dim');
  aiming = !aiming; void native('web', { do: aiming ? 'aim' : 'rest', script: await (await fetch('aim.js')).text() });
  notice(aiming ? 'Click an element. Escape stops' : '', 'dim');
}
export function aimed(f) {
  aiming = false; notice(''); if (f.off || !room()) return;
  const old = room().draft.trim();
  setDraft(`${old ? `${old}\n\n` : ''}\n\nElement on ${f.url}\n${f.selector}\n${f.styles}\n\`\`\`html\n${f.html}\n\`\`\``.replace(/^\n+/, old ? '$&' : '\n\n'), old ? undefined : 0);
  if (f.picture && S.level !== 'Mask') addPic('image/png', f.picture); focus();
}
export function placeWeb() {
  if (!isMac) return;
  const on = S.open && S.panel === 'browser' && !document.documentElement.classList.contains('drags') && !S.page && !!at && web.isConnected && !document.querySelector('.veil,.spot');
  if (!on) return hideWeb();
  const r = web.getBoundingClientRect(); visible = true; void native('web', { do: 'show', x: r.x, y: r.y + 1, w: r.width, h: r.height - 1 });
}
export function hideWeb() { if (isMac && visible) { visible = false; void native('web', { do: 'hide' }); } }
/** What the agent does in the browser. It answers with the page as it then is. */
let source = '';
export async function work(e) {
  if (!isMac) return;
  const w = e.what, run = async (what) => JSON.parse(await native('web', { do: 'run', script: `return JSON.stringify((${source ||= (await (await fetch('hand.js')).text()).replace(/;\s*$/, '')})(what) ?? {})`, ask: what })) ?? {};
  const page = async () => { await native('web', { do: 'settle' }); return run({ do: 'read' }); };
  let result;
  try {
    if (e.room === S.current && w.do !== 'where' && (S.panel !== 'browser' || !S.open)) tell('panel', 'browser');
    if (w.do === 'open') { go(w.url); if (e.room !== S.current) hideWeb(); result = await page(); }
    else if (!at) result = { error: 'No page is open. Use open first' };
    else if (w.do === 'where') result = await run(w);
    else if (w.do === 'look') { await native('web', { do: 'settle' }); const picture = await native('web', { do: 'picture' }); result = picture ? { picture, url: at } : { error: 'No picture could be taken. The browser panel must be open' }; }
    else if (w.do === 'back') { await native('web', { do: 'back' }); result = await page(); }
    else if (w.do === 'read') result = await page();
    else { result = await run(w); if (!result.error) result = await page(); }
  } catch (x) { result = { error: x.message ?? String(x) }; }
  void call('webDone', { ask: e.ask, result }).catch(() => {});
}
export const webMoved = (url) => { if (url && document.activeElement !== address) at = address.value = url; };
new ResizeObserver(() => { if (S.panel === 'browser') placeWeb(); }).observe(web);

const soon = { mine: 1, context: 1, people: 1 };
let last = 0, wait = 0;
on('meta', () => { if (!soon[S.panel] || (editing && S.panel === 'mine') || /^(SELECT|INPUT)$/.test(document.activeElement?.tagName) && side.contains(document.activeElement)) return; clearTimeout(wait); const due = Math.max(0, 400 - (Date.now() - last)); wait = setTimeout(() => { last = Date.now(); if (soon[S.panel]) refresh(); }, due); });
/** A tool may have changed files, so what the overview knows is old. */
on('worked', () => { held.clear(); if (S.panel === 'mine' && !editing) { clearTimeout(wait); wait = setTimeout(refresh, 400); } });
on('settled', () => { held.clear(); if (!/^(mine|changes|usage)$/.test(S.panel)) return; if (side.querySelector('textarea')) late = true; else refresh(); });
for (const e of ['panel', 'go', 'new']) on(e, (id) => { if (id !== 'mine') editing = false; });
on('settings', () => { if (S.panel === 'people' || (S.panel === 'mine' && !editing)) refresh(); });
on('pulls', () => { if (S.panel === 'mine' && !editing && S.mine.includes('pulls')) refresh(); });
on('limits', () => { if (S.panel === 'usage' || (S.panel === 'mine' && !editing && S.mine.includes('limits'))) refresh(); });
on('tasks', () => { if (S.panel === 'mine' && !editing && S.mine.includes('schedule')) refresh(); });
