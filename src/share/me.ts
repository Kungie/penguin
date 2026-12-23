// Your own invite code. A friend enters it once and can then call you into a session; the call waits in your inbox until you answer.
// The code opens nothing here: whoever holds it can leave an invitation and learn your name, no more. Nothing listens before you make one, and nothing at Local.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createSocket, type Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { connect, createServer, type Server, type TLSSocket } from 'node:tls';
import { goodLevel, shown } from '../levels.ts';
import { get } from '../settings.ts';
import { HOME, state } from '../state.ts';
import { clean, proofOf, same, veil } from './host.ts';
import { addresses, CIPHERS, decode, encode, goodHosts, goodPort, line, newKey, type Invite } from './wire.ts';

export type Face = { name: string; bird: string; tone: string; level: number };
export type Call = Face & { title: string; code: string };
type Friend = Face & { id: string; key: string; port: number; hosts: string[] };
type Side = { called: (c: Call) => void; tell: () => void };

const FILE = join(HOME, 'me.json'), SIGN = 'waddle-me:', MOST = 40;
/** Where a Waddle asks its network who has a code. Only the code's number is said, never the key. */
export const ASK = Number(process.env.WADDLE_FIND) || 47231;
const NOT = 'Not at Local: nothing leaves this machine', FAR = 'Could not reach your friend. Waddle has to be open there, and you both need the same network or VPN.';
const face = (m: any): Face => ({ name: clean(m.name, 40).replace(/[\n:]/g, ' ').trim() || 'A friend', bird: clean(m.bird, 20) || 'little', tone: /^(?:cloud|mask|local|violet|rose)$/.test(m.tone) ? m.tone : 'ink', level: goodLevel(m.level) });
const mine = (): Face => ({ name: get('name'), bird: get('bird'), tone: get('tone'), level: shown(get('bird')) });

export class Me {
  #side: Side; #me?: { id: string; key: string; port: number }; #friends: Friend[] = []; #server?: Server; #ears?: Socket; #starting?: Promise<void>; #closed = false; #lately: number[] = [];

  constructor(side: Side) {
    this.#side = side;
    try {
      const f = JSON.parse(readFileSync(FILE, 'utf8')), key = (k: unknown) => typeof k === 'string' && Buffer.from(k, 'base64url').length === 32;
      if (f.me && typeof f.me.id === 'string' && key(f.me.key)) this.#me = { id: f.me.id, key: f.me.key, port: goodPort(f.me.port) ? f.me.port : 0 };
      this.#friends = (Array.isArray(f.friends) ? f.friends : []).filter((x: any) => typeof x.id === 'string' && key(x.key) && goodPort(x.port) && goodHosts(x.hosts)).map((x: any) => ({ ...face(x), id: x.id, key: x.key, port: x.port, hosts: x.hosts }));
    } catch { /* none yet */ }
  }
  #save() { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(FILE, JSON.stringify({ me: this.#me, friends: this.#friends }), { mode: 0o600 }); chmodSync(FILE, 0o600); }
  get #on() { return !this.#closed && !!this.#me && state.level !== 'Local'; }

  /** What the window may know. Your friends' keys never go there; your own code does, to be given away. */
  list() {
    const hosts = addresses();
    return { off: state.level === 'Local', code: this.#me?.port && this.#on ? SIGN + encode({ id: this.#me.id, key: Buffer.from(this.#me.key, 'base64url'), port: this.#me.port, hosts: hosts.length ? hosts : ['127.0.0.1'] }).slice('waddle:'.length) : '', friends: this.#friends.map(({ id, name, bird, tone, level }) => ({ id, name, bird, tone, level })) };
  }
  /** A new code. The one before is worth nothing from now on. */
  async renew() {
    if (state.level === 'Local') throw new Error(NOT);
    const { id, key } = newKey(); this.#stop(); this.#me = { id, key: key.toString('base64url'), port: this.#me?.port ?? 0 }; this.#save(); await this.sync(); this.#side.tell();
  }
  /** No code: nobody can call. */
  drop() { this.#me = undefined; this.#save(); this.#stop(); this.#side.tell(); }

  async sync() {
    if (!this.#on) return this.#stop();
    if (!this.#server) await (this.#starting ??= this.#start().finally(() => { this.#starting = undefined; }));
  }
  #stop() { this.#server?.close(); this.#server = undefined; this.#ears?.close(); this.#ears = undefined; }
  close() { this.#closed = true; this.#stop(); }
  async #start() {
    const at = (port: number) => new Promise<Server>((ok, no) => {
      const s = createServer({ ...CIPHERS, pskCallback: (_s: unknown, id: string) => (this.#on && id === this.#me!.id ? Buffer.from(this.#me!.key, 'base64url') : null) } as any, (socket) => { socket.on('error', () => {}); });
      s.on('tlsClientError', () => {}); s.on('secureConnection', (socket: any) => this.#greet(socket)); s.maxConnections = 20;
      s.once('error', no); s.listen(port, '0.0.0.0', () => ok(s));
    });
    const s = await at(this.#me!.port).catch(() => at(0));
    if (!this.#on || this.#server) return void s.close();
    this.#server = s;
    const port = (s.address() as any).port;
    if (port !== this.#me!.port) { this.#me!.port = port; this.#save(); }
    this.#listen();
  }
  /** Answers a friend on the same network whose code has an old address of this Mac. */
  #listen() {
    const ears = this.#ears = createSocket({ type: 'udp4', reuseAddr: true });
    let up = false; ears.on('listening', () => { up = true; });
    ears.on('error', () => { if (up) return; if (this.#ears === ears) this.#ears = undefined; try { ears.close(); } catch { /* closed */ } });
    ears.on('message', (m, from) => { if (this.#on && m.toString() === `waddle? ${this.#me!.id}`) ears.send(`waddle! ${this.#me!.id} ${this.#me!.port}`, from.port, from.address, () => {}); });
    ears.bind(ASK, () => ears.unref());
  }

  /** Being called. */
  #greet(socket: TLSSocket) {
    const timer = setTimeout(() => socket.destroy(), 8000), key = Buffer.from(this.#me!.key, 'base64url'); let done = false;
    const send = line(socket, (m) => {
      if (done || !this.#on || !same(proofOf(socket, key), m.proof)) return void socket.destroy();
      done = true;
      if (m.t === 'hello') { send({ t: 'here', ...mine() }); return void socket.end(); }
      if (m.t !== 'call' || typeof m.code !== 'string' || m.code.length > 4000) return void socket.destroy();
      try { decode(m.code); } catch { return void socket.destroy(); }
      // Someone who has the code cannot fill the inbox.
      this.#lately = this.#lately.filter((t) => Date.now() - t < 60_000);
      if (this.#lately.length >= 10) { send({ t: 'no', why: 'Too many invitations at once' }); return void socket.end(); }
      this.#lately.push(Date.now());
      this.#side.called({ ...face(m), title: clean(m.title, 80).replace(/\n/g, ' '), code: m.code });
      send({ t: 'here', ...mine() }); socket.end();
    });
    socket.on('close', () => clearTimeout(timer));
  }

  /** Keeps a friend's code, once the friend has answered to it. */
  async befriend(code: string) {
    if (state.level === 'Local') throw new Error(NOT);
    const text = code.trim();
    if (!text.startsWith(SIGN)) throw new Error('That is not a friend\'s code');
    const at = decode(text.slice(SIGN.length));
    if (at.id === this.#me?.id) throw new Error('That is your own code');
    if (this.#friends.length >= MOST) throw new Error('Forty friends are the most');
    const f: Friend = { name: '', bird: '', tone: '', level: 0, id: at.id, key: at.key.toString('base64url'), port: at.port, hosts: at.hosts };
    await this.#reach(f, { t: 'hello' });
    this.#friends = [f, ...this.#friends.filter((x) => x.id !== f.id)]; this.#save(); this.#side.tell();
  }
  nameOf(id: string) { return this.#friends.find((f) => f.id === id)?.name ?? ''; }
  forget(id: string) { this.#friends = this.#friends.filter((f) => f.id !== id); this.#save(); this.#side.tell(); }
  /** Calls a friend into a session. The title goes through the mask, as everything a friend sees. */
  async call(id: string, title: string, code: string) {
    if (state.level === 'Local') throw new Error(NOT);
    const f = this.#friends.find((x) => x.id === id); if (!f) throw new Error('No such friend');
    await this.#reach(f, { t: 'call', ...mine(), title: veil(title), code }); this.#save(); this.#side.tell();
    return f.name;
  }

  async #reach(f: Friend, message: object) {
    // The code's addresses can be old; a Mac on this network answers with where it is now.
    const found = await find(f.id); let why = '';
    for (const at of [...(found ? [found] : []), ...f.hosts.map((host) => ({ host, port: f.port }))]) {
      const m = await this.#dial({ id: f.id, key: Buffer.from(f.key, 'base64url'), port: at.port, hosts: [at.host] }, message).catch(() => undefined);
      if (!m) continue;
      if (m.t === 'no') { why = clean(m.why, 200); break; }
      if (m.t !== 'here') continue;
      Object.assign(f, face(m), { port: at.port, hosts: [...new Set([at.host, ...f.hosts])].slice(0, 12) }); return;
    }
    throw new Error(why || FAR);
  }
  #dial(at: Invite, message: object) {
    return new Promise<any>((ok, no) => {
      const socket = connect({ host: at.hosts[0], port: at.port, ...CIPHERS, rejectUnauthorized: false, checkServerIdentity: () => undefined, pskCallback: () => ({ psk: at.key, identity: at.id }) } as any);
      const timer = setTimeout(() => socket.destroy(), 4000);
      socket.on('error', () => {}); socket.on('close', () => { clearTimeout(timer); no(new Error('No answer')); });
      socket.on('secureConnect', () => { const send = line(socket, (m) => { ok(m); socket.end(); }); send({ ...message, proof: proofOf(socket, at.key) }); });
    });
  }
}

/** Every Mac on the networks this one is in. */
const around = () => ['127.0.0.1', '255.255.255.255', ...Object.values(networkInterfaces()).flat().filter((a) => a && !a.internal && a.family === 'IPv4').map((a) => { const m = a!.netmask.split('.').map(Number); return a!.address.split('.').map((n, i) => (Number(n) & m[i]!) | (~m[i]! & 255)).join('.'); })];
function find(id: string) {
  return new Promise<{ host: string; port: number } | undefined>((ok) => {
    const s = createSocket('udp4'); let over = false;
    const end = (at?: { host: string; port: number }) => { if (over) return; over = true; clearTimeout(timer); clearInterval(again); try { s.close(); } catch { /* closed */ } ok(at); };
    const timer = setTimeout(() => end(), 1200); let again: NodeJS.Timeout | undefined; // one word can get lost on the way, so it asks more than once
    s.on('error', () => {}); // one address that cannot be asked, a VPN's for example, does not end the search
    s.on('message', (m, from) => { const [word, who, port] = m.toString().split(' '); if (word === 'waddle!' && who === id && goodPort(Number(port))) end({ host: from.address, port: Number(port) }); });
    s.bind(0, () => { try { s.setBroadcast(true); } catch { /* only this Mac then */ } const ask = () => { for (const to of new Set(around())) s.send(`waddle? ${id}`, ASK, to, () => {}); }; ask(); again = setInterval(ask, 300); });
  });
}
