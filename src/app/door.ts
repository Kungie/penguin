// The way in for `waddle do …`: a second key that opens a few calls and no more.
// It cannot answer a question, change a mode or a setting, sign in or read files. Sessions it starts ask before they act.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOME, state } from '../state.ts';
import type { Room } from './room.ts';
import type { Schedule } from './schedule.ts';

const FILE = join(HOME, 'door.json'), BIN = join(HOME, 'bin');
/** So many sessions started from outside may work at one time. An agent that starts agents stops here. */
const MOST = 6;

/** Everything Waddle starts finds the command. */
export function onPath() { const p = process.env.PATH ?? ''; if (!p.split(delimiter).includes(BIN)) process.env.PATH = BIN + delimiter + p; }

type Inside = {
  rooms: Map<string, Room>; schedule: Schedule; send: (event: object) => void;
  list: () => Promise<{ id: string; title: string; cwd: string; at: number }[]>;
  tell: (r: Room) => void; open: (id: string) => Promise<Room>; start: (cwd: string) => Promise<Room>; dir: (cwd: unknown) => string;
};

export class Door {
  #token = randomBytes(24).toString('base64url'); #in: Inside; #made = new Set<string>();
  constructor(inside: Inside) { this.#in = inside; }

  /** Written only while Waddle runs, readable only by you. */
  opened(url: string) {
    mkdirSync(BIN, { recursive: true, mode: 0o700 });
    writeFileSync(FILE, JSON.stringify({ url, token: this.#token }), { mode: 0o600 });
    const q = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
    writeFileSync(join(BIN, 'waddle'), `#!/bin/sh\nexec ${q(process.execPath)} ${q(fileURLToPath(new URL('../../bin/waddle.mjs', import.meta.url)))} "$@"\n`, { mode: 0o755 });
    onPath(); state.door = true;
  }
  close() { state.door = false; try { if (JSON.parse(readFileSync(FILE, 'utf8')).token === this.#token) rmSync(FILE); } catch {} }
  allowed(given: unknown) { return typeof given === 'string' && given.length === this.#token.length && timingSafeEqual(Buffer.from(given), Buffer.from(this.#token)); }

  async #find(name: unknown) {
    const s = String(name ?? '').trim(), all = await this.#in.list(); if (!s) throw new Error('Say which session');
    for (const r of this.#in.rooms.values()) if (!all.some((x) => x.id === r.id)) all.unshift({ id: r.id, title: r.title(), cwd: r.cwd, at: Date.now() });
    const hits = all.filter((x) => x.id === s || (s.length > 5 && (x.id.startsWith(s) || x.id.endsWith(s)))), named = hits.length ? hits : all.filter((x) => x.title.toLowerCase() === s.toLowerCase());
    if (named.length !== 1) throw new Error(named.length ? 'More than one session is called that. Use its id' : 'No session is called that');
    return named[0]!.id;
  }
  #state(r?: Room) { const m = r?.meta(); return !m ? 'rests' : m.ask || m.hand ? 'asks' : m.busy ? 'works' : m.failed ? 'failed' : 'rests'; }
  #said(r: Room, count = 1) { return [...r.items.values()].filter((i) => i.kind === 'text' || i.kind === 'you' || (i.kind === 'note' && i.tone === 'error')).slice(-count).map((i: any) => ({ who: i.kind === 'you' ? i.who ?? 'you' : 'agent', text: i.text })); }
  async #tell(r: Room, text: unknown) {
    const words = String(text ?? '').trim(); if (!words) throw new Error('Say what it should do');
    // Words from outside never reach a session that acts without asking.
    if (r.meta().mode === 'auto' || r.meta().mode === 'bypass') throw new Error('That session acts without asking, so only the window can write to it');
    let first = true; const sent = r.send(words, { who: 'Command line' });
    sent.catch((e) => { if (!first) this.#in.send({ type: 'notice', room: r.id, text: e.message, tone: 'error' }); });
    await Promise.race([sent, new Promise((ok) => setTimeout(ok, 250))]); first = false;
  }

  readonly calls: Record<string, (a: any) => unknown> = {
    sessions: async () => (await this.#in.list()).slice(0, 40).map((s) => ({ id: s.id, title: s.title, project: basename(s.cwd), folder: s.cwd, state: this.#state(this.#in.rooms.get(s.id)) })),
    new: async (a) => {
      if (!String(a.text ?? '').trim()) throw new Error('Say what it should do');
      if ([...this.#made].filter((id) => this.#in.rooms.get(id)?.busy).length >= MOST) throw new Error(`${MOST} sessions started from here are at work. Wait for one`);
      const r = await this.#in.start(this.#in.dir(a.cwd)); r.mode('ask'); this.#made.add(r.id);
      if (a.name) r.session.setSessionName(String(a.name).trim().slice(0, 80));
      this.#in.tell(r); await this.#tell(r, a.text);
      return { id: r.id };
    },
    send: async (a) => { const r = await this.#in.open(await this.#find(a.session)); await this.#tell(r, a.text); return { id: r.id }; },
    wait: async (a) => {
      const id = await this.#find(a.session), end = Date.now() + Math.min(3600, Math.max(1, Number(a.seconds) || 600)) * 1000;
      while (this.#in.rooms.get(id)?.busy && this.#state(this.#in.rooms.get(id)) !== 'asks' && Date.now() < end) await new Promise((ok) => setTimeout(ok, 200));
      const r = await this.#in.open(id); return { id, state: this.#state(r), said: this.#said(r) };
    },
    read: async (a) => { const r = await this.#in.open(await this.#find(a.session)); return { id: r.id, title: r.title(), state: this.#state(r), said: this.#said(r, Math.min(50, Math.max(1, Number(a.last) || 6))) }; },
    open: async (a) => { const id = await this.#find(a.session); this.#in.send({ type: 'show', id }); return { id }; },
    schedule: (a) => { this.#in.schedule.save({ name: a.name, prompt: a.text, cwd: this.#in.dir(a.cwd), every: a.every ?? 'day', at: a.at, day: a.day, date: a.date, mode: 'ask', on: true }); return { tasks: this.#in.schedule.list.map((t) => ({ name: t.name, every: t.every, at: t.at, next: new Date(t.next).toISOString() })) }; },
  };
}
