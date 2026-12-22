// Your own Macs. Two of them that know each other see each other's sessions and can write in them.
// A code pairs them once: the first Mac to use it gets a lasting key over the encrypted line, and the code is worth nothing after that.
// A session opened from afar is an ordinary invite, so it follows the rules in host.ts. At Local nothing here listens or calls.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { connect, createServer, type Server, type TLSSocket } from 'node:tls';
import type { Room } from '../app/room.ts';
import { HOME, state } from '../state.ts';
import { clean, inviteMac, proofOf, revokeMac, same, veil } from './host.ts';
import { addresses, CIPHERS, decode, encode, goodHosts, goodPort, line, newKey } from './wire.ts';

export type Far = { id: string; title: string; folder: string; at: number; now: '' | 'busy' | 'asks' };
/** `half`: it reaches this Mac, but this Mac does not reach it. */
export type Mac = { id: string; name: string; here: boolean; half: boolean; sessions: Far[] };
type Kept = { id: string; key: string; name: string; port: number; hosts: string[] };
type Out = { socket: TLSSocket; send: (m: object) => void; list: Far[]; waits: Map<number, { ok: (code: string) => void; no: (e: Error) => void }> };
type Side = { sessions: () => Promise<Far[]>; open: (id: string) => Promise<Room>; tell: () => void; gone: (id: string) => void };

const FILE = join(HOME, 'devices.json'), SIGN = 'penguin-mac:', WAIT = 10 * 60_000, MOST = 8, SHOWN = 40;
const said = (h: unknown) => (goodHosts(h) ? h : undefined);

export class Devices {
  readonly name = clean(hostname().replace(/\.(?:local|lan|home)$/i, '').replace(/-/g, ' '), 40).trim() || 'Mac';
  #side: Side; #kept: Kept[] = []; #port = 0; #server?: Server; #starting?: Promise<void>; #timer?: NodeJS.Timeout; #late?: NodeJS.Timeout; #closed = false; #pairing = false;
  #code?: { id: string; key: Buffer; until: number; text: string };
  #in = new Map<string, { socket: TLSSocket; send: (m: object) => void; last: string }>(); #out = new Map<string, Out>(); #calling = new Set<string>(); #soon?: NodeJS.Timeout; #n = 0;

  constructor(side: Side) {
    this.#side = side;
    try {
      const f = JSON.parse(readFileSync(FILE, 'utf8'));
      this.#port = goodPort(f.port) ? f.port : 0;
      this.#kept = f.macs.filter((m: any) => typeof m.id === 'string' && Buffer.from(m.key, 'base64url').length === 32 && goodPort(m.port) && goodHosts(m.hosts)).map((m: any) => ({ id: m.id, key: m.key, name: clean(m.name, 40) || 'Mac', port: m.port, hosts: m.hosts }));
    } catch { /* none yet */ }
  }
  #save() { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(FILE, JSON.stringify({ port: this.#port, macs: this.#kept }), { mode: 0o600 }); chmodSync(FILE, 0o600); }
  get #on() { return !this.#closed && state.level !== 'Local' && (this.#kept.length > 0 || !!this.#code || this.#pairing); }

  /** What the window may know. Keys never go there. */
  list(): { name: string; off: boolean; macs: Mac[] } {
    return { name: this.name, off: state.level === 'Local', macs: this.#kept.map((m) => ({ id: m.id, name: m.name, here: this.#out.has(m.id), half: !this.#out.has(m.id) && this.#in.has(m.id), sessions: this.#out.get(m.id)?.list ?? [] })) };
  }

  /** Listens and calls while there is a Mac to talk to, and stops when there is none or the level is Local. */
  async sync() {
    if (!this.#on) return this.#stop();
    await this.#listen();
    this.#timer ??= setInterval(() => this.#callAll(), 60_000).unref();
    this.#callAll();
  }
  #stop() {
    clearInterval(this.#timer); clearTimeout(this.#soon); clearTimeout(this.#late); this.#timer = this.#soon = this.#code = undefined;
    this.#server?.close(); this.#server = undefined;
    for (const c of [...this.#in.values(), ...this.#out.values()]) c.socket.destroy();
    for (const m of this.#kept) revokeMac(m.id);
  }
  close() { this.#closed = true; this.#stop(); }

  #listen() {
    if (this.#server) return;
    return (this.#starting ??= this.#start().finally(() => { this.#starting = undefined; }));
  }
  async #start() {
    const at = (port: number) => new Promise<Server>((ok, no) => {
      const s = createServer({ ...CIPHERS, pskCallback: (_s: unknown, id: string) => this.#keyOf(id) ?? null } as any, (socket) => { socket.on('error', () => {}); });
      s.on('tlsClientError', () => {}); s.on('secureConnection', (socket: any) => this.#greet(socket));
      s.once('error', no); s.listen(port, '0.0.0.0', () => ok(s));
    });
    // The same port every time, so that the other Mac finds this one again. If it is taken, this Mac calls and says the new one.
    const s = await at(this.#port).catch(() => at(0));
    if (!this.#on) return void s.close();
    this.#server = s;
    const port = (s.address() as any).port;
    if (port !== this.#port) { this.#port = port; this.#save(); }
  }
  #keyOf(id: string) {
    if (this.#code?.id === id) { if (Date.now() < this.#code.until) return this.#code.key; this.#code = undefined; }
    const m = this.#kept.find((x) => x.id === id);
    return m && Buffer.from(m.key, 'base64url');
  }
  #hosts() { const h = addresses(); return h.length ? h : ['127.0.0.1']; }

  /** A code for one Mac, good for ten minutes and one use. */
  async code() {
    if (state.level === 'Local') throw new Error('Not at Local: nothing leaves this machine');
    if (this.#kept.length >= MOST) throw new Error('Eight Macs are the most');
    const { id, key } = newKey();
    this.#code = { id, key, until: Date.now() + WAIT, text: '' };
    clearTimeout(this.#late); this.#late = setTimeout(() => { this.#code = undefined; void this.sync(); }, WAIT).unref();
    await this.sync();
    if (this.#code?.id !== id) throw new Error('Try again');
    return (this.#code.text = SIGN + encode({ id, key, port: this.#port, hosts: this.#hosts() }).slice('penguin:'.length));
  }
  /** Uses a code from another Mac. */
  async pair(code: string) {
    if (state.level === 'Local') throw new Error('Not at Local: nothing leaves this machine');
    if (this.#kept.length >= MOST) throw new Error('Eight Macs are the most');
    const text = code.trim();
    if (!text.startsWith(SIGN)) throw new Error('That is not a code for a Mac');
    if (text === this.#code?.text) throw new Error('Enter this code on the other Mac');
    const at = decode(text.slice(SIGN.length));
    // This Mac listens first: the other one has to know where to call.
    this.#pairing = true;
    try {
      await this.sync();
      for (const host of at.hosts) if (await this.#pairAt(host, at).catch(() => false)) return this.#side.tell();
    } finally { this.#pairing = false; void this.sync(); }
    throw new Error('Could not reach that Mac, or the code was used. Both need the same network or VPN.');
  }
  #pairAt(host: string, at: { id: string; key: Buffer; port: number; hosts: string[] }) {
    return new Promise<true>((ok, no) => {
      this.#dial(host, at.port, at.id, at.key, (socket, send, m) => {
        if (m.t !== 'paired' || typeof m.id !== 'string' || !/^[\w-]{12}$/.test(m.id) || typeof m.key !== 'string' || Buffer.from(m.key, 'base64url').length !== 32) return void socket.destroy();
        this.#kept.push({ id: m.id, key: m.key, name: clean(m.name, 40) || 'Mac', port: at.port, hosts: at.hosts }); this.#save();
        send({ t: 'kept' }); socket.end(); ok(true);
      }, () => no(new Error('No answer')));
    });
  }

  remove(id: string) {
    const at = this.#kept.findIndex((m) => m.id === id);
    if (at < 0) return;
    this.#kept.splice(at, 1); this.#save();
    // The other Mac forgets this one too, if it is there to hear it.
    for (const c of [this.#in.get(id), this.#out.get(id)]) { c?.send({ t: 'bye' }); c?.socket.end(); }
    this.#in.delete(id); this.#drop(id); revokeMac(id); this.#side.gone(id); this.#side.tell();
    void this.sync();
  }
  #forgotten(id: string) { if (this.#kept.some((m) => m.id === id)) this.remove(id); }

  // Calling the others.
  #callAll() { for (const m of this.#kept) void this.#call(m); }
  async #call(m: Kept) {
    if (this.#out.has(m.id) || this.#calling.has(m.id)) return;
    this.#calling.add(m.id);
    try { for (const host of [...m.hosts]) if (this.#on && this.#kept.includes(m) && await this.#callAt(m, host)) break; } finally { this.#calling.delete(m.id); }
  }
  #callAt(m: Kept, host: string) {
    return new Promise<boolean>((done) => {
      this.#dial(host, m.port, m.id, Buffer.from(m.key, 'base64url'), (socket, send, msg) => {
        const out = this.#out.get(m.id);
        if (out?.socket !== socket) {
          if (msg.t !== 'welcome' || out || !this.#kept.includes(m)) return void socket.destroy();
          this.#out.set(m.id, { socket, send, list: [], waits: new Map() }); this.#know(m, msg); this.#side.tell(); return done(true);
        }
        if (msg.t === 'sessions') { out.list = far(msg.list); return this.#side.tell(); }
        if (msg.t === 'bye') return this.#forgotten(m.id);
        if (msg.t === 'code') { const w = out.waits.get(msg.n); out.waits.delete(msg.n); if (typeof msg.code === 'string') w?.ok(msg.code); else w?.no(new Error(clean(msg.why, 200) || 'That Mac could not open it')); }
      }, (socket) => { if (this.#out.get(m.id)?.socket === socket) { this.#drop(m.id); this.#side.tell(); } done(false); });
    });
  }
  #drop(id: string) { const o = this.#out.get(id); this.#out.delete(id); for (const w of o?.waits.values() ?? []) w.no(new Error('That Mac is gone')); }
  #dial(host: string, port: number, id: string, key: Buffer, on: (socket: TLSSocket, send: (m: object) => void, m: any) => void, gone: (socket: TLSSocket) => void) {
    // Only who holds the key can finish this handshake, on both ends.
    const socket = connect({ host, port, ...CIPHERS, rejectUnauthorized: false, checkServerIdentity: () => undefined, pskCallback: () => ({ psk: key, identity: id }) } as any);
    let heard = false;
    const timer = setTimeout(() => { if (!heard) socket.destroy(); }, 4000);
    socket.on('error', () => {}); socket.on('close', () => { clearTimeout(timer); gone(socket); });
    socket.on('secureConnect', () => {
      const send = line(socket, (m) => { heard = true; on(socket, send, m); });
      send({ t: 'hello', id, proof: proofOf(socket, key), name: this.name, port: this.#port, hosts: this.#hosts() });
    });
  }
  #know(m: Kept, said1: any) {
    const next = { name: clean(said1.name, 40).trim() || m.name, port: goodPort(said1.port) ? said1.port : m.port, hosts: said(said1.hosts) ?? m.hosts };
    if (JSON.stringify(next) === JSON.stringify({ name: m.name, port: m.port, hosts: m.hosts })) return;
    Object.assign(m, next); this.#save();
  }
  /** Asks a Mac to open one of its sessions, and gets an invite to it. */
  open(id: string, session: string) {
    const out = this.#out.get(id);
    if (!out) throw new Error('That Mac is not there');
    const n = ++this.#n;
    return new Promise<string>((ok, no) => {
      const timer = setTimeout(() => { out.waits.delete(n); no(new Error('That Mac did not answer')); }, 20_000);
      out.waits.set(n, { ok: (c) => { clearTimeout(timer); ok(c); }, no: (e) => { clearTimeout(timer); no(e); } });
      out.send({ t: 'open', n, session });
    });
  }

  // Being called.
  #greet(socket: TLSSocket) {
    let mac: Kept | undefined, pairing: Kept | undefined;
    const timer = setTimeout(() => socket.destroy(), 8000);
    const send = line(socket, (m) => {
      if (pairing) {
        if (m.t !== 'kept') return void socket.destroy();
        clearTimeout(timer); this.#kept.push(pairing); this.#save(); pairing = undefined; socket.end(); this.#side.tell(); return void this.sync();
      }
      if (!mac) {
        const key = m.t === 'hello' && typeof m.id === 'string' ? this.#keyOf(m.id) : undefined;
        if (!key || !same(proofOf(socket, key), m.proof)) return void socket.destroy();
        const hosts = said(m.hosts);
        if (this.#code?.id === m.id) {
          this.#code = undefined;
          if (!hosts || !goodPort(m.port)) return void socket.destroy();
          const fresh = newKey(); pairing = { id: fresh.id, key: fresh.key.toString('base64url'), name: clean(m.name, 40).trim() || 'Mac', port: m.port, hosts };
          return send({ t: 'paired', id: pairing.id, key: pairing.key, name: this.name });
        }
        mac = this.#kept.find((x) => x.id === m.id);
        if (!mac) return void socket.destroy();
        clearTimeout(timer);
        const old = this.#in.get(mac.id); this.#in.set(mac.id, { socket, send, last: '' }); old?.socket.destroy();
        this.#know(mac, m); send({ t: 'welcome', name: this.name, port: this.#port, hosts: this.#hosts() });
        this.#side.tell(); void this.#show(); return void this.#call(mac);
      }
      if (this.#in.get(mac.id)?.socket !== socket) return;
      if (m.t === 'bye') return this.#forgotten(mac.id);
      if (m.t === 'open' && Number.isInteger(m.n)) void this.#invite(mac, clean(m.session, 80)).then((code) => send({ t: 'code', n: m.n, code }), (e) => send({ t: 'code', n: m.n, why: e instanceof Error ? e.message : String(e) }));
    });
    socket.on('close', () => { clearTimeout(timer); if (mac && this.#in.get(mac.id)?.socket === socket) { this.#in.delete(mac.id); this.#side.tell(); } });
  }
  async #invite(mac: Kept, session: string) {
    const room = await this.#side.open(session);
    if (!this.#on || !this.#kept.includes(mac)) throw new Error('Not allowed');
    return inviteMac(room, { id: mac.id, name: mac.name });
  }
  /** The other Macs hear of new sessions and of what each one is doing, at most once a second. */
  touch() { if (this.#in.size) this.#soon ??= setTimeout(() => { this.#soon = undefined; void this.#show(); }, 1000).unref(); }
  async #show() {
    const list = (await this.#side.sessions().catch(() => [])).slice(0, SHOWN).map((s) => ({ ...s, title: veil(s.title), folder: veil(s.folder) })), text = JSON.stringify(list);
    for (const c of this.#in.values()) if (c.last !== text) { c.last = text; c.send({ t: 'sessions', list }); }
  }
}
const far = (l: unknown): Far[] => (Array.isArray(l) ? l : []).slice(0, SHOWN).filter((s) => s && typeof s.id === 'string').map((s) => ({ id: clean(s.id, 80), title: clean(s.title, 80), folder: clean(s.folder, 80), at: Number(s.at) || 0, now: s.now === 'busy' || s.now === 'asks' ? s.now : '' }));
