// The right side: one utility at a time.
import { ago, base, bytes, call, cap, clock, count, familyTone, fill, h, isMac, line, money, native, raw, SIGNAL, sq } from './kit.js';
import { meta, on, room, S, tell } from './state.js';
import { notice, rewind, say, setDraft } from './composer.js';
import { icon, SPECIES } from './species.js';
import { diff, link } from './text.js';

export const PANELS = { context: 'Context', changes: 'Changes', browser: 'Browser', github: 'GitHub', notes: 'Notes', usage: 'Usage', people: 'People and agents', local: 'This machine', ledger: 'Ledger' };
const tabs = h('div.tabs', { role: 'tablist' }, Object.entries(PANELS).map(([id, name]) => h('button.tool', { role: 'tab', title: name, 'aria-label': name, 'data-panel': id, onclick: () => tell('panel', id) }, line(id))));
export const side = h('div.right', tabs);
let pane = null, shown = '', turn = 0, poll = 0;

/** Draws the chosen panel. `quiet` keeps it from fading in again. */
export function showSide(quiet) {
  const id = S.panel, key = `${id} ${S.current}`;
  if (quiet && !S.open) return;
  for (const t of tabs.children) { const now = t.dataset.panel === id; t.classList.toggle('on', now); t.setAttribute('aria-selected', now); }
  clearInterval(poll);
  if (shown !== key || !pane) { pane?.remove(); pane = h('div.pane'); shown = key; side.append(pane); }
  if (id !== 'browser') hideWeb();
  const mine = ++turn, box = pane, live = () => mine === turn && box === pane;
  const put = (...kids) => { if (!live()) return; const top = box.scrollTop; fill(box, ...kids); box.scrollTop = top; };
  Promise.resolve(draw[id](put, live)).catch((e) => put(h('h2', PANELS[id]), h('p.dim', e.message)));
}
const refresh = () => { if (S.open) showSide(true); };
const nothing = (name, why) => [h('h2', name), h('p.dim', why)];
const kv = (c, name, detail, value, props) => h('div.kv', props, c && sq(c), h('span.cut', name, detail && h('span.dim', `  ${detail}`)), h('span', value));

const RINGS = [['rules', 'cloud'], ['notes', 'mask'], ['near', 'local'], ['far', 'violet']];
/** Nested arches. The width of each is the root of its share, so the areas compare. */
function arches(rings, size) {
  const W = 299, H = 190, all = Math.max(size, 1), arch = (k) => { const w = Math.max(6, W * k) - 1, hi = Math.max(6, H * k), x = (W - w) / 2, r = Math.min(w / 2, hi); return `M${x} ${H}V${H - hi + r}A${w / 2} ${r} 0 0 1 ${x + w} ${H - hi + r}V${H}Z`; };
  let sum = 0;
  const parts = RINGS.map(([id, c]) => { const r = rings.find((x) => x.id === id); sum += r?.tokens ?? 0; return { c, r, k: Math.min(0.985, Math.sqrt(sum / all)) }; }).filter((p) => p.r?.tokens);
  return raw(`<svg class="arches" viewBox="0 0 ${W} ${H + 1}" height="${H}">${parts.reverse().map((p) => `<path d="${arch(p.k)}" fill="var(--${p.c})" stroke="var(--bg)" stroke-width="2"><title>${p.r.name}  ${count(p.r.tokens)}</title></path>`).join('')}<path d="${arch(0.998)}" fill="none" stroke="var(--line)" pointer-events="none"/></svg>`);
}

const draw = {
  context(put) {
    const m = meta(); if (!m) return put(nothing('Context', 'No session'));
    const c = m.context, used = Math.max(c.used, c.rings.reduce((n, r) => n + r.tokens, 0)), art = arches(c.rings, c.size);
    put(
      m.steps.length > 0 && [h('h2', 'Steps'), m.steps.map((s) => h('div.step', sq(s.state === 'todo' ? 'line' : s.state === 'now' ? 'mask' : 'ink'), h(`span${s.state === 'now' ? '' : '.dim'}`, s.text))), h('div.gap')],
      h('h2', 'Context'), art,
      c.rings.filter((r) => r.tokens || r.id !== 'far').map((r) => kv(RINGS.find(([id]) => id === r.id)[1], r.name, r.detail, count(r.tokens))),
      kv('line', 'Free', '', c.size ? count(Math.max(0, c.size - used)) : ''),
      h('div.thin'), h('div.kv.dim', h('span', 'In use'), h('span', `${count(used)} of ${count(c.size)}`)),
      !room().visit && h('div.btns', h('button.btn', { disabled: m.busy, onclick: () => call('compact', { room: m.id }).catch(say) }, 'Fold older turns'), h('button.btn', { disabled: m.busy, onclick: rewind }, 'Go back')),
    );
  },

  async changes(put, live) {
    const m = meta(); if (!m || room().visit) return put(nothing('Changes', 'The files are on the host\'s machine'));
    const c = await call('changes', { room: m.id }); if (!live()) return;
    if (!c) return put(nothing('Changes', 'This folder is not a git repository'));
    const plus = c.files.reduce((n, f) => n + f.plus, 0), minus = c.files.reduce((n, f) => n + f.minus, 0), touched = new Map(m.touches.map((t) => [t.file, t.who]));
    put(h('h2', 'Changes'), h('p.dim', c.files.length ? `${c.branch}   +${plus} −${minus}` : `${c.branch}   nothing changed`),
      c.files.map((f) => {
        const row = h('button.file', { title: f.file, 'aria-expanded': opened.has(f.file), async onclick() {
          if (opened.has(f.file)) { opened.delete(f.file); row.setAttribute('aria-expanded', false); return row.nextElementSibling?.classList.contains('diff') && row.nextElementSibling.remove(); }
          opened.add(f.file); row.setAttribute('aria-expanded', true); await show();
        } }, h('span.cut.grow', h('bdi', base(f.file)), touched.has(f.file) && h('span.dim', `  ${touched.get(f.file)}`)), h('small', f.state === 'changed' ? `+${f.plus} −${f.minus}` : f.state));
        const show = async () => { const d = diff(await call('diff', { room: m.id, file: f.file }).catch((e) => e.message)); d.style.margin = '4px 0 14px'; if (opened.has(f.file)) row.after(d); };
        if (opened.has(f.file)) void show();
        return row;
      }),
      c.files.length > 0 && h('div.btns', h('button.btn', { onclick: () => setDraft('Let King review the changes in this folder.') }, 'Review'), h('button.btn', { onclick: () => setDraft('Commit these changes with a clear message.') }, 'Commit')));
  },

  browser(put) {
    if (web.parentNode !== pane) { put(); pane.style.cssText = 'padding:0;display:flex;flex-direction:column;overflow:hidden'; pane.append(addressBar, web); }
    placeWeb();
  },

  async github(put, live) {
    if (!meta() || room().visit) return put(nothing('GitHub', 'The files are on the host\'s machine'));
    put(h('h2', 'GitHub'), h('p.dim', 'Loading'));
    let g; try { g = await call('pulls', { room: S.current }); } catch (e) { return put(nothing('GitHub', /not installed/.test(e.message) ? 'The gh command is not installed' : /auth|log ?in/i.test(e.message) ? 'Sign in with gh auth login in a terminal' : 'This folder has no GitHub repository')); }
    if (!live()) return;
    const row = (p, state, tone) => h('div', { style: 'padding:7px 0' }, h('div.cut', link(p.url, p.title)), h('div.dim', { style: 'display:flex;gap:8px;align-items:center;font-size:.93em' }, tone && sq(tone), h('span.cut', state)));
    put(h('h2', 'GitHub'), h('p', link(g.repo.url, g.repo.nameWithOwner)),
      h('p.dim', 'Pull requests'), g.pulls.length ? g.pulls.map((p) => row(p, `#${p.number}  ${p.branch}  ${[p.state, p.checks && `checks ${p.checks}`].filter(Boolean).join(', ')}`, { failed: 'rose', passed: 'local', running: 'mask' }[p.checks])) : h('p', 'None open'),
      h('div.gap'), h('p.dim', 'Issues'), g.issues.length ? g.issues.map((p) => row(p, `#${p.number}  ${ago(p.updatedAt ? +new Date(p.updatedAt) : Date.now())}`)) : h('p', 'None open'),
      h('div.btns', h('button.btn', { onclick: () => setDraft('Open a pull request for this branch.') }, 'New pull request')));
  },

  async notes(put, live) {
    if (!meta() || room().visit) return put(nothing('Notes', 'The files are on the host\'s machine'));
    const list = await call('notes', { room: S.current }); if (!live()) return;
    const edit = async (title, file) => {
      const old = file ? await call('note', { room: S.current, file }) : '';
      const name = h('input.field', { value: title, placeholder: 'Title', 'aria-label': 'Title' }), body = h('textarea.note', { value: old, 'aria-label': 'Note', style: 'margin-top:8px' });
      if (file) name.readOnly = true;
      put(h('h2', h('button.link', { onclick: () => showSide(true) }, 'Notes')), name, body, h('div.btns', h('button.btn.go', { async onclick() { try { await call('saveNote', { room: S.current, title: name.value, text: body.value }); showSide(true); } catch (e) { say(e); } } }, 'Save'), h('button.btn', { onclick: () => showSide(true) }, 'Cancel')));
      (file ? body : name).focus();
    };
    const core = list.find((n) => n.file === 'core.md'), rest = list.filter((n) => n !== core);
    put(h('h2', 'Notes'),
      h('button.kv.click', { style: 'width:100%', onclick: () => edit('core', core?.file) }, sq('mask'), h('span.cut', 'core', h('span.dim', '  always sent')), h('span.dim', core ? ago(core.at) : 'empty')),
      rest.map((n) => h('button.kv.click', { style: 'width:100%', onclick: () => edit(n.title, n.file) }, h('span.cut', n.title), h('span.dim', ago(n.at)))),
      h('div.btns', h('button.btn', { onclick: () => edit('') }, 'New note')), h('div.gap'), h('p.dim', 'Markdown in .penguin/rookery. Opens in Obsidian.'));
  },

  async usage(put, live) { const el = await usageView(); if (live()) put(h('h2', 'Usage'), el); },

  people(put) {
    const m = meta(), r = room(); if (!m) return put(nothing('People and agents', 'No session'));
    const v = r.visit, all = v ? v.people : m.people ?? [], bird = (p) => { const b = raw(icon(SPECIES[p.bird] ? p.bird : 'little', 26)); if (!p.here) b.classList.add('away'); return b; };
    const role = (p) => (v || p.role === 'host' ? h('span.dim', { style: 'margin-left:auto' }, p.role === 'host' ? 'Host' : cap(p.role)) : select([['viewer', 'Viewer'], ['editor', 'Editor']], p.role, (x) => call('role', { id: p.id, role: x }).catch(say)));
    const invite = async () => { try { const code = await call('invite', { room: m.id, role: S.settings['share.role'] }); await copy(code); notice('The invite is copied. It is for one person', 'local'); } catch (e) { say(e); } };
    put(h('h2', 'People'),
      all.map((p) => [h('div.person', bird(p), h('div.grow', h('div.cut', p.name || 'Invited'), h('div.dim.cut', { style: 'font-size:.93em' }, p.typing ? 'typing' : !p.here ? 'not here' : p.role === 'host' ? '' : p.pays ? `pays with ${p.pays}` : p.role === 'editor' ? 'you pay' : 'reads along')), role(p)),
        p.code && h('div', { style: 'display:flex;gap:18px;padding:0 0 10px 38px;font-size:.93em' }, !p.here && h('button.link', { onclick: () => copy(p.code).then(() => notice('Copied')) }, 'Copy invite'), h('button.link', { onclick: () => call('revoke', { id: p.id }).catch(say) }, p.here ? 'Remove' : 'Take back'))]),
      !all.length && h('p.dim', 'Only you'),
      v ? h('div.btns', h('button.btn', { onclick: () => call('leave', { room: r.id }).catch(say) }, 'Leave')) : h('div.btns', h('button.btn', { onclick: invite }, 'Invite'), h('button.btn', { onclick: () => tell('join') }, 'Join a friend')),
      h('div.gap'), h('p.dim', v ? 'You see stand-ins in place of personal data. Your messages run on your own model.' : S.settings['share.pays'] === 'sender' ? 'Each person pays for their own messages. The link is encrypted and goes straight from Mac to Mac.' : 'All messages run on your account. The link is encrypted and goes straight from Mac to Mac.'),
      m.touches?.some((t) => t.over) && [h('div.gap'), h('h2', 'Changed by both'), m.touches.filter((t) => t.over).map((t) => kv('rose', base(t.file), '', `${t.who} after ${t.over}`))],
      h('div.gap'), h('h2', 'Agents'),
      m.agents.filter((a) => a.state === 'works').map((a) => h('div.agent.run', raw(icon(a.bird, 26)), h('div.grow', h('div.cut', SPECIES[a.bird].name, h('span.dim', `  ${clock(a.ms)}`)), h('div.dim.cut', a.now)))),
      Object.entries(SPECIES).map(([id, s]) => { const rights = S.settings[`agent.${id}`]; return h('button.person', { style: `width:100%;${rights === 'off' ? 'opacity:.45' : ''}`, title: `Ask ${s.name}`, disabled: rights === 'off' || !!v, onclick: () => setDraft(`${s.name}: `) }, raw(icon(id, 26)), h('div.grow', h('div', s.name), h('div.dim.cut', { style: 'font-size:.93em' }, s.does)), h('span.dim', cap(rights))); }));
  },

  async local(put, live) {
    const show = async (first) => {
      const { servers, machine: x } = await call(first ? 'local' : 'watch'); if (!live()) return;
      const models = servers.flatMap((s) => s.models), used = x.free === null ? null : x.total - x.free, held = models.reduce((n, m) => n + (m.memory ?? 0), 0);
      put(h('h2', 'This machine'), h('p.dim', x.chip),
        used !== null && [h('div.kv', h('span', 'Memory'), h('span', `${bytes(used)} of ${bytes(x.total)}`)), h('div.meter', { role: 'img', 'aria-label': `${Math.round(used / x.total * 100)} percent of memory in use` }, h('i', { c: 'local', style: `width:${held / x.total * 100}%` }), h('i', { c: used / x.total > 0.9 ? 'rose' : 'dim', style: `width:${(used - held) / x.total * 100}%` })), held > 0 && h('div.keys', h('span', sq('local'), 'Models'), h('span', sq('dim'), 'Everything else'))],
        h('div.gap'), h('div.kv', h('span', 'Processor'), h('span', `${Math.round(x.load * 100)}%`)), h('div.meter', h('i', { c: x.load > 0.9 ? 'rose' : 'dim', style: `width:${x.load * 100}%` })),
        h('div.gap'), h('div.kv', h('span', 'Penguin itself'), h('span', bytes(x.own))), h('div.thin'), h('h2', 'Models'),
        servers.length ? servers.map((s) => [h('p.dim', `${s.name}  :${s.port}`), s.models.map((m) => h('button.kv.click', { style: 'width:100%', onclick: () => call('model', { room: S.current, provider: m.provider, id: m.id }).then(() => notice(`${m.id} answers now`, 'local'), say) }, sq(m.loaded ? 'local' : 'line'), h('span.cut', m.id), h('span.dim', m.memory ? bytes(m.memory) : m.size ? bytes(m.size) : m.loaded ? 'ready' : ''))), h('div.gap')]) : h('p.dim', 'None. Penguin finds Ollama, llama.cpp and LM Studio as soon as they run.'));
    };
    await show(true); clearInterval(poll);
    if (live()) poll = setInterval(() => { if (!live()) clearInterval(poll); else if (!document.hidden && S.open) void show().catch(() => {}); }, 3000);
  },

  async ledger(put, live) {
    const list = await call('ledger'); if (!live()) return;
    const types = (e) => Object.entries(e.masked).map(([t, n]) => `${n} ${t}`).join(', ');
    put(h('h2', 'Ledger'), h('p.dim', list.length ? 'What left this machine, newest first. Types and counts, never values.' : 'Nothing has left this machine'),
      list.slice(0, 120).map((e) => h('div', { style: 'padding:6px 0', title: `${e.model}\n${e.host}\n${new Date(e.at).toLocaleString()}` }, h('div.kv', { style: 'padding:0' }, sq(SIGNAL[e.level]), h('span.cut', e.model), h('span.dim', bytes(e.bytes))), h('div.dim.cut', { style: 'padding-left:16px;font-size:.93em' }, `${ago(e.at)}   ${e.level === 'Cloud' ? 'as written' : types(e) ? `masked ${types(e)}` : 'nothing to mask'}`))));
  },
};
const opened = new Set();
export const copy = (words) => (isMac ? native('copy', { text: words }) : navigator.clipboard.writeText(words));
export const select = (options, value, done, more) => { const el = h('select', { ...more, onchange: () => done(el.value) }, options.map(([v, l]) => h('option', { value: v }, l))); el.value = value; return h('span.pick', { style: 'margin-left:auto' }, el); };

// Usage: price by day, stacked by provider. Shown at the side and in settings.
const ORDER = ['claude', 'gemini', 'chatgpt', 'other'], NAMES = { claude: 'Claude', gemini: 'Gemini', chatgpt: 'ChatGPT', other: 'Other' };
let scope = 'all', unit = 'price', days = 30;
export async function usageView(big = false) {
  const box = h('div');
  const draw = async () => {
    const u = await call('usage', { days, room: scope === 'session' ? S.current : undefined }), pick = (l, now, v, set) => h(`button.link`, { style: now === v ? 'color:var(--ink)' : '', 'aria-pressed': now === v, onclick() { set(v); void draw(); } }, l);
    const stat = (name, value) => h('div', h('div.dim', name), h('div.big', { style: 'font-size:1.5em' }, value)), plan = u.models.some((m) => m.plan);
    fill(box,
      h('div', { style: 'display:flex;gap:16px;margin-bottom:16px;font-size:.93em' }, pick('All', scope, 'all', (v) => { scope = v; }), pick('This session', scope, 'session', (v) => { scope = v; }), h('span', { style: 'margin-left:auto' }), pick('Price', unit, 'price', (v) => { unit = v; }), pick('Tokens', unit, 'tokens', (v) => { unit = v; })),
      h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:18px' }, stat('Today', money(u.today)), stat('7 days', money(u.week)), stat(`${days} days`, money(u.month))),
      u.models.length ? [chart(u.days, big ? 700 : 299, big ? 180 : 120), h('div.gap')] : h('p.dim', 'No answers yet'),
      u.models.map((m) => h('div', { style: 'padding:6px 0' }, h('div.kv', { style: 'padding:0' }, m.family === 'local' ? sq('dim') : sq(familyTone(m.family)), h('span.cut', m.model), h('span', m.family === 'local' ? 'free' : money(m.cost))), h('div.dim.cut', { style: 'padding-left:16px;font-size:.93em' }, [`${count(m.in + m.cached)} in`, `${count(m.out)} out`, m.speed && `${m.speed} a second`, `${m.answers} ${m.answers === 1 ? 'answer' : 'answers'}`].filter(Boolean).join('   ')))),
      u.models.length > 0 && [h('div.thin'), h('div.kv', h('span.dim', 'An answer, on average'), h('span', money(u.perAnswer))), u.forecast !== null && h('div.kv', h('span.dim', 'A month at this pace'), h('span', `about ${money(u.forecast)}`)), u.paidByOthers > 0 && h('div.kv', h('span.dim', 'Answers friends paid for'), h('span', u.paidByOthers))],
      plan && h('p.dim', { style: 'margin-top:12px' }, 'With a subscription this is what the same work costs by the token, not what you are charged.'));
  };
  await draw(); return box;
}
function chart(list, W, H) {
  const n = list.length, slot = W / n, wide = Math.min(24, slot - 2), of = (d) => { const src = unit === 'price' ? d.by : d.tokens, out = { other: 0 }; for (const [f, v] of Object.entries(src)) if (f !== 'local') { if (NAMES[f]) out[f] = (out[f] ?? 0) + v; else out.other += v; } return out; };
  const rows = list.map((d) => ({ day: d.day, of: of(d) })), top = Math.max(...rows.map((r) => ORDER.reduce((s, f) => s + (r.of[f] ?? 0), 0)), 1e-9), word = unit === 'price' ? money : count, used = ORDER.filter((f) => rows.some((r) => r.of[f] > 0));
  const day = (d) => new Date(`${d}T12:00`).toLocaleDateString('en', { day: 'numeric', month: 'short' });
  let svg = `<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="var(--line)"/><line x1="0" x2="${W}" y1=".5" y2=".5" stroke="var(--line)" stroke-dasharray="1 4"/>`;
  rows.forEach((r, i) => { let y = H; const x = i * slot + (slot - wide) / 2; svg += `<g data-i="${i}">`; for (const f of ORDER) { const v = r.of[f] ?? 0; if (!v) continue; const high = Math.max(1.5, v / top * (H - 4)); y -= high; svg += `<rect class="seg2" x="${x}" y="${y}" width="${wide}" height="${Math.max(1, high - (y + high < H ? 2 : 0))}" fill="var(--${familyTone(f === 'other' ? '' : f)})"/>`; } svg += `<rect class="hit" x="${i * slot}" y="0" width="${slot}" height="${H}"/></g>`; });
  svg += `<text x="0" y="${H + 16}">${day(rows[0].day)}</text><text x="${W}" y="${H + 16}" text-anchor="end">Today</text>`;
  const el = raw(`<svg viewBox="0 0 ${W} ${H + 20}" role="img">${svg}</svg>`), tip = h('div.tip', { hidden: true }), box = h('div.chart', h('div.dim', { style: 'font-size:.86em;margin-bottom:4px' }, word(top)), el, tip);
  el.setAttribute('aria-label', `${unit === 'price' ? 'Price' : 'Tokens'} by day, at most ${word(top)}`);
  el.onmousemove = (e) => { const g = e.target.closest('g'); tip.hidden = !g; if (!g) return; const r = rows[g.dataset.i], sum = ORDER.reduce((s, f) => s + (r.of[f] ?? 0), 0); fill(tip, h('div.kv', h('span', day(r.day)), h('span', word(sum))), used.filter((f) => r.of[f]).map((f) => h('div.kv', sq(familyTone(f === 'other' ? '' : f)), h('span.dim', NAMES[f]), h('span', word(r.of[f]))))); const b = box.getBoundingClientRect(), x = e.clientX - b.left; tip.style.left = `${Math.max(0, Math.min(b.width - tip.offsetWidth, x - tip.offsetWidth / 2))}px`; tip.style.bottom = '100%'; tip.style.marginBottom = '-14px'; };
  el.onmouseleave = () => { tip.hidden = true; };
  if (used.length > 1) box.append(h('div.keys', used.map((f) => h('span', sq(familyTone(f === 'other' ? '' : f)), NAMES[f]))));
  return box;
}


// The browser. In the Mac app it is a real web view laid over this place; elsewhere it is a frame.
const address = h('input', { placeholder: 'localhost:3000', spellcheck: 'false', 'aria-label': 'Address', onkeydown(e) { if (e.key === 'Enter') { address.blur(); go(address.value); } } });
const tool = (name, label, f) => h('button.tool', { title: label, 'aria-label': label, onclick: f }, line(name));
const addressBar = h('div.addr', { style: 'padding-top:4px' }, isMac && tool('back', 'Back', () => native('web', { do: 'back' })), isMac && tool('next', 'Forward', () => native('web', { do: 'forward' })), tool('again', 'Reload', () => (isMac ? native('web', { do: 'reload' }) : go(address.value))), address, tool('out', 'Open in your browser', () => at && call('outside', { url: at }).catch(say)));
const web = h('div.web'); let at = '', visible = false;
export function go(to) {
  to = to.trim(); if (!to) return;
  if (!/^https?:\/\//i.test(to)) to = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|[\w.-]+\.local)(:|\/|$)/i.test(to) || /^:\d+/.test(to) ? `http://${to.startsWith(':') ? `localhost${to}` : to}` : `https://${to}`;
  try { to = new URL(to).href; } catch { return notice('That is not an address', 'rose'); }
  at = address.value = to;
  if (S.level === 'Local' && !/^http:\/\/(localhost|127\.|\[::1\])/.test(to)) notice('This page is outside. Only models and tools are held back by Local', 'local');
  if (isMac) { void native('web', { do: 'go', url: to }); placeWeb(); } else fill(web, h('iframe', { src: to, sandbox: 'allow-scripts allow-forms allow-same-origin allow-popups', referrerpolicy: 'no-referrer' }));
}
export function placeWeb() {
  if (!isMac) return;
  const on = S.open && S.panel === 'browser' && !S.page && !!at && web.isConnected && !document.querySelector('.veil,.spot');
  if (!on) return hideWeb();
  const r = web.getBoundingClientRect(); visible = true; void native('web', { do: 'show', x: r.x, y: r.y + 1, w: r.width, h: r.height - 1 });
}
export function hideWeb() { if (isMac && visible) { visible = false; void native('web', { do: 'hide' }); } }
export const webMoved = (url) => { if (url && document.activeElement !== address) at = address.value = url; };
new ResizeObserver(() => { if (S.panel === 'browser') placeWeb(); }).observe(web);

const soon = { context: 1, people: 1 };
let last = 0, wait = 0;
on('meta', () => { if (!soon[S.panel] || document.activeElement?.tagName === 'SELECT') return; clearTimeout(wait); const due = Math.max(0, 400 - (Date.now() - last)); wait = setTimeout(() => { last = Date.now(); if (soon[S.panel]) refresh(); }, due); });
on('settled', () => { if (/^(changes|usage|ledger|notes)$/.test(S.panel) && !side.querySelector('textarea')) refresh(); });
on('settings', () => { if (S.panel === 'people') refresh(); });
