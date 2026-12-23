// The conversation: what you say on the right, what comes back on the left.
import { $, base, call as ask, clock, count, fill, h, line, own, raw, sq, steady, t } from './kit.js';
import { asks, on, S, room, tell } from './state.js';
import { showTerm } from './term.js';
import { say } from './composer.js';
import { still } from './fx.js';
import { badge, me, mine } from './ranks.js';
import { speciesOf } from './species.js';
import { code, copy, diff, edits, markdown } from './text.js';

const PAGE = 160;
export const talk = h('div.talk');
const list = h('div'), live = h('div'), waits = h('div'), pulse = h('div.pulse', { hidden: true, role: 'status' }, sq('ink'), h('span.cut'), h('span.dim'));
let shown = null, nodes = new Map(), from = 0, stick = true;
talk.append(list, live, waits, pulse);
// Only you leave the end, with the wheel, the bar at the side or a selection. When the list above the composer takes room,
// or parts are drawn anew and the height jumps, the conversation still follows.
let was = 0, hand = 0;
const byHand = (ms = 600) => { hand = performance.now() + ms; };
talk.addEventListener('wheel', () => byHand(), { passive: true }); talk.addEventListener('touchmove', () => byHand(), { passive: true });
talk.onpointerdown = (e) => { if (e.target === talk) byHand(20e3); }; talk.onpointermove = (e) => { if (e.buttons) byHand(); };
talk.onscroll = () => { if (talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60) stick = true; else if (talk.scrollTop < was - 1 && performance.now() < hand) stick = false; was = talk.scrollTop; $('.bar')?.classList.toggle('lined', talk.scrollTop > 8); };
const settle = () => { if (stick) talk.scrollTop = talk.scrollHeight; };
const sizes = new ResizeObserver(settle); for (const x of [talk, list, live, waits]) sizes.observe(x);

const lines = (t) => (t ? t.replace(/\n$/, '').split('\n').length : 0);
/** What came of a call, in two words, and the tone that says how it went: as expected, only in part, or not at all. */
function came(i, body) {
  if (i.state === 'run') return ['ink', ''];
  if (i.state === 'error') return i.out === 'Stopped' || /aborted$/.test(i.out) ? ['cloud', 'stopped'] : /timed out after/.test(i.out) ? ['cloud', 'timed out'] : ['rose', 'failed'];
  if (body) { const n = (c) => body.querySelectorAll(c).length, plus = n('.add'), minus = n('.cut2'), sum = own([plus && `+${plus}`, minus && `−${minus}`].filter(Boolean).join(' ') || '0'); return i.faults ? ['cloud', [sum, own('\u00a0\u00a0'), i.faults === 1 ? '1 error' : `${i.faults} errors`]] : ['local', sum]; }
  if (i.tool === 'terminal' && /^The user did not run it/.test(i.out)) return ['cloud', 'not run'];
  { const c = i.tool === 'terminal' && /Ended with exit code (\d+)$/.exec(i.out); if (c) return c[1] === '0' ? ['local', 'done'] : ['rose', own(`exit code ${c[1]}`)]; }
  if (/^(grep|find|ls)$/.test(i.tool) && (!i.out.trim() || /^(No \w+ found|\(empty)/.test(i.out))) return ['cloud', 'nothing found'];
  const n = lines(i.out), many = /^(read|grep|find|ls|bash)$/.test(i.tool) && n > 1 ? `${n}${i.more ? '+' : ''} lines` : '';
  return i.part ? ['cloud', many ? `part, ${many}` : 'part'] : ['local', many || 'done'];
}
// Pictures and PDFs, small, under what they belong to. They are read when they come into view, and open beside the conversation.
const SHOTS = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) { SHOTS.unobserve(e.target); void e.target.load(); } }, { rootMargin: '600px' });
function shots(id) {
  const at = shown, el = h('div.shots'); SHOTS.observe(el);
  el.load = async () => {
    const got = await ask('shown', { room: at, id }).catch(() => []); if (!got.length) return el.remove();
    fill(el, got.map((f) => { const open = async () => { f.path ??= await ask('attach', { name: `${f.name}.${f.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png'}`, data: f.data }).catch(() => null); if (f.path) tell('preview', f.data ? `file://${f.path}` : f.path); };
      return f.data ? h('button.shot', { title: own(f.name), 'aria-label': own(f.name), onclick: open }, h('img', { src: `data:${f.type};base64,${f.data}`, alt: '', onload: settle })) : h('button.att', { title: own(f.path), onclick: open }, line('file', 14), h('span.cut', own(f.name))); }));
    settle();
  };
  return el;
}
const withShots = (el, id) => { if (room()?.visit) return el; el.classList.remove('item'); return h('div.item', el, shots(id)); };

// A command that only you can run: it runs in the terminal, and the agent reads what came out.
const begun = new Map();
async function runIt(id, command) { try { const { id: term } = await ask('deskRun', { room: shown, id, command }); begun.set(id, term); showTerm(term); return term; } catch (e) { say(e); } }
function handed(i) {
  const foot = h('div.btns'), mine = !room()?.visit;
  const draw = () => fill(foot, begun.has(i.id) ? h('button.link', { onclick: () => showTerm(begun.get(i.id)) }, 'Open the terminal') : [h('button.btn', { onclick: async () => { await runIt(i.id, i.input.command); draw(); } }, 'Run in terminal'), i.state === 'run' && h('button.btn', { onclick: () => ask('deskSkip', { room: shown, id: i.id }).catch(() => {}) }, 'Skip')]);
  if (mine) draw();
  return h('div.hand.item', i.input.why && h('p', own(i.input.why)), code(i.input.command, 'bash'), foot);
}
/** What you were asked, and what you said. */
const asked = (i) => h('div.answers.item', i.input.questions.map((q) => h('div', h('p.dim', own(q.question)), h('p', q.answer === undefined ? h('span.dim', 'No answer') : own(q.answer)))));
/** Commands in an answer can go to the terminal too. */
function runs(el) { if (!room()?.visit) for (const c of el.querySelectorAll('.code[data-lang]')) if (/^(bash|sh|zsh|shell)$/i.test(c.dataset.lang)) { const words = c.querySelector('pre').textContent; c.querySelector('.copy').before(h('button.link.run', { onclick: () => runIt('', words) }, 'Run in terminal')); } return el; }

function call(i) {
  if (i.tool === 'agent') return agent(i);
  if (i.tool === 'show' && i.state !== 'error') return i.pics ? withShots(place(i), i.id) : place(i);
  if (i.tool === 'terminal' && i.input.action === 'ask' && i.input.command && (i.state === 'run' || (i.state === 'error' && i.out === 'Stopped'))) return handed(i);
  if (i.tool === 'question' && i.state === 'ok' && i.input.questions?.some((q) => 'answer' in q)) return asked(i);
  const el = plainCall(i); return i.pics ? withShots(el, i.id) : el;
}
function plainCall(i) {
  const body = i.tool === 'edit' ? diff(edits(i.input.edits ?? [])) : i.tool === 'write' ? diff((i.input.content ?? '').replace(/\n$/, '').split('\n').map((l) => `+ ${l}`).join('\n')) : null;
  const more = i.tool === 'bash' && i.input.command?.includes('\n') ? code(i.input.command) : null;
  // The errors a check found stand under the change.
  const text = body ? (i.state === 'error' ? i.out : i.faults ? /^.+ finds \d+ errors? after this edit:\n[^]*/m.exec(i.out)?.[0] ?? '' : '') : i.out;
  const [tone, word] = came(i, body);
  const el = h(`details.call.item.${i.state}`, { open: tone === 'rose' }, h('summary', sq(tone), h('b', own(i.tool.replace(/^mcp__(.+?)__/, '$1 '))), h('span.cut', { title: i.on }, own(i.on)), h('small', { c: tone }, word)));
  let drawn = false;
  const draw = () => { if (drawn || !el.open) return; drawn = true; el.append(...[more, body, text && (i.tool === 'read' && i.state === 'ok' ? h('pre.file2', own(text + (i.more ? '\n…' : ''))) : h('div.out', own(text + (i.more ? '\n…' : ''))))].filter(Boolean)); };
  el.ontoggle = draw; draw();
  if (!body && !text && !more) el.firstChild.onclick = (e) => e.preventDefault();
  return el;
}
/** A place in the code that carries a decision: what, why, then the lines. */
const place = (i) => h('div.place.item', h('b', own(i.input.title)), i.input.why && h('p', own(i.input.why)), i.input.code && [h('small', own(`${i.on}:${i.input.from}`)), code(i.input.code)]);
/** Who wrote it, when it was not you. */
const sender = (name) => { const p = (room()?.visit?.people ?? room()?.meta?.people ?? []).find((x) => x.name === name); return [p && badge(p.bird, 24, { level: p.level, tone: p.tone ?? 'ink' }), h('small', own(name))]; };
/** An agent speaks like the model does, under its own name and in its own tone. */
function agent(i) {
  const id = i.input.who ?? 'little', s = speciesOf(id), r = room()?.meta?.agents?.findLast((a) => a.bird === id && i.input.task?.startsWith(a.task.slice(0, 900))), works = i.state === 'run', level = room()?.visit ? r?.level ?? 0 : mine(id);
  const facts = works ? '' : [r && clock(r.ms), r?.out && `${count(r.out)} tokens`].filter(Boolean).join('   ');
  const el = h(`div.agent.item.${i.state}`, { 'data-bird': id, style: `--c:var(--${s.tone})` }, badge(id, 26, { level, own: !room()?.visit }), h('div.grow', h('div.who', h('b', s.name), h('span.cut', { title: i.input.task }, own((i.input.task ?? '').split('\n')[0])), h('small', facts)), works && h('div.now.cut', r?.now || 'Starting'), i.state === 'error' && h('div.dim', i.out || 'Failed')));
  if (i.state === 'ok' && i.out) {
    const said = markdown(i.out), long = lines(i.out) > 14 || i.out.length > 900, told = opened.has(i.id);
    said.classList.add('report'); if (long && !told) said.classList.add('short');
    el.children[1].append(said);
    if (long) { const b = h('button.link', { onclick() { const short = said.classList.toggle('short'); short ? opened.delete(i.id) : opened.add(i.id); b.textContent = t(short ? 'All of it' : 'Less'); } }, told ? 'Less' : 'All of it'); el.children[1].append(b); }
  }
  return el;
}
const opened = new Set();
/** Markdown as it reads: without its marks. */
const plain = (md) => md.replace(/^\s*```.*$/gm, '').replace(/^#{1,6}\s+/gm, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/`([^`\n]+)`/g, '$1').replace(/^(\s*)[*+] /gm, '$1- ');
/** Under a message, on hover: copy it, or answer it. What you have selected in it goes first. */
function acts(i) {
  const words = () => { const s = getSelection(), text = String(s).trim(); return text && el.parentNode?.contains(s.anchorNode) ? text : i.text; };
  const again = h('button.tool.small', { title: 'Copy', 'aria-label': 'Copy', onclick: () => { void copy(words()); again.replaceChildren(line('check', 14)); setTimeout(() => again.replaceChildren(line('copy', 14)), 1200); } }, line('copy', 14));
  const el = h('div.acts', again, h('button.tool.small', { title: 'Reply', 'aria-label': 'Reply', onclick: () => { const w = words(); tell('reply', w === i.text && i.kind !== 'you' ? plain(w) : w); } }, line('reply', 14)));
  return el;
}
/** What you said. The part you answered stands above it. */
function yours(text) { const m = /^((?:>.*\n?)+)\n*([^]*)$/.exec(text); return m && m[2].trim() ? [h('blockquote', own(m[1].replace(/^> ?/gm, '').trim())), own(m[2])] : own(text); }
function draw(i, isLive) {
  switch (i.kind) {
    case 'you': return h(`div.you.item${i.who ? '.from' : ''}`, i.who ? sender(i.who) : me(24), yours(i.text), i.files?.map((f) => h('button.att', { title: f, onclick: () => tell('preview', f) }, line(f.endsWith('/') ? 'folder' : 'file', 14), h('span.cut', own(base(f.replace(/\/$/, '')))))), i.images ? (room()?.visit ? h('div.dim', i.images === 1 ? '1 image' : `${i.images} images`) : shots(i.id)) : null, i.text && acts(i));
    case 'text': { const el = markdown(i.text); el.classList.add('item'); if (i.id && !isLive) { runs(el); el.append(acts(i)); } return el; }
    case 'thinking': return h(`details.think.item${isLive ? '.run' : ''}`, h('summary', isLive ? 'Thinking' : 'Thoughts'), h('div', own(i.text)));
    case 'tool': return call(i);
    default: return h(`div.note.item${i.tone === 'error' ? '.error' : ''}`, h('span', i.text));
  }
}

export function showTalk() {
  const r = room(); shown = r?.id ?? null; nodes = new Map(); stick = true; stop();
  const all = r ? [...r.items.values()] : [];
  from = Math.max(0, all.length - PAGE);
  fill(list);
  if (from) list.append(h('button.link.item.old', { onclick: earlier }, 'Earlier'));
  for (const i of all.slice(from)) { const el = draw(i); el.classList.add('old'); nodes.set(i.id, el); list.append(el); }
  showLive(); showWaits();
  talk.scrollTop = talk.scrollHeight;
}
/** Brings one message into view, with the pages before it if it is older than what is drawn. */
export function reach(id) {
  if (!room()?.items.has(id)) return;
  while (!nodes.has(id) && from) earlier();
  const el = nodes.get(id); if (!el) return;
  stick = false; el.scrollIntoView({ block: 'center' }); el.classList.add('found'); setTimeout(() => el.classList.remove('found'), 1600);
}
function earlier() {
  const all = [...room().items.values()], to = from, high = talk.scrollHeight; from = Math.max(0, from - PAGE);
  const first = list.children[1];
  for (const i of all.slice(from, to)) { const el = draw(i); el.classList.add('old'); nodes.set(i.id, el); list.insertBefore(el, first); }
  if (!from) list.firstChild.remove();
  stick = false; talk.scrollTop += talk.scrollHeight - high;
}
/**
 * Text comes in from its start to its end, a few words at a time, and each of them fades in. The
 * element is drawn again as it grows, so a word keeps its birth and goes on fading where it was.
 */
const SLOW = 260;
let flow = null;
/** Ends it at once, with the whole text in its place. */
const stop = () => { const f = flow; flow = null; if (!f) return; clearTimeout(f.timer); if (f.text === f.goal) return; f.el.replaceChildren(...draw({ kind: 'text', text: f.goal }).childNodes, ...f.tail); if (f.tail.length) runs(f.el); };
function pour(el, text, last) {
  if (still() || document.hidden) { stop(); return el; }
  if (!flow || !text.startsWith(flow.text)) { stop(); flow = { text: '', long: 0, born: [] }; }
  const f = flow; clearTimeout(f.timer); f.el = el; f.goal = text; f.tail = [...el.children].filter((x) => x.className === 'acts');
  const next = () => {
    const now = performance.now(), left = text.length - f.text.length;
    if (left > 0 && now - (f.at ?? 0) >= 30) {
      const to = f.text.length + Math.max(last ? 8 : 4, Math.ceil(left / (last ? 4 : 6))), end = /\s/.exec(text.slice(to)); f.at = now;
      f.text = end && to < text.length ? text.slice(0, to + end.index) : text;
    }
    const fresh = draw({ kind: 'text', text: f.text });
    const long = fresh.textContent.length; f.born = f.born.filter((b) => now - b.at < SLOW && b.from < long);
    if (long > f.long) f.born.push({ from: f.long, at: now }); f.long = long;
    fade(fresh, f.born, now); el.replaceChildren(...fresh.childNodes, ...f.tail); settle();
    if (f.text !== text) f.timer = setTimeout(next, 33); else if (last && flow === f) { flow = null; runs(el); }
  };
  next(); return el;
}
/** Puts the words since the oldest birth in spans that go on fading from where they are. */
function fade(el, born, now) {
  if (!born.length) return;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), parts = []; let at = 0;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (at + n.length > born[0].from && n.data.trim()) parts.push([n, at]); at += n.length; }
  for (const [n, start] of parts) {
    const out = [n.data.slice(0, Math.max(0, born[0].from - start))];
    born.forEach((b, k) => { const words = n.data.slice(Math.max(0, b.from - start), Math.max(0, (born[k + 1]?.from ?? Infinity) - start)); if (words) out.push(h('span.new', { style: `animation-delay:${Math.round(b.at - now)}ms` }, words)); });
    n.replaceWith(...out.filter(Boolean));
  }
}
export function addItems(id, items) {
  if (id !== shown) return;
  const said = items.findLast((i) => i.kind === 'text');
  for (const i of items) {
    const el = draw(i), old = nodes.get(i.id); if (i === said && !old) pour(el, i.text, true);
    if (i.kind !== 'you' && i.kind !== 'note') el.classList.add('old'); // it was there already, while it was being written
    if (old) { if (old.open && el.tagName === 'DETAILS') el.open = true; old.replaceWith(el); if (el.matches('.run')) steady(el); } else list.append(el);
    nodes.set(i.id, el);
  }
  if (items.some((i) => i.kind === 'you' && !i.who)) stick = true;
  settle();
}
let frame = 0;
export function showLive() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const items = room()?.live ?? [], open = live.querySelector('.think')?.open;
    // Everything but the last block is finished, so only that one is drawn again.
    while (live.children.length > items.length) live.lastChild.remove();
    items.forEach((i, n) => {
      const old = live.children[n], same = old?.dataset.of === `${i.kind}${i.kind === 'tool' ? i.on.length + JSON.stringify(i.input).length : i.text.length}`;
      if (same) return;
      const el = draw(i, true); if (i.kind === 'text' && n === items.length - 1) pour(el, i.text); el.dataset.of = `${i.kind}${i.kind === 'tool' ? i.on.length + JSON.stringify(i.input).length : i.text.length}`;
      if (i.kind === 'thinking' && open) el.open = true;
      if (old) { el.classList.add('old'); old.replaceWith(el); } else live.append(el);
    });
    settle();
  });
}
/** Agents at work, messages of others that wait for their turn, and what happens right now. */
export function showWaits() {
  const m = room()?.meta;
  for (const i of room()?.items.values() ?? []) if (i.kind === 'tool' && i.tool === 'agent' && nodes.has(i.id)) { const old = nodes.get(i.id), el = agent(i); el.classList.add('old'); if (el.textContent === old.textContent) continue; old.replaceChildren(...el.childNodes); old.className = el.className; }
  // Your own message goes in after the step the agent is on. You can send it now, or take it back.
  const mine = !room()?.visit, back = async (at) => { const { text } = await ask('unsay', { room: shown, at }).catch(() => ({})); if (text) tell('take', text); };
  fill(waits, (m?.queue ?? []).map((q, at) => h('div.wait.item.old', sq('cloud'), h('span.cut', own(q.replace(/^From [^\n]*:\n/, ''))), h('span.dim', 'waits'), mine && !m.stopping && [at ? null : h('button.link', { title: 'Ends the step it is on', onclick: () => ask('hurry', { room: shown }).catch(() => {}) }, 'Send now'), h('button.tool.small', { title: 'Take it back', 'aria-label': 'Take it back', onclick: () => back(at) }, line('close', 12))])),
    (m?.waits ?? []).map((w) => h('div.wait.item.old', sq('dim'), h('span.dim', own(w.who)), h('span.cut', own(w.text)), h('span.dim', 'waits'))));
  const was = pulse.hidden; pulse.hidden = !m?.busy;
  if (m?.busy) { const text = t(asks(m) ? 'Waits for you' : m.now || 'Working'); pulse.classList.toggle('asks', asks(m)); if (pulse.children[1].textContent !== text) pulse.children[1].textContent = text; beat(); }
  if (was !== pulse.hidden) settle();
}
export const beat = () => { const m = room()?.meta; if (m?.busy && m.since) pulse.children[2].textContent = clock(Date.now() - m.since); };
export const jump = () => { stick = true; settle(); };
