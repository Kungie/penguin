// The conversation: what you say on the right, what comes back on the left.
import { $, base, clock, count, fill, h, line, raw, sq } from './kit.js';
import { S, room, tell } from './state.js';
import { still } from './fx.js';
import { icon, speciesOf } from './species.js';
import { code, diff, edits, markdown } from './text.js';

const PAGE = 160;
export const talk = h('div.talk');
const list = h('div'), live = h('div'), waits = h('div'), pulse = h('div.pulse', { hidden: true, role: 'status' }, sq('ink'), h('span.cut'), h('span.dim'));
let shown = null, nodes = new Map(), from = 0, stick = true;
talk.append(list, live, waits, pulse);
talk.onscroll = () => { stick = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60; $('.bar')?.classList.toggle('lined', talk.scrollTop > 8); };
const settle = () => { if (stick) talk.scrollTop = talk.scrollHeight; };
new ResizeObserver(settle).observe(talk);

const lines = (t) => (t ? t.replace(/\n$/, '').split('\n').length : 0);
/** What came of a call, in two words. */
function gist(i, body) {
  if (i.state === 'run') return '';
  if (i.state === 'error') return i.out === 'Stopped' ? 'stopped' : 'failed';
  if (body) { const n = (c) => body.querySelectorAll(c).length, plus = n('.add'), minus = n('.cut2'); return [plus && `+${plus}`, minus && `−${minus}`].filter(Boolean).join(' '); }
  const n = lines(i.out); return /^(read|grep|find|ls|bash)$/.test(i.tool) && n > 1 ? `${n}${i.more ? '+' : ''} lines` : '';
}
function call(i) {
  if (i.tool === 'agent') return agent(i);
  if (i.tool === 'show' && i.state !== 'error') return place(i);
  const body = i.tool === 'edit' ? diff(edits(i.input.edits ?? [])) : i.tool === 'write' ? diff((i.input.content ?? '').replace(/\n$/, '').split('\n').map((l) => `+ ${l}`).join('\n')) : null;
  const more = i.tool === 'bash' && i.input.command?.includes('\n') ? code(i.input.command) : null;
  const text = body ? (i.state === 'error' ? i.out : '') : i.out;
  const el = h(`details.call.item.${i.state}`, { open: i.state === 'error' }, h('summary', sq(i.state === 'error' ? 'rose' : i.state === 'run' ? 'ink' : 'line'), h('b', i.tool.replace(/^mcp__(.+?)__/, '$1 ')), h('span.cut', { title: i.on }, i.on), h('small', gist(i, body))));
  let drawn = false;
  const draw = () => { if (drawn || !el.open) return; drawn = true; el.append(...[more, body, text && (i.tool === 'read' && i.state === 'ok' ? h('pre.file2', text + (i.more ? '\n…' : '')) : h('div.out', text + (i.more ? '\n…' : '')))].filter(Boolean)); };
  el.ontoggle = draw; draw();
  if (!body && !text && !more) el.firstChild.onclick = (e) => e.preventDefault();
  return el;
}
/** A place in the code that carries a decision: what, why, then the lines. */
const place = (i) => h('div.place.item', h('b', i.input.title ?? ''), i.input.why && h('p', i.input.why), i.input.code && [h('small', `${i.on}:${i.input.from}`), code(i.input.code)]);
/** An agent speaks like the model does, under its own name and in its own tone. */
function agent(i) {
  const id = i.input.who ?? 'little', s = speciesOf(id), r = room()?.meta?.agents?.findLast((a) => a.bird === id && i.input.task?.startsWith(a.task.slice(0, 900))), works = i.state === 'run';
  const facts = works ? '' : [r && clock(r.ms), r?.out && `${count(r.out)} tokens`].filter(Boolean).join('   ');
  const el = h(`div.agent.item.${i.state}`, { style: `--c:var(--${s.tone})` }, raw(icon(id, 26)), h('div.grow', h('div.who', h('b', s.name), h('span.cut', { title: i.input.task }, (i.input.task ?? '').split('\n')[0]), h('small', facts)), works && h('div.now.cut', r?.now || 'Starting'), i.state === 'error' && h('div.dim', i.out || 'Failed')));
  if (i.state === 'ok' && i.out) {
    const said = markdown(i.out), long = lines(i.out) > 14 || i.out.length > 900, told = opened.has(i.id);
    said.classList.add('report'); if (long && !told) said.classList.add('short');
    el.children[1].append(said);
    if (long) { const b = h('button.link', { onclick() { const short = said.classList.toggle('short'); short ? opened.delete(i.id) : opened.add(i.id); b.textContent = short ? 'All of it' : 'Less'; } }, told ? 'Less' : 'All of it'); el.children[1].append(b); }
  }
  return el;
}
const opened = new Set();
function draw(i, isLive) {
  switch (i.kind) {
    case 'you': return h(`div.you.item${i.who ? '.from' : ''}`, i.who && h('small', i.who), i.text, i.files?.map((f) => h('button.att', { title: f, onclick: () => tell('preview', f) }, line(f.endsWith('/') ? 'folder' : 'file', 14), h('span.cut', base(f.replace(/\/$/, ''))))), i.images ? h('div.dim', i.images === 1 ? '1 image' : `${i.images} images`) : null);
    case 'text': { const el = markdown(i.text); el.classList.add('item'); return el; }
    case 'thinking': return h(`details.think.item${isLive ? '.run' : ''}`, h('summary', isLive ? 'Thinking' : 'Thoughts'), h('div', i.text));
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
const stop = () => { const f = flow; flow = null; if (!f) return; clearTimeout(f.timer); if (f.text !== f.goal) f.el.replaceChildren(...draw({ kind: 'text', text: f.goal }).childNodes); };
function pour(el, text, last) {
  if (still() || document.hidden) { stop(); return el; }
  if (!flow || !text.startsWith(flow.text)) { stop(); flow = { text: '', long: 0, born: [] }; }
  const f = flow; clearTimeout(f.timer); f.el = el; f.goal = text;
  const next = () => {
    const now = performance.now(), left = text.length - f.text.length;
    if (left > 0 && now - (f.at ?? 0) >= 30) {
      const to = f.text.length + Math.max(last ? 8 : 4, Math.ceil(left / (last ? 4 : 6))), end = /\s/.exec(text.slice(to)); f.at = now;
      f.text = end && to < text.length ? text.slice(0, to + end.index) : text;
    }
    const fresh = draw({ kind: 'text', text: f.text });
    const long = fresh.textContent.length; f.born = f.born.filter((b) => now - b.at < SLOW && b.from < long);
    if (long > f.long) f.born.push({ from: f.long, at: now }); f.long = long;
    fade(fresh, f.born, now); el.replaceChildren(...fresh.childNodes); settle();
    if (f.text !== text) f.timer = setTimeout(next, 33); else if (last && flow === f) flow = null;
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
    if (old) { if (old.open && el.tagName === 'DETAILS') el.open = true; old.replaceWith(el); } else list.append(el);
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
  fill(waits, [...(m?.queue ?? []).map((t) => ({ who: 'Next', text: t.replace(/^From [^\n]*:\n/, '') })), ...(m?.waits ?? [])].map((w) => h('div.note.item.old', sq('dim'), h('span.cut', `${w.who}  ${w.text}`))));
  const was = pulse.hidden; pulse.hidden = !m?.busy;
  if (m?.busy) { const text = m.ask ? 'Waits for you' : m.now || 'Working'; pulse.classList.toggle('asks', !!m.ask); if (pulse.children[1].textContent !== text) pulse.children[1].textContent = text; beat(); }
  if (was !== pulse.hidden) settle();
}
export const beat = () => { const m = room()?.meta; if (m?.busy && m.since) pulse.children[2].textContent = clock(Date.now() - m.since); };
export const jump = () => { stick = true; settle(); };
