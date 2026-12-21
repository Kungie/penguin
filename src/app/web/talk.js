// The conversation.
import { $, cap, clock, count, fill, h, raw, sq } from './kit.js';
import { S, room } from './state.js';
import { icon } from './species.js';
import { diff, edits, markdown } from './text.js';

const PAGE = 160;
export const talk = h('div.talk');
const list = h('div'), live = h('div'), waits = h('div');
let shown = null, nodes = new Map(), from = 0, stick = true;
talk.append(list, live, waits);
talk.onscroll = () => { stick = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60; $('.bar')?.classList.toggle('lined', talk.scrollTop > 8); };
const settle = () => { if (stick) talk.scrollTop = talk.scrollHeight; };
new ResizeObserver(settle).observe(talk);

const long = (text) => text.split('\n').length > 24;
function call(i) {
  if (i.tool === 'agent') return agent(i);
  const body = i.tool === 'edit' ? diff(edits(i.input.edits ?? [])) : i.tool === 'write' ? diff((i.input.content ?? '').split('\n').map((l) => `+ ${l}`).join('\n')) : null;
  const more = i.tool === 'bash' && i.input.command?.includes('\n') ? h('div.out', i.input.command) : null;
  const text = body ? (i.state === 'error' ? i.out : '') : i.out;
  const el = h(`details.call.item.${i.state}`, { open: i.state === 'error' || (body && i.state === 'ok' && !long(body.innerText || body.textContent) && body.childNodes.length <= 24) }, h('summary', h('b', i.tool.replace(/^mcp__(.+?)__/, '$1 ')), h('span.cut', { title: i.on }, i.on)));
  let drawn = false;
  const draw = () => { if (drawn || !el.open) return; drawn = true; el.append(...[more, body, text && h('div.out', text + (i.more ? '\n…' : ''))].filter(Boolean)); };
  el.ontoggle = draw; draw();
  if (!body && !text && !more) el.firstChild.onclick = (e) => e.preventDefault();
  return el;
}
function agent(i) {
  const who = i.input.who ?? 'little', r = room()?.meta?.agents?.findLast((a) => a.bird === who && i.input.task?.startsWith(a.task.slice(0, 900)));
  const works = i.state === 'run', name = S.settings && cap(who === 'adelie' ? 'adélie' : who);
  const now = works ? r?.now || 'Starting' : i.state === 'error' ? i.out || 'Failed' : [r && clock(r.ms), r?.out && `${count(r.out)} tokens`].filter(Boolean).join(', ') || 'Done';
  const text = h('div.grow', h('div.cut', name, h('span.dim', `  ${(i.input.task ?? '').split('\n')[0]}`)), h('div.dim.cut', now));
  const el = h(`div.agent.item.${i.state}`, raw(icon(who, 26)), text);
  if (i.state === 'ok' && i.out) { const open = h('button.link', { onclick() { const at = el.nextElementSibling; if (at?.classList.contains('report')) { at.remove(); open.textContent = 'Report'; } else { const r = markdown(i.out); r.classList.add('report', 'item'); r.style.paddingLeft = '40px'; el.after(r); open.textContent = 'Close'; } } }, 'Report'); el.append(open); }
  return el;
}
function draw(i, isLive) {
  switch (i.kind) {
    case 'you': return h('div.you.item', i.who && h('small', i.who), i.text, i.images ? h('div.dim', i.images === 1 ? '1 image' : `${i.images} images`) : null);
    case 'text': { const el = markdown(i.text); el.classList.add('item'); return el; }
    case 'thinking': return h('details.think.item', h('summary', isLive ? 'Thinking' : 'Thoughts'), h('div', i.text));
    case 'tool': return call(i);
    default: return h(`div.note.item${i.tone === 'error' ? '.error' : ''}`, h('span', i.text));
  }
}

export function showTalk() {
  const r = room(); shown = r?.id ?? null; nodes = new Map(); stick = true;
  const all = r ? [...r.items.values()] : [];
  from = Math.max(0, all.length - PAGE);
  fill(list);
  if (from) list.append(h('button.link.item.old', { onclick: earlier }, 'Earlier'));
  for (const i of all.slice(from)) { const el = draw(i); el.classList.add('old'); nodes.set(i.id, el); list.append(el); }
  showLive(); showWaits();
  talk.scrollTop = talk.scrollHeight;
}
function earlier() {
  const all = [...room().items.values()], to = from, high = talk.scrollHeight; from = Math.max(0, from - PAGE);
  const first = list.children[1];
  for (const i of all.slice(from, to)) { const el = draw(i); el.classList.add('old'); nodes.set(i.id, el); list.insertBefore(el, first); }
  if (!from) list.firstChild.remove();
  stick = false; talk.scrollTop += talk.scrollHeight - high;
}
export function addItems(id, items) {
  if (id !== shown) return;
  for (const i of items) {
    const el = draw(i), old = nodes.get(i.id);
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
      const el = draw(i, true); el.dataset.of = `${i.kind}${i.kind === 'tool' ? i.on.length + JSON.stringify(i.input).length : i.text.length}`;
      if (i.kind === 'thinking' && open) el.open = true;
      if (old) { el.classList.add('old'); old.replaceWith(el); } else live.append(el);
    });
    settle();
  });
}
/** Agents at work, and messages of others that wait for their turn. */
export function showWaits() {
  const m = room()?.meta;
  for (const i of room()?.items.values() ?? []) if (i.kind === 'tool' && i.tool === 'agent' && nodes.has(i.id)) { const old = nodes.get(i.id), el = agent(i); el.classList.add('old'); if (el.textContent === old.textContent) continue; old.replaceChildren(...el.childNodes); old.className = el.className; }
  fill(waits, [...(m?.queue ?? []).map((t) => ({ who: 'Next', text: t.replace(/^From [^\n]*:\n/, '') })), ...(m?.waits ?? [])].map((w) => h('div.note.item.old', sq('dim'), h('span.cut', `${w.who}  ${w.text}`))));
}
export const jump = () => { stick = true; settle(); };
