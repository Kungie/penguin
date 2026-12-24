// Sharing a room. Each invite is one person, one key and one right, and can be taken back.
// Friends see what you see with stand-ins in place of personal data. What they ask for runs here, with your yes.
// The model behind their message is theirs: the masked request goes to their Waddle, which asks with their account.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server, type TLSSocket } from 'node:tls';
import { createAssistantMessageEventStream, type AssistantMessageEventStream } from '@earendil-works/pi-ai';
import type { Room } from '../app/room.ts';
import { groupOf, setNews, speaker, type Turn } from '../features/together.ts';
import { short, type Item } from '../app/items.ts';
import { paidBy, vault, walk } from '../membrane/guard.ts';
import { goodLevel, shownYours } from '../levels.ts';
import { get } from '../settings.ts';
import { payerName } from '../usage.ts';
import { messageFrom, partFrom, plainName, tone } from './tidy.ts';
import { addresses, DOOR, encode, line, newKey, type Role } from './wire.ts';

type Guest = { id: string; key: Buffer; role: Role; room: Room; name: string; bird: string; tone: string; level: number; at: number; pays?: { provider: string; label: string }; send?: (m: object) => void; socket?: TLSSocket; typing: boolean; lately: number[]; code: string; /** A session of their own, from their first message on, and what they saw before it. */ lane?: Room; before?: Item[]; opening?: Promise<Room> };
export type Person = { id: string; name: string; bird: string; tone: string; level: number; role: Role | 'host'; here: boolean; typing: boolean; pays: string; code?: string; /** What their agent does now. */ doing?: string; lane?: string };
type Waiting = { guest?: Guest; text: string; images?: { data: string; mimeType: string }[] };

const guests = new Map<string, Guest>();
const waiting = new Map<string, Waiting[]>();
const asked = new Map<string, { guest: Guest; stream: AssistantMessageEventStream; model: any }>();
let server: Server | undefined, port = 0, nextRequest = 1;
let changed: (room: Room) => void = () => {};
export const onPeople = (f: typeof changed) => { changed = f; };

async function listen() {
  if (server) return;
  const s = createServer({ ...DOOR, pskCallback: (_socket: unknown, identity: string) => guests.get(identity)?.key ?? null } as any, (socket) => { socket.on('error', () => {}); });
  s.on('tlsClientError', () => {}); s.maxConnections = 60;
  s.on('secureConnection', (socket: any) => greet(socket));
  await new Promise<void>((ok, no) => { s.once('error', no); s.listen(Number(process.env.WADDLE_PORT) || 0, '0.0.0.0', ok); });
  port = (s.address() as any).port; server = s;
}
const inRoom = (room: Room) => [...guests.values()].filter((g) => g.room === room);
/** The friend whose own session this is. */
const ownerOf = (room: Room) => [...guests.values()].find((g) => g.lane === room);
export const shared = (room: Room) => inRoom(room).length > 0 || !!ownerOf(room);

// Friends who write work in a session of their own next to yours: same folder, same rights, their own context and their own account.
// What the others do reaches it as a few lines, made from what is there, without a model.
let openLane: (room: Room, name: string) => Promise<Room> = () => Promise.reject(new Error('Not ready'));
export const setLane = (f: typeof openLane) => { openLane = f; };
const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** The finished turns of a session, told in short. */
export function turnsOf(items: Iterable<Item>, who: string): Turn[] {
  const out: Turn[] = [];
  for (const i of items) {
    if (i.kind === 'you') out.push({ who: i.who ?? who, at: i.at, asked: cut(i.text, 200), files: [], said: '' });
    const t = out.at(-1); if (!t) continue;
    if (i.kind === 'text') t.said = cut(i.text, 280);
    if (i.kind === 'tool' && i.state === 'ok' && /^(?:edit|write)$/.test(i.tool)) { const f = i.on; if (f && !t.files.includes(f)) t.files.push(f); }
  }
  return out;
}
const told = new Map<string, Map<string, number>>();
setNews((id) => {
  const host = [...guests.values()].map((g) => g.room).find((r) => r.id === groupOf.get(id)); if (!host) return [];
  const mine = told.get(id) ?? new Map<string, number>(); told.set(id, mine); const out: Turn[] = [];
  for (const [r, who] of [[host, get('name')], ...inRoom(host).filter((g) => g.lane).map((g) => [g.lane!, g.name])] as [Room, string][]) {
    if (r.id === id) continue;
    // A turn that still runs is told when it is done. The first time only the last few count.
    const all = turnsOf(r.items.values(), who), done = r.busy ? all.slice(0, -1) : all, from = mine.get(r.id) ?? Math.max(0, done.length - 4);
    out.push(...done.slice(from)); mine.set(r.id, done.length);
  }
  return out.sort((a, b) => a.at - b.at);
});
const together = (room: Room) => get('share.context') === 'own' && inRoom(room).some((g) => g.role === 'editor');
async function laneOf(g: Guest, text: string): Promise<Room> {
  if (g.lane) return g.lane;
  return (g.opening ??= (async () => {
    const lane = await openLane(g.room, `${g.name}: ${short(text)}`);
    g.before = [...g.room.items.values(), { id: `own-${g.id}`, kind: 'note', text: 'From here on you work in a context of your own' }]; g.lane = lane;
    groupOf.set(lane.id, g.room.id); groupOf.set(g.room.id, g.room.id); speaker.set(lane.id, g.name); if (!speaker.has(g.room.id)) speaker.set(g.room.id, get('name'));
    show(g); changed(g.room); return lane;
  })().finally(() => { g.opening = undefined; }));
}
/** Everything a friend sees, from the start: your session, or theirs once they have one. */
function show(g: Guest) {
  const r = g.lane ?? g.room, meta = r.meta();
  g.send?.({ t: 'event', event: veil({ type: 'items', room: r.id, all: [...(g.before ?? []), ...r.items.values()], live: r.live }) });
  g.send?.({ t: 'event', event: veil({ type: 'meta', room: r.id, meta: { ...meta, ask: meta.ask ? { title: meta.ask.title } : null } }) });
}

export async function invite(room: Room, role: Role, name = '') {
  if (guests.size >= 20) throw new Error('Twenty invites are open already');
  await listen();
  const { id, key } = newKey(), hosts = addresses();
  if (!hosts.length) hosts.push('127.0.0.1');
  const guest: Guest = { id, key, role, room, name, bird: 'little', tone: 'ink', level: 0, at: Date.now(), typing: false, lately: [], code: encode({ id, key, port, hosts }) };
  guests.set(id, guest); changed(room);
  return guest.code;
}
export function revoke(id: string) {
  const g = guests.get(id);
  if (!g) return;
  guests.delete(id); g.send?.({ t: 'bye', why: 'The invite was taken back' }); g.socket?.end(); dropRequests(g);
  waiting.set(g.room.id, (waiting.get(g.room.id) ?? []).filter((w) => w.guest !== g));
  changed(g.room); if (g.lane) { paidBy(g.lane.id, undefined); payerName.delete(g.lane.id); told.delete(g.lane.id); groupOf.delete(g.lane.id); g.lane.touch(); }
  if (!inRoom(g.room).some((x) => x.lane)) { groupOf.delete(g.room.id); told.delete(g.room.id); }
  if (!guests.size) { server?.close(); server = undefined; }
}
export const revokeAll = (room?: Room) => { for (const g of [...guests.values()]) if (!room || g.room === room || g.lane === room) revoke(g.id); };
export function setRole(id: string, role: Role) { const g = guests.get(id); if (g) { g.role = role; g.send?.({ t: 'role', role }); changed(g.room); } }

const ownContext = (g: Guest) => !!g.lane || (get('share.context') === 'own' && g.role === 'editor');
export function people(room: Room, codes = true): Person[] {
  const list = inRoom(room);
  if (!list.length) return [];
  return [{ id: 'host', name: get('name'), bird: get('bird'), tone: get('tone'), level: shownYours(), role: 'host', here: true, typing: false, pays: '', ...(room.busy && { doing: room.meta().now }) }, ...list.map((g): Person => ({ id: g.id, name: g.name, bird: g.bird, tone: g.tone, level: g.level, role: g.role, here: !!g.send, typing: g.typing, pays: g.role === 'editor' && get('share.pays') === 'sender' ? g.pays?.label ?? '' : '', ...(g.lane?.busy && { doing: g.lane.meta().now }), ...(codes && { code: g.code, ...(g.lane && { lane: g.lane.id }) }) }))];
}

export const veil = (event: any) => (get<boolean>('share.real') ? event : walk(event, (t) => vault.mask(t)));
/** Passes a room's event on to its friends. */
export function pass(room: Room, event: any) {
  const own = ownerOf(room), list = (own ? [own] : inRoom(room).filter((g) => !g.lane)).filter((g) => g.send);
  if (!list.length) return;
  if (own && event.type === 'items' && event.all) event = { ...event, all: [...(own.before ?? []), ...event.all] };
  // The list of people goes to them on its own, without the invites: whoever has the invite of an editor is that editor.
  if (event.type === 'meta') { const { people: _, ...meta } = event.meta; event = { ...event, meta: { ...meta, ask: meta.ask ? { title: meta.ask.title } : null } }; }
  const out = veil(event);
  for (const g of list) g.send!({ t: 'event', event: out });
}
export function tellPeople(room: Room) { const list = people(room, false); for (const g of inRoom(room)) g.send?.({ t: 'people', people: list, own: ownContext(g) }); }

export const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').slice(0, max) : '');

function greet(socket: TLSSocket) {
  // TLS has checked the key. Node does not say which invite it was, so the first line names it and proves it for this connection.
  let guest: Guest | undefined;
  const timer = setTimeout(() => socket.destroy(), 8000);
  const send = line(socket, (m) => {
    if (!guest) {
      const g = m.t === 'hello' ? guests.get(m.id) : undefined;
      if (!g || !same(proofOf(socket, g.key), m.proof)) return void socket.destroy();
      clearTimeout(timer);
      g.socket?.destroy();
      guest = g; g.socket = socket; g.send = send;
      g.name = unique(g, plainName(m.name) || 'Guest'); g.bird = clean(m.bird, 20); g.level = goodLevel(m.level); g.tone = tone(m.tone); g.pays = pays(m.pays);
      send({ t: 'welcome', role: g.role, you: g.name });
      show(g);
      return changed(g.room);
    }
    if (guest.socket !== socket) return;
    hear(guest, m);
  });
  socket.on('close', () => { clearTimeout(timer); if (guest && guest.socket === socket) { guest.socket = guest.send = undefined; guest.typing = false; dropRequests(guest); changed(guest.room); } });
}
export const same = (a: string, b: unknown) => typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const pays = (p: any) => (p && typeof p.provider === 'string' ? { provider: clean(p.provider, 40), label: clean(p.label, 40) } : undefined);
function unique(g: Guest, name: string) { const taken = new Set([get('name'), ...inRoom(g.room).filter((x) => x !== g).map((x) => x.name)]); let n = name; for (let i = 2; taken.has(n); i++) n = `${name} ${i}`; return n; }

/** Ties the first line to this very connection and to the invite's key. */
export const proofOf = (socket: TLSSocket, key: Buffer) => createHmac('sha256', key).update(socket.exportKeyingMaterial(32, 'EXPERIMENTAL penguin', Buffer.alloc(0))).digest('base64url');

/** More than a person can say. The parts of an answer come faster and do not count. */
const FLOOD = 120, AHEAD = 5;
function hear(g: Guest, m: any) {
  if (!/^(?:part|end|fail)$/.test(m.t)) { const now = Date.now(); g.lately = [...g.lately.filter((t) => now - t < 10_000), now]; if (g.lately.length > FLOOD) return void g.socket?.destroy(); }
  switch (m.t) {
    case 'typing': g.typing = m.on === true && g.role === 'editor'; return changed(g.room);
    case 'pays': g.pays = pays(m.pays); return changed(g.room);
    case 'send': {
      if (g.role !== 'editor') return g.send?.({ t: 'notice', text: 'You are a viewer in this session' });
      const text = clean(m.text, 100_000).trim();
      if (!text) return;
      if (text.startsWith('/')) return g.send?.({ t: 'notice', text: 'Commands belong to the host' });
      g.typing = false;
      return void say(g.room, text, { guest: g }).catch((e) => g.send?.({ t: 'notice', text: e.message, tone: 'error' }));
    }
    case 'stop': if (g.role === 'editor' && (g.lane || speaker.get(g.room.id) === g.name)) void (g.lane ?? g.room).stop(); return;
    case 'part': case 'end': case 'fail': {
      const r = asked.get(m.request);
      if (!r || r.guest !== g) return;
      if (m.t === 'part') { const part = partFrom(m.event); if (part) r.stream.push(part); return; }
      asked.delete(m.request);
      const message = m.t === 'end' ? messageFrom(m.message) : undefined; if (message) return r.stream.end(message);
      return fail(r, clean(m.text, 2000) || 'The friend\'s Waddle could not ask its model');
    }
  }
}
function fail(r: { stream: AssistantMessageEventStream; model: any }, text: string) {
  const error: any = { role: 'assistant', content: [], api: 'openai-completions', provider: r.model.provider, model: r.model.label, usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: 'error', errorMessage: text, timestamp: Date.now() };
  r.stream.push({ type: 'error', reason: 'error', error }); r.stream.end(error);
}
function dropRequests(g: Guest) { for (const [id, r] of asked) if (r.guest === g) { asked.delete(id); fail(r, `${g.name} left, limit reached`); } }

function payer(g: Guest) {
  return { who: g.name, pay(context: any, options: any) {
    const stream = createAssistantMessageEventStream(), request = `r${nextRequest++}`, model = g.pays!;
    asked.set(request, { guest: g, stream, model });
    options.signal?.addEventListener('abort', () => { const r = asked.get(request); if (r) { asked.delete(request); g.send?.({ t: 'forget', request }); fail(r, 'Stopped'); } }, { once: true });
    if (!g.send) { const r = asked.get(request)!; asked.delete(request); queueMicrotask(() => fail(r, `${g.name} left, limit reached`)); }
    else g.send({ t: 'ask', request, context, options: { reasoning: options.reasoning, maxTokens: options.maxTokens, ...(options.webSearch && { search: true }) } });
    return { stream, host: `${g.name}'s Waddle`, provider: model.provider, model: model.label };
  } };
}

/** Takes a message from you or a friend. Another person's message waits until the current run is over. */
export async function say(room: Room, text: string, from: { guest?: Guest; images?: { data: string; mimeType: string }[] } = {}): Promise<void> {
  const owner = ownerOf(room); if (owner && room.busy) throw new Error(`${owner.name} is at work here. Wait until the agent is done`);
  if (owner) { paidBy(room.id, undefined); payerName.delete(room.id); return room.send(text, { who: get('name'), images: from.images }); }
  // Your other Macs are you: only friends make it a session of several people.
  if (!inRoom(room).length) {
    if (!room.busy) { paidBy(room.id, undefined); payerName.delete(room.id); if (speaker.has(room.id)) speaker.set(room.id, get('name')); }
    return room.send(text, { images: from.images });
  }
  const who = from.guest ? from.guest.name : get('name');
  if (from.guest && (from.guest.lane || together(room))) {
    const g = from.guest, theirs = get('share.pays') === 'sender'; if (theirs && !g.pays) throw new Error('Choose a model of your own first: your messages run on your account');
    const lane = await laneOf(g, text); if (!lane.busy) { paidBy(lane.id, theirs ? payer(g) : undefined); theirs ? payerName.set(lane.id, g.name) : payerName.delete(lane.id); speaker.set(lane.id, g.name); }
    return lane.send(text, { images: from.images });
  }
  // In a group every session has one writer, so nobody waits for anybody.
  if (groupOf.has(room.id)) { if (!room.busy) { paidBy(room.id, undefined); payerName.delete(room.id); speaker.set(room.id, who); } return room.send(text, { images: from.images }); }
  if (room.busy && speaker.get(room.id) !== who) { if (from.guest && (waiting.get(room.id) ?? []).filter((w) => w.guest === from.guest).length >= AHEAD) throw new Error('Five messages of yours wait already'); waiting.set(room.id, [...(waiting.get(room.id) ?? []), { guest: from.guest, text, images: from.images }]); from.guest?.send?.({ t: 'notice', text: 'Your message is next' }); return; }
  const g = from.guest;
  if (!room.busy) {
    const theirs = g && get('share.pays') === 'sender';
    if (theirs && !g.pays) throw new Error('Choose a model of your own first: your messages run on your account');
    paidBy(room.id, theirs ? payer(g) : undefined);
    theirs ? payerName.set(room.id, g.name) : payerName.delete(room.id);
  }
  await room.send(text, { who, images: from.images });
}
/** Call when a room has nothing to do. */
export function nextWaiting(room: Room) {
  const list = waiting.get(room.id), next = list?.shift();
  if (!next) return;
  if (next.guest && !guests.has(next.guest.id)) return nextWaiting(room);
  void say(room, next.text, { guest: next.guest, images: next.images }).catch((e) => next.guest?.send?.({ t: 'notice', text: e.message, tone: 'error' }));
}
export const waits = (room: Room) => (waiting.get(room.id) ?? []).map((w) => ({ who: w.guest ? w.guest.name : get('name'), text: w.text.slice(0, 120) }));
