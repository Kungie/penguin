// One other machine: the way to it, what it told us, and calls to the Waddle that runs there.
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { HOME } from '../state.ts';
import { Refused, way } from './ssh.ts';
import { setup, start, type Runs, type Step } from './setup.ts';

/** A folder there, as this window writes it. */
export const farPath = (host: string, path: string) => `ssh://${host}${path}`;
export const splitFar = (path: unknown) => { const m = typeof path === 'string' ? /^ssh:\/\/([^/]+)(\/.*)$/s.exec(path) : null; return m ? { host: m[1]!, path: m[2]! } : null; };

export type State = 'off' | 'connects' | 'here' | 'gone' | 'refused';
export type Seen = { sessions: any[]; trees: Record<string, any>; tasks: any[]; terms: any[]; models: any; loose: string; home: string; limits: any[] };
const NONE: Seen = { sessions: [], trees: {}, tasks: [], terms: [], models: { families: [], local: [], other: [] }, loose: '', home: '', limits: [] };

export class Machine {
  readonly host: string; state: State = 'off'; step: Step | '' = ''; text = ''; seen: Seen; rooms = new Set<string>(); level = ''; old = false;
  #runs?: Runs; #way?: { close(): void }; #sock: string; #tell: (event: any) => void; #changed: () => void; #ready: (m: Machine) => Promise<void>;
  #again?: NodeJS.Timeout; #tries = 0; #stop?: AbortController; #events?: { destroy(): void };

  constructor(host: string, seen: Partial<Seen> | undefined, on: { tell(m: Machine, event: any): void; changed(m: Machine): void; ready(m: Machine): Promise<void> }) {
    this.host = host; this.seen = { ...NONE, ...seen }; this.#tell = (e) => on.tell(this, e); this.#changed = () => on.changed(this); this.#ready = on.ready;
    this.#sock = join(HOME, 'far', `${createHash('sha256').update(host).digest('hex').slice(0, 10)}.sock`);
  }
  #be(state: State, text = '') { this.state = state; this.text = text; if (state !== 'connects') this.step = ''; this.#changed(); }

  /** Connects, and puts there what is missing. What it lacks is only installed when you added the machine. */
  async connect(): Promise<void> {
    if (this.state === 'connects' || this.state === 'here') return;
    clearTimeout(this.#again); const stop = (this.#stop = new AbortController()); this.#be('connects');
    try {
      const there = await setup(this.host, (s) => { this.step = s; this.#changed(); }, stop.signal);
      this.step = 'start'; this.#changed(); this.#runs = await start(this.host, there, stop.signal); this.old = !!this.#runs.old;
      mkdirSync(join(HOME, 'far'), { recursive: true, mode: 0o700 }); rmSync(this.#sock, { force: true });
      if (stop.signal.aborted) throw new Refused('Stopped');
      this.#way = way(this.host, `${this.#sock}:${this.#runs.sock}`, (e) => this.#lost(e));
      for (let i = 0; ; i++) { try { await this.#ask('still', {}); break; } catch (e) { if (i > 80 || stop.signal.aborted || !this.#way) throw e; await new Promise((ok) => setTimeout(ok, 100)); } }
      // Your level and settings are there before anything is shown or can be sent.
      await this.#ready(this); await this.#listen(); this.#tries = 0; this.step = ''; this.state = 'here';
      const boot = await this.#ask('boot', {}); this.#tell({ type: 'boot', boot }); this.#be('here');
    } catch (e) { if (stop.signal.aborted) return; this.#lost(e instanceof Refused ? e : new Refused(e instanceof Error ? e.message : String(e))); }
  }
  #lost(e: Refused) {
    if (this.state === 'off') return;
    this.#way?.close(); this.#way = undefined; this.#events?.destroy(); this.#events = undefined; this.#stop?.abort();
    if (e.final) return this.#be('refused', e.message);
    this.#be('gone', e.message);
    this.#again = setTimeout(() => void this.connect(), Math.min(60_000, 2000 * 2 ** Math.min(5, this.#tries++))); this.#again.unref();
  }
  /** Back at once, for instance when this Mac woke up. */
  now() { if (this.state === 'gone' || this.state === 'refused' || this.state === 'off') { this.#tries = 0; void this.connect(); } }
  close() { this.state = 'off'; clearTimeout(this.#again); this.#stop?.abort(); this.#events?.destroy(); this.#way?.close(); this.#way = undefined; rmSync(this.#sock, { force: true }); }

  #open(name: string, body: string, on: (res: import('node:http').IncomingMessage) => void) {
    if (!this.#runs) throw new Refused(`${this.host} is not connected`);
    const r = request({ socketPath: this.#sock, path: `/api/${name}`, method: 'POST', headers: { host: 'waddle', 'x-waddle': this.#runs.key, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, on);
    r.end(body); return r;
  }
  #ask(name: string, args: object) {
    return new Promise<any>((ok, no) => {
      const r = this.#open(name, JSON.stringify(args), (res) => { const parts: Buffer[] = []; res.on('data', (d) => parts.push(d)); res.on('error', no); res.on('end', () => { try { const v = JSON.parse(Buffer.concat(parts).toString('utf8') || 'null'); res.statusCode === 200 ? ok(v) : no(new Error(v?.error ?? 'That did not work')); } catch { no(new Error(`${this.host} gave no answer`)); } }); });
      r.on('error', () => no(new Refused(`${this.host} is not connected`)));
    });
  }
  /** Asks the Waddle there. The guard, the sign-ins and the files are all on that side. */
  call(name: string, args: object = {}): Promise<any> { if (this.state !== 'here') return Promise.reject(new Error(this.state === 'connects' ? `${this.host} is still connecting` : `${this.host} is not connected`)); return this.#ask(name, args); }
  /** Only for the first words, before the machine counts as connected. */
  first(name: string, args: object) { return this.#ask(name, args); }

  #listen() {
    return new Promise<void>((ok, no) => {
      const r = this.#open('events', '', (res) => {
        if (res.statusCode !== 200) return no(new Refused(`${this.host} gave no answer`));
        let rest = ''; res.setEncoding('utf8'); ok();
        res.on('data', (d: string) => { const lines = (rest + d).split('\n'); rest = lines.pop()!; for (const l of lines) if (l) try { this.#tell(JSON.parse(l)); } catch (e) { process.stderr.write(`${e}\n`); } });
        const over = () => { if (this.#events === r) this.#lost(new Refused(`${this.host} does not answer`)); }; res.on('close', over); res.on('error', over);
      });
      this.#events = r; r.on('error', () => no(new Refused(`${this.host} does not answer`)));
    });
  }
}
