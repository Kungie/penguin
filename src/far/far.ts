// Puts sessions on other machines next to those on this Mac. The window makes the same calls for both; what belongs to another machine goes there.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join } from 'node:path';
import { all as settings } from '../settings.ts';
import { HOME, state } from '../state.ts';
import { farPath, Machine, splitFar } from './machine.ts';
import { remove } from './setup.ts';
import { goodHost, known, way } from './ssh.ts';

const FILE = join(HOME, 'machines.json');
/** Calls about one session, folder, task or terminal. Everything else is about this Mac. */
const ROOM = new Set(['send', 'stop', 'hurry', 'unsay', 'answer', 'shown', 'deskRun', 'deskSkip', 'mode', 'effort', 'model', 'tasks', 'points', 'since', 'rewind', 'compact', 'relay', 'commit', 'push', 'bring', 'subject', 'pull', 'around', 'usage', 'notes', 'note', 'saveNote', 'papers', 'paper', 'savePaper', 'removePaper', 'changes', 'diff', 'pulls', 'files', 'termOpen', 'actions', 'rename', 'skills', 'trust']);
const FOLDER = new Set(['new', 'branch', 'signs', 'tree', 'peek', 'here', 'papers', 'paper', 'savePaper', 'removePaper', 'termOpen', 'actions', 'scheduleSave']);
const ID = new Set(['open', 'remove', 'fork', 'scheduleRun', 'scheduleRemove', 'termRead', 'termType', 'termSize', 'termShut']);
const ACCOUNT = new Set(['login', 'loginAnswer', 'loginStop', 'logout', 'models']);
const MAC_ONLY: Record<string, string> = { reveal: 'That file is on another machine', openIn: 'That file is on another machine', invite: 'Only a session on this Mac can be shared', callIn: 'Only a session on this Mac can be shared', move: 'It stays on the machine it began on' };
/** What a machine is told of your settings. The rest is about this window or this Mac. */
export const TOLD = /^(?:name|relay|may\.|allow\.|agent\.|budget\.|huddle\.|check$|box$|startMode)/;

export class Far {
  all = new Map<string, Machine>(); #send: (event: object) => void; #outside: (url: string) => void; #news = new Map<string, { close(): void }>();
  constructor(send: (event: object) => void, outside: (url: string) => void) {
    this.#send = send; this.#outside = outside;
    try { for (const m of JSON.parse(readFileSync(FILE, 'utf8'))) if (goodHost(m.host)) this.#make(m.host, m.seen); } catch { /* none yet */ }
  }
  begin() { for (const m of this.all.values()) void m.connect(); }
  close() { for (const m of this.all.values()) m.close(); for (const w of this.#news.values()) w.close(); }
  #make(host: string, seen?: any) { const m = new Machine(host, seen, { tell: (m, e) => this.#hear(m, e), changed: () => this.#told(), ready: (m) => this.#prepare(m) }); this.all.set(host, m); return m; }
  #keep() { writeFileSync(FILE, JSON.stringify([...this.all.values()].map((m) => ({ host: m.host, seen: { sessions: m.seen.sessions.slice(0, 100), trees: m.seen.trees, loose: m.seen.loose, home: m.seen.home } }))), { mode: 0o600 }); }
  #told() { this.#send({ type: 'machines', machines: this.list() }); }
  list() { return [...this.all.values()].map((m) => ({ host: m.host, state: m.state, step: m.step, text: m.text, old: m.old, models: m.seen.models, limits: m.seen.limits, loose: m.seen.loose, home: m.seen.home })); }
  hosts() { return known().filter((h) => !this.all.has(h)); }

  /** The rules of this Mac hold there too, the level first. If it cannot be told, nothing is opened. */
  async #prepare(m: Machine) {
    await m.first('level', { level: state.level }); m.level = state.level;
    const mine = settings(), spec = new Set((await m.first('boot', { small: true })).spec.map((s: any) => s.key));
    for (const [key, value] of Object.entries(mine)) if (TOLD.test(key) && spec.has(key)) await m.first('set', { key, value }).catch(() => {});
  }
  async level(room?: unknown) {
    const own = room ? this.#owner(room) : undefined; let out: any;
    for (const m of this.all.values()) if (m.level !== state.level) {
      if (m.state === 'here') await m.call('level', { level: state.level, ...(m === own && { room }) }).then((r) => { m.level = state.level; if (m === own) out = r; }, () => {});
      if (m.level !== state.level && m.level) this.#send({ type: 'notice', text: `${m.host} could not be told. It stays at ${m.level} until it is connected`, tone: 'warning' });
    }
    return out;
  }
  setting(key: string, value: unknown) { if (TOLD.test(key)) for (const m of this.all.values()) if (m.state === 'here') void m.call('set', { key, value }).catch(() => {}); }

  // What a machine says, with its folders written so that they are told apart from those here.
  #meta(m: Machine, meta: any) { return { ...meta, cwd: farPath(m.host, meta.cwd), host: m.host, people: [], waits: [] }; }
  #whole(m: Machine, r: any) { m.rooms.add(r.meta.id); return { ...r, meta: this.#meta(m, r.meta) }; }
  #session = (m: Machine) => (s: any) => ({ ...s, cwd: farPath(m.host, s.cwd), host: m.host });
  #sessions(m: Machine, list: any[]) { m.seen.sessions = list.slice(0, 200).map(this.#session(m)); this.#keep(); }
  #task = (m: Machine) => (t: any) => ({ ...t, cwd: farPath(m.host, t.cwd), host: m.host });
  #term = (m: Machine) => (t: any) => ({ ...t, cwd: farPath(m.host, t.cwd), host: m.host });
  #trees(m: Machine, trees: Record<string, any>) { m.seen.trees = Object.fromEntries(Object.entries(trees).map(([k, t]) => [farPath(m.host, k), { ...t, parent: farPath(m.host, t.parent) }])); }
  #hear(m: Machine, e: any) {
    // It speaks for its own sessions, not for those of this Mac.
    if (/^(?:meta|items|closed)$/.test(e.type) && !m.rooms.has(String(e.room))) return;
    switch (e.type) {
      case 'boot': {
        const b = e.boot; this.#trees(m, b.trees); m.seen.tasks = b.tasks.map(this.#task(m)); m.seen.models = b.models; m.seen.limits = b.limits; m.seen.loose = farPath(m.host, b.loose); m.seen.home = b.home; this.#sessions(m, b.sessions);
        this.#send({ type: 'trees' }); this.#send({ type: 'schedule' }); this.#send({ type: 'far', host: m.host, sessions: m.seen.sessions, rooms: b.rooms.map((r: any) => this.#whole(m, r)) });
        return void m.call('terms').then((t) => { m.seen.terms = t.map(this.#term(m)); this.#send({ type: 'terms' }); }).catch(() => {});
      }
      case 'meta': return this.#send({ ...e, meta: this.#meta(m, e.meta) });
      case 'room': return this.#send({ ...e, ...this.#whole(m, e) });
      case 'items': case 'term': case 'closed': return this.#send(e);
      case 'notice': return this.#send({ type: 'notice', room: e.room, text: e.text, tone: e.tone });
      case 'terms': m.seen.terms = e.terms.map(this.#term(m)); return this.#send({ type: 'terms' });
      case 'trees': this.#trees(m, e.trees); return this.#send({ type: 'trees' });
      case 'schedule': m.seen.tasks = e.tasks.map(this.#task(m)); return this.#send({ type: 'schedule' });
      case 'models': m.seen.models = e.models; return this.#told();
      case 'limits': m.seen.limits = e.limits; return this.#told();
      case 'login': return this.#login(m, e.step);
      // Only the address of a sign-in you started comes this way.
      case 'outside': if (this.#signing === m.host) this.#outside(e.url); return;
    }
  }
  /** The page of a provider sends you back to `localhost`. That is this Mac, so for the time of the sign-in the port leads there. */
  #signing = '';
  #login(m: Machine, step: any) {
    if (this.#signing !== m.host) return; // no questions for keys that you did not ask for
    if (step.kind === 'auth_url') try {
      const back = new URL(new URL(step.url).searchParams.get('redirect_uri') ?? ''), port = Number(back.port);
      if (/^(?:localhost|127\.0\.0\.1)$/.test(back.hostname) && port > 1023) { this.#news.get(m.host)?.close(); this.#news.set(m.host, way(m.host, `127.0.0.1:${port}:localhost:${port}`, () => this.#news.delete(m.host))); }
    } catch { /* it has no such address */ }
    if (step.kind === 'done' || step.kind === 'failed') { this.#news.get(m.host)?.close(); this.#news.delete(m.host); this.#signing = ''; }
    this.#send({ type: 'login', host: m.host, step });
  }

  // Both sides in one list.
  sessions = (own: any[]) => [...own, ...[...this.all.values()].flatMap((m) => m.seen.sessions)];
  tasks = (own: any[]) => [...own, ...[...this.all.values()].flatMap((m) => m.seen.tasks)];
  terms = (own: any[]) => [...own, ...[...this.all.values()].flatMap((m) => m.seen.terms)];
  trees = (own: object) => Object.assign({}, own, ...[...this.all.values()].map((m) => m.seen.trees));
  /** A project there stays in your list while its machine does. */
  has = (cwd: string) => { const f = splitFar(cwd); return !!f && this.all.has(f.host); };

  #of(name: string, a: any): Machine | undefined {
    const named = ACCOUNT.has(name) || name === 'here' || name === 'new' ? a.host : undefined; if (named) return this.#need(named);
    const place = splitFar(a.cwd) ?? splitFar(a.dir) ?? splitFar(a.path);
    if (a.room && (ROOM.has(name) || name in MAC_ONLY)) { const m = this.#owner(a.room); if (m) return m; if (ROOM.has(name) && !FOLDER.has(name)) return; }
    if (place && (FOLDER.has(name) || name in MAC_ONLY)) return this.#need(place.host);
    if (a.id && (ID.has(name) || name === 'move')) return this.#owner(a.id);
  }
  #need(host: unknown) { const m = this.all.get(String(host)); if (!m) throw new Error('That machine is not in your list'); return m; }
  #owner(id: unknown) { const x = String(id); return [...this.all.values()].find((m) => m.rooms.has(x) || m.seen.sessions.some((s) => s.id === x) || m.seen.terms.some((t) => t.id === x) || m.seen.tasks.some((t) => t.id === x)); }

  /** The answer of the machine a call belongs to, or `undefined` when it belongs to this Mac. */
  async take(name: string, a: any): Promise<{ out: any } | undefined> {
    const m = this.#of(name, a ?? {}); if (!m) return;
    if (name in MAC_ONLY) throw new Error(MAC_ONLY[name]);
    const args = { ...a }; delete args.host; for (const k of ['cwd', 'dir', 'path']) { const f = splitFar(args[k]); if (f) args[k] = f.path; }
    if (name === 'send' && Array.isArray(a.files)) args.files = await Promise.all(a.files.slice(0, 20).map((f: unknown) => this.#carry(m, String(f))));
    // Nothing is said there at another level than the one you see here.
    if (/^(?:send|open|new|branch|fork|scheduleRun|scheduleSave|rewind|compact)$/.test(name) && m.level !== state.level) { await m.call('level', { level: state.level }); m.level = state.level; }
    if (name === 'login') this.#signing = m.host;
    const out = await m.call(name, args), far = (p: string) => farPath(m.host, p);
    switch (name) {
      case 'new': case 'branch': case 'open': case 'fork': return { out: this.#whole(m, out) };
      case 'remove': this.#sessions(m, out); m.rooms.delete(String(a.id)); return { out: { sessions: true } };
      case 'tree': return { out: out.map((f: any) => ({ ...f, path: far(f.path) })) };
      case 'peek': return { out: { ...out, path: far(out.path) } };
      case 'papers': return { out: { ...out, cwd: far(out.cwd) } };
      case 'scheduleSave': case 'scheduleRun': case 'scheduleRemove': m.seen.tasks = out.map(this.#task(m)); return { out: { tasks: true } };
      default: return { out };
    }
  }
  /** A file from this Mac is copied over; one that is there already keeps its place. */
  async #carry(m: Machine, path: string) {
    const f = splitFar(path); if (f) return f.path;
    if (!isAbsolute(path) || !existsSync(path)) throw new Error(`${basename(path)} is not there`);
    const s = statSync(path); if (s.isDirectory()) throw new Error(`A folder is not copied to ${m.host}. Attach its files`); if (s.size > 25e6) throw new Error(`${basename(path)} is larger than 25 MB`);
    return String(await m.call('attach', { name: basename(path, extname(path)).slice(0, 60) + extname(path), data: readFileSync(path).toString('base64') }));
  }
  /** After a turn: titles and times as they are there now. */
  async refresh() { await Promise.all([...this.all.values()].filter((m) => m.state === 'here').map(async (m) => { try { this.#sessions(m, await m.call('sessions')); } catch { /* it keeps what it had */ } })); }
  async search(q: string) { return (await Promise.all([...this.all.values()].filter((m) => m.state === 'here').map((m) => m.call('search', { q }).then((l) => l.map(this.#session(m)), () => [])))).flat(); }

  async add(host: string) {
    host = host.trim().replace(/^ssh\s+/, ''); if (!goodHost(host)) throw new Error('Write its name from your SSH settings, or user@host'); if (this.all.has(host)) throw new Error(`${host} is there already`); if (this.all.size >= 12) throw new Error('Twelve machines are the most');
    const m = this.#make(host); this.#keep(); void m.connect(); this.#told(); return this.list();
  }
  now(host: string) { this.#need(host).now(); }
  /** Forgets it here. With `all` its Waddle goes too, with everything it kept there. */
  async drop(host: string, all: boolean) {
    const m = this.#need(host); if (all) await remove(host, true); m.close(); this.all.delete(host); this.#keep(); for (const id of m.rooms) this.#send({ type: 'closed', room: id }); this.#told(); return this.list();
  }
}
