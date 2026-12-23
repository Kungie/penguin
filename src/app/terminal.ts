// Terminals of your own, next to the agent. The system's `script` makes the pseudo-terminal, so no native module is needed.
// The agent of a session can open, read and type in the terminals of its folder, see features/desk.ts. The guard reads what it gets.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';

const MOST = 8, KEEP = 200_000, STEP = 64_000, MAC = process.platform === 'darwin';
export type Term = { id: string; name: string; cwd: string; run?: string; /** What the command ended with; unset while it runs. */ code?: number };
type Live = Term & { child: ChildProcess; tty: string; cols: number; rows: number; past: string; /** Characters written in all, so a window knows what it already has. */ n: number; wait: string };

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const size = (n: unknown, low: number, high: number) => Math.min(high, Math.max(low, Math.round(Number(n)) || low));

/** What a shell gets: your own environment, without what belongs to Waddle. */
function surroundings() {
  const env: NodeJS.ProcessEnv = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'waddle' };
  for (const k of Object.keys(env)) if ((k.startsWith('WADDLE_') && k !== 'WADDLE_HOME') || k === 'NODE_OPTIONS') delete env[k];
  if (!env.LANG && !env.LC_ALL) env.LANG = 'en_US.UTF-8';
  return env;
}

export class Terminals {
  private all = new Map<string, Live>();
  private tell: (event: object) => void;
  private over = new Map<string, ((r: { code?: number; text: string }) => void)[]>();
  constructor(tell: (event: object) => void) { this.tell = tell; }

  list(): Term[] { return [...this.all.values()].map(({ id, name, cwd, run, code }) => ({ id, name, cwd, run, code })); }
  /** Settles when the terminal is done or closed. */
  ended(id: string) { const t = this.need(id); return new Promise<{ code?: number; text: string }>((ok) => { if (t.code !== undefined) ok({ code: t.code, text: t.past }); else this.over.set(id, [...(this.over.get(id) ?? []), ok]); }); }
  private done(t: Live) { const list = this.over.get(t.id); this.over.delete(t.id); list?.forEach((f) => f({ code: t.code, text: t.past })); }
  /** What it shows once it is done, quiet for a moment, or `wait` is over. */
  async said(id: string, wait: number, signal?: AbortSignal) {
    const from = Date.now(), t = this.need(id), quiet = Math.max(1500, wait / 4); let n = t.n, since = from;
    while (t.code === undefined && Date.now() - from < wait && !signal?.aborted) { await new Promise((ok) => setTimeout(ok, 120)); if (!this.all.has(id)) break; if (t.n !== n) { n = t.n; since = Date.now(); } else if (n && Date.now() - since > quiet) break; }
    return { code: t.code, text: t.past };
  }
  private changed() { this.tell({ type: 'terms', terms: this.list() }); }
  private need(id: unknown) { const t = this.all.get(String(id)); if (!t) throw new Error('That terminal is closed'); return t; }

  open(a: { cwd: string; run?: string; name?: string; cols?: number; rows?: number }) {
    // A finished command makes room for the next one.
    if (this.all.size >= MOST) { const old = [...this.all.values()].find((t) => t.code !== undefined); if (!old) throw new Error('Eight terminals are open. Close one first'); this.all.delete(old.id); }
    const shell = process.env.SHELL && existsSync(process.env.SHELL) ? process.env.SHELL : MAC ? '/bin/zsh' : '/bin/sh';
    const cols = size(a.cols, 20, 400), rows = size(a.rows, 5, 200), run = a.run?.trim() || undefined;
    // Not every `tty` ends its line; `echo` does.
    const inner = `stty rows ${rows} cols ${cols}; echo "$(tty)"; exec ${quote(shell)} ${run ? `-l -c ${quote(run)}` : '-l'}`;
    const pty = MAC ? `/usr/bin/script -q /dev/null /bin/sh -c ${quote(inner)}` : `script -qefc ${quote(inner)} /dev/null`;
    // `script` wants a pipe, not Node's socket. When it ends, the group ends, and says with what.
    const child = spawn('/bin/sh', ['-c', `cat | { ${pty}; printf '\\033]7770;%s\\007' "$?"; kill -HUP -$$; }`], { cwd: a.cwd, detached: true, stdio: ['pipe', 'pipe', 'ignore'], env: surroundings() });
    const t: Live = { id: randomBytes(6).toString('hex'), name: a.name?.slice(0, 40) || (run ? run.slice(0, 40) : basename(shell)), cwd: a.cwd, run, child, tty: '', cols, rows, past: '', n: 0, wait: '' };
    this.all.set(t.id, t);
    const text = new StringDecoder('utf8'); let head = '', timer: NodeJS.Timeout | undefined, end = 0;
    const flush = () => {
      timer = undefined; if (!t.wait) return;
      const data = t.wait.slice(0, STEP); t.wait = t.wait.slice(STEP);
      t.past = (t.past + data).slice(-KEEP); t.n += data.length; this.tell({ type: 'term', id: t.id, data, n: t.n });
      if (t.wait) timer = setTimeout(flush, 16); else child.stdout!.resume();
    };
    child.stdout!.on('data', (d: Buffer) => {
      let s = text.write(d);
      if (!t.tty) { head += s; const m = /(\/dev\/\S+)\r?\n/.exec(head); if (!m) return; t.tty = m[1]!; s = head.slice(m.index + m[0].length); if (t.cols !== cols || t.rows !== rows) this.fit(t); }
      s = s.replace(/\x1b\]7770;(\d+)\x07/, (_all, code) => { end = Number(code); return ''; });
      t.wait += s; if (t.wait.length > STEP) child.stdout!.pause();
      timer ??= setTimeout(flush, 8);
    });
    child.stdin!.on('error', () => {});
    child.on('error', () => { t.code = 1; this.done(t); this.changed(); });
    child.on('close', () => {
      clearTimeout(timer); while (t.wait) flush(); clearTimeout(timer);
      if (this.all.get(t.id) !== t) return;
      // A shell you left is gone; a command stays, so you can read what it said.
      if (run) t.code = end; else this.all.delete(t.id);
      this.done(t);
      this.changed();
    });
    this.changed();
    return { id: t.id };
  }

  /** What was written so far, for a window that comes later. */
  read(id: unknown) { const t = this.need(id); return { past: t.past, n: t.n, cols: t.cols, rows: t.rows }; }
  type(id: unknown, data: unknown) { const t = this.need(id); if (t.code === undefined) t.child.stdin!.write(String(data).slice(0, 1_000_000)); }
  resize(id: unknown, cols: unknown, rows: unknown) {
    const t = this.need(id), c = size(cols, 20, 400), r = size(rows, 5, 200); if (c === t.cols && r === t.rows) return;
    t.cols = c; t.rows = r; if (t.tty && t.code === undefined) this.fit(t);
  }
  private fit(t: Live) { execFile('stty', [MAC ? '-f' : '-F', t.tty, 'rows', String(t.rows), 'cols', String(t.cols)], () => {}); }

  private end(t: Live) { try { process.kill(-t.child.pid!, 'SIGHUP'); } catch { /* gone */ } }
  shut(id: unknown) { const t = this.need(id); this.all.delete(t.id); this.end(t); this.done(t); this.changed(); }
  close() { for (const t of this.all.values()) { this.end(t); this.done(t); } this.all.clear(); }
}

/** What a project says can be run: the scripts of package.json and the targets of a Makefile. */
export function actions(cwd: string): { name: string; run: string }[] {
  const out: { name: string; run: string }[] = [];
  try {
    const by = existsSync(join(cwd, 'pnpm-lock.yaml')) ? 'pnpm' : existsSync(join(cwd, 'yarn.lock')) ? 'yarn' : existsSync(join(cwd, 'bun.lock')) || existsSync(join(cwd, 'bun.lockb')) ? 'bun' : 'npm';
    const scripts = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).scripts ?? {};
    for (const name of Object.keys(scripts)) if (/^[\w:.@/-]+$/.test(name) && !/^(pre|post)(?=[a-z])/.test(name)) out.push({ name, run: `${by} run ${name}` });
  } catch { /* no package.json */ }
  try { for (const m of readFileSync(join(cwd, 'Makefile'), 'utf8').matchAll(/^([\w-]+):(?!=)/gm)) out.push({ name: m[1]!, run: `make ${m[1]}` }); } catch { /* no Makefile */ }
  if (existsSync(join(cwd, 'Cargo.toml'))) out.push(...['run', 'test', 'build'].map((c) => ({ name: c, run: `cargo ${c}` })));
  if (existsSync(join(cwd, 'go.mod'))) out.push({ name: 'test', run: 'go test ./...' });
  return out.slice(0, 40);
}
