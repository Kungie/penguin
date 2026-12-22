// Sharing a room. Each invite is one person, one key and one right, and can be taken back.
// Friends see what you see with stand-ins in place of personal data. What they ask for runs here, with your yes.
// The model behind their message is theirs: the masked request goes to their Penguin, which asks with their account.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server, type TLSSocket } from 'node:tls';
import { createAssistantMessageEventStream, type AssistantMessageEventStream } from '@earendil-works/pi-ai';
import type { Room } from '../app/room.ts';
import { speaker } from '../features/together.ts';
import { paidBy, vault, walk } from '../membrane/guard.ts';
import { get } from '../settings.ts';
import { payerName } from '../usage.ts';
import { addresses, CIPHERS, encode, line, newKey, type Role } from './wire.ts';

type Guest = { id: string; key: Buffer; role: Role; room: Room; name: string; bird: string; tone: string; at: number; pays?: { provider: string; label: string }; send?: (m: object) => void; socket?: TLSSocket; typing: boolean; code: string; mac?: string; away?: NodeJS.Timeout };
export type Person = { id: string; name: string; bird: string; tone: string; role: Role | 'host'; here: boolean; typing: boolean; pays: string; code?: string };
type Waiting = { guest?: Guest; text: string; images?: { data: string; mimeType: string }[] };

const guests = new Map<string, Guest>();
const waiting = new Map<string, Waiting[]>();
const asked = new Map<string, { guest: Guest; stream: AssistantMessageEventStream; model: any }>();
let server: Server | undefined, port = 0, nextRequest = 1;
let changed: (room: Room) => void = () => {};
export const onPeople = (f: typeof changed) => { changed = f; };

async function listen() {
  if (server) return;
  const s = createServer({ ...CIPHERS, pskCallback: (_socket: unknown, identity: string) => guests.get(identity)?.key ?? null } as any, (socket) => { socket.on('error', () => {}); });
  s.on('tlsClientError', () => {});
  s.on('secureConnection', (socket: any) => greet(socket));
  await new Promise<void>((ok, no) => { s.once('error', no); s.listen(Number(process.env.PENGUIN_PORT) || 0, '0.0.0.0', ok); });
  port = (s.address() as any).port; server = s;
}
const inRoom = (room: Room) => [...guests.values()].filter((g) => g.room === room);
export const shared = (room: Room) => inRoom(room).length > 0;

export async function invite(room: Room, role: Role, mac?: { id: string; name: string }) {
  if (guests.size >= 20) throw new Error('Twenty invites are open already');
  await listen();
  const { id, key } = newKey(), hosts = addresses();
  if (!hosts.length) hosts.push('127.0.0.1');
  const guest: Guest = { id, key, role, room, name: mac?.name ?? '', mac: mac?.id, bird: 'little', tone: 'ink', at: Date.now(), typing: false, code: encode({ id, key, port, hosts }) };
  guests.set(id, guest); changed(room);
  return guest.code;
}
/** One of your own Macs: it writes as you, on this Mac's accounts. It gets the same invite when it comes back. */
export async function inviteMac(room: Room, mac: { id: string; name: string }) {
  const g = inRoom(room).find((x) => x.mac === mac.id);
  if (g) { leftAlone(g); return g.code; }
  const code = await invite(room, 'editor', mac);
  leftAlone([...guests.values()].find((x) => x.code === code)!);
  return code;
}
/** An invite of a Mac that is not there ends by itself. */
function leftAlone(g: Guest) { clearTimeout(g.away); g.away = g.mac && !g.send ? setTimeout(() => { if (!g.send) revoke(g.id); }, 120_000).unref() : undefined; }
export function revokeMac(mac: string) { for (const g of [...guests.values()]) if (g.mac === mac) revoke(g.id); }
export function revoke(id: string) {
  const g = guests.get(id);
  if (!g) return;
  clearTimeout(g.away); guests.delete(id); g.send?.({ t: 'bye', why: 'The invite was taken back' }); g.socket?.end(); dropRequests(g);
  waiting.set(g.room.id, (waiting.get(g.room.id) ?? []).filter((w) => w.guest !== g));
  changed(g.room);
  if (!guests.size) { server?.close(); server = undefined; }
}
export const revokeAll = (room?: Room) => { for (const g of [...guests.values()]) if (!room || g.room === room) revoke(g.id); };
export function setRole(id: string, role: Role) { const g = guests.get(id); if (g) { g.role = role; g.send?.({ t: 'role', role }); changed(g.room); } }

export function people(room: Room, codes = true): Person[] {
  const list = inRoom(room);
  if (!list.length) return [];
  return [{ id: 'host', name: get('name'), bird: get('bird'), tone: get('tone'), role: 'host', here: true, typing: false, pays: '' }, ...list.map((g): Person => ({ id: g.id, name: g.name, bird: g.bird, tone: g.tone, role: g.role, here: !!g.send, typing: g.typing, pays: !g.mac && g.role === 'editor' && get('share.pays') === 'sender' ? g.pays?.label ?? '' : '', ...(codes && !g.mac && { code: g.code }) }))];
}

export const veil = (event: any) => (get<boolean>('share.real') ? event : walk(event, (t) => vault.mask(t)));
/** Passes a room's event on to its friends. */
export function pass(room: Room, event: any) {
  const list = inRoom(room).filter((g) => g.send);
  if (!list.length) return;
  if (event.type === 'meta') event = { ...event, meta: { ...event.meta, ask: event.meta.ask ? { title: event.meta.ask.title } : null } };
  const out = veil(event);
  for (const g of list) g.send!({ t: 'event', event: out });
}
export function tellPeople(room: Room) { const list = people(room, false); for (const g of inRoom(room)) g.send?.({ t: 'people', people: list }); }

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
      leftAlone(g); if (!g.mac) g.name = unique(g, clean(m.name, 40).replace(/[\n:]/g, ' ').trim() || 'Guest'); g.bird = clean(m.bird, 20); g.tone = /^(?:cloud|mask|local|violet|rose)$/.test(m.tone) ? m.tone : 'ink'; g.pays = g.mac ? undefined : pays(m.pays);
      send({ t: 'welcome', role: g.role, you: g.name });
      send({ t: 'event', event: veil({ type: 'items', room: g.room.id, all: [...g.room.items.values()], live: g.room.live }) });
      const meta = g.room.meta();
      send({ t: 'event', event: veil({ type: 'meta', room: g.room.id, meta: { ...meta, ask: meta.ask ? { title: meta.ask.title } : null } }) });
      return changed(g.room);
    }
    if (guest.socket !== socket) return;
    hear(guest, m);
  });
  socket.on('close', () => { clearTimeout(timer); if (guest && guest.socket === socket) { guest.socket = guest.send = undefined; guest.typing = false; dropRequests(guest); if (guests.has(guest.id)) leftAlone(guest); changed(guest.room); } });
}
export const same = (a: string, b: unknown) => typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const pays = (p: any) => (p && typeof p.provider === 'string' ? { provider: clean(p.provider, 40), label: clean(p.label, 40) } : undefined);
function unique(g: Guest, name: string) { const taken = new Set([get('name'), ...inRoom(g.room).filter((x) => x !== g).map((x) => x.name)]); let n = name; for (let i = 2; taken.has(n); i++) n = `${name} ${i}`; return n; }

/** Ties the first line to this very connection and to the invite's key. */
export const proofOf = (socket: TLSSocket, key: Buffer) => createHmac('sha256', key).update(socket.exportKeyingMaterial(32, 'EXPERIMENTAL penguin', Buffer.alloc(0))).digest('base64url');

function hear(g: Guest, m: any) {
  switch (m.t) {
    case 'typing': g.typing = m.on === true && g.role === 'editor'; return changed(g.room);
    case 'pays': if (g.mac) return; g.pays = pays(m.pays); return changed(g.room);
    case 'send': {
      if (g.role !== 'editor') return g.send?.({ t: 'notice', text: 'You are a viewer in this session' });
      const text = clean(m.text, 100_000).trim();
      if (!text) return;
      if (text.startsWith('/')) return g.send?.({ t: 'notice', text: 'Commands belong to the host' });
      g.typing = false;
      return void say(g.room, text, { guest: g }).catch((e) => g.send?.({ t: 'notice', text: e.message, tone: 'error' }));
    }
    case 'stop': if (g.role === 'editor' && (g.mac || speaker.get(g.room.id) === g.name)) void g.room.stop(); return;
    case 'part': case 'end': case 'fail': {
      const r = asked.get(m.request);
      if (!r || r.guest !== g) return;
      if (m.t === 'part') { if (m.event?.type) r.stream.push(m.event); return; }
      asked.delete(m.request);
      if (m.t === 'end') return r.stream.end(m.message);
      return fail(r, clean(m.text, 2000) || 'The friend\'s Penguin could not ask its model');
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
    else g.send({ t: 'ask', request, context, options: { reasoning: options.reasoning, maxTokens: options.maxTokens } });
    return { stream, host: `${g.name}'s Penguin`, provider: model.provider, model: model.label };
  } };
}

/** Takes a message from you or a friend. Another person's message waits until the current run is over. */
export async function say(room: Room, text: string, from: { guest?: Guest; images?: { data: string; mimeType: string }[] } = {}): Promise<void> {
  // Your other Macs are you: only friends make it a session of several people.
  if (!inRoom(room).some((g) => !g.mac)) {
    if (!room.busy) { paidBy(room.id, undefined); payerName.delete(room.id); if (speaker.has(room.id)) speaker.set(room.id, get('name')); }
    return room.send(text, { images: from.images });
  }
  const who = from.guest && !from.guest.mac ? from.guest.name : get('name');
  if (room.busy && speaker.get(room.id) !== who) { waiting.set(room.id, [...(waiting.get(room.id) ?? []), { guest: from.guest, text, images: from.images }]); from.guest?.send?.({ t: 'notice', text: 'Your message is next' }); return; }
  const g = from.guest;
  if (!room.busy) {
    const theirs = g && !g.mac && get('share.pays') === 'sender';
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
export const waits = (room: Room) => (waiting.get(room.id) ?? []).map((w) => ({ who: w.guest && !w.guest.mac ? w.guest.name : get('name'), text: w.text.slice(0, 120) }));
