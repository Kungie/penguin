// Scheduled tasks: a prompt, a folder and a time. Each run is a new session like any other, with the same guard and the same questions.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { HOME, MODES, type Mode } from '../state.ts';

export const EVERY = ['once', 'hour', 'day', 'weekdays', 'week'] as const;
export type Last = { at: number; session?: string; state: 'runs' | 'done' | 'failed' | 'missed'; text?: string };
export type Task = { id: string; name: string; prompt: string; cwd: string; every: (typeof EVERY)[number]; at: string; day: number; date: string; mode: Mode; on: boolean; late: boolean; next: number; last?: Last };
const FILE = join(HOME, 'schedule.json');
/** A run that starts later than this was missed: Penguin was closed or the Mac slept. */
const LATE = 5 * 60e3;

/** The first time after `from` at which a task is due, or 0. */
export function nextOf(t: Pick<Task, 'every' | 'at' | 'day' | 'date'>, from = Date.now()): number {
  const [h, m] = t.at.split(':').map(Number) as [number, number], d = new Date(from);
  if (t.every === 'once') { const [y, mo, da] = t.date.split('-').map(Number) as [number, number, number], at = +new Date(y, mo - 1, da, h, m); return at > from ? at : 0; }
  if (t.every === 'hour') { d.setMinutes(m, 0, 0); if (+d <= from) d.setHours(d.getHours() + 1); return +d; }
  d.setHours(h, m, 0, 0);
  // Counting days, not hours, keeps the time right when the clocks change.
  for (let i = 0; i < 9; i++) { if (+d > from && (t.every === 'day' || (t.every === 'weekdays' ? d.getDay() % 6 : d.getDay() === t.day))) return +d; d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); }
  return 0;
}

function fits(a: any, old?: Task): Omit<Task, 'next'> {
  const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max), no = (why: string): never => { throw new Error(why); };
  const t = { id: old?.id ?? randomUUID(), name: text(a.name, 60), prompt: text(a.prompt, 20_000), cwd: text(a.cwd, 1000), every: a.every, at: text(a.at, 5), day: Number(a.day ?? 1), date: text(a.date, 10), mode: a.mode ?? 'ask', on: a.on !== false, late: a.late === true, ...(old?.last && { last: old.last }) };
  if (!t.prompt) no('Write what it should do');
  if (!t.cwd.startsWith('/')) no('Choose a folder');
  if (!EVERY.includes(t.every)) no('Choose how often');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.at)) no('Choose a time');
  if (t.every === 'week' && !(Number.isInteger(t.day) && t.day >= 0 && t.day <= 6)) no('Choose a day');
  if (t.every === 'once' && !/^\d{4}-\d\d-\d\d$/.test(t.date)) no('Choose a date');
  if (!MODES.includes(t.mode)) no('No such mode');
  t.name ||= t.prompt.split('\n')[0]!.slice(0, 60);
  return t;
}

export class Schedule {
  #list: Task[] = []; #run: (t: Task, opened: (session: string) => void) => Promise<void>; #tell: () => void; #clock: NodeJS.Timeout;
  constructor(run: (t: Task, opened: (session: string) => void) => Promise<void>, tell: () => void) {
    this.#run = run; this.#tell = tell;
    try { const l = JSON.parse(readFileSync(FILE, 'utf8')); if (Array.isArray(l)) this.#list = l; } catch { /* none yet */ }
    // What was running when Penguin closed did not finish.
    for (const t of this.#list) if (t.last?.state === 'runs') t.last = { ...t.last, state: 'failed', text: 'Penguin was closed' };
    this.#clock = setInterval(() => this.check(), 15_000); this.#clock.unref();
    setTimeout(() => this.check(), 3000).unref();
  }
  get list() { return this.#list; }
  #need(id: unknown) { const t = this.#list.find((x) => x.id === id); if (!t) throw new Error('That task is gone'); return t; }
  #keep() { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(`${FILE}.new`, JSON.stringify(this.#list, null, 2), { mode: 0o600 }); renameSync(`${FILE}.new`, FILE); this.#tell(); }

  check(now = Date.now()) {
    for (const t of this.#list) {
      if (!t.on || !t.next || t.next > now) continue;
      const missed = now - t.next > LATE, due = t.next;
      t.next = nextOf(t, now); if (!t.next) t.on = false;
      if (missed && !t.late) { t.last = { at: due, state: 'missed' }; this.#keep(); continue; }
      void this.#start(t);
    }
  }
  async #start(t: Task) {
    if (t.last?.state === 'runs') return;
    const last: Last = (t.last = { at: Date.now(), state: 'runs' }); this.#keep();
    try { await this.#run(t, (session) => { last.session = session; this.#keep(); }); last.state = 'done'; } catch (e) { last.state = 'failed'; last.text = (e instanceof Error ? e.message : String(e)).slice(0, 300); }
    this.#keep();
  }
  run(id: unknown) { const t = this.#need(id); if (t.last?.state === 'runs') throw new Error('It is running already'); void this.#start(t); return this.#list; }
  save(a: any) {
    const old = a.id ? this.#need(a.id) : undefined, t = fits(a, old), next = t.on ? nextOf(t) : 0;
    if (!old && this.#list.length >= 50) throw new Error('Fifty tasks are the most');
    if (t.on && !next) throw new Error('That time is over');
    if (old) { for (const k of Object.keys(old)) if (!(k in t)) delete (old as any)[k]; Object.assign(old, t, { next }); } else this.#list.unshift({ ...t, next });
    this.#keep(); return this.#list;
  }
  remove(id: unknown) { const t = this.#need(id); this.#list = this.#list.filter((x) => x !== t); this.#keep(); return this.#list; }
  close() { clearInterval(this.#clock); }
}
