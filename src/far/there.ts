// Waddle on another machine, without a window: `waddle there`. It goes on when your Mac sleeps, and ends by itself when there is nothing left to do.
// It listens on a socket in a folder only you can open, never on the network.
import { execFile, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';

const AT = join(homedir(), '.waddle-there'), INFO = join(AT, 'there.json'), SOCK = join(AT, 'sock'), IDLE = Number(process.env.WADDLE_IDLE) || 10 * 60_000;
type Info = { pid: number; key: string; stamp: string };
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const read = (): Info | undefined => { try { return JSON.parse(readFileSync(INFO, 'utf8')); } catch { return undefined; } };
const ask = (key: string, what: string) => new Promise<any>((ok) => {
  const r = request({ socketPath: SOCK, path: `/api/${what}`, method: 'POST', headers: { host: 'waddle', 'x-waddle': key }, timeout: 4000 }, (res) => { let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => { try { ok(res.statusCode === 200 ? JSON.parse(s) : undefined); } catch { ok(undefined); } }); });
  r.on('error', () => ok(undefined)); r.on('timeout', () => r.destroy()); r.end('{}');
});

const [, , , what, stamp = ''] = process.argv;
if (what === 'stay') await stay(stamp); else await begin(what ?? '');

/** Called over SSH: finds the one that runs, or starts it apart from this connection. */
async function begin(stamp: string) {
  mkdirSync(AT, { recursive: true, mode: 0o700 }); chmodSync(AT, 0o700);
  const say = (i: Info) => process.stdout.write(`there ${JSON.stringify({ key: i.key, sock: SOCK, stamp: i.stamp, ...(i.stamp !== stamp && { old: true }) })}\n`);
  const now = read(), state = now && (await ask(now.key, 'still'));
  // An older one finishes its work first.
  if (now && state && (now.stamp === stamp || state.works)) return say(now);
  if (now && state) { try { process.kill(now.pid, 'SIGTERM'); } catch { /* gone */ } for (let i = 0; i < 40 && (await ask(now.key, 'still')); i++) await pause(150); }
  const log = openSync(join(AT, 'log'), 'w', 0o600);
  spawn(process.execPath, ['--no-warnings', process.argv[1]!, 'there', 'stay', stamp], { cwd: homedir(), detached: true, stdio: ['ignore', log, log] }).unref();
  for (let i = 0; i < 300; i++) { await pause(150); const i2 = read(); if (i2 && i2.key !== now?.key && (await ask(i2.key, 'still'))) return say(i2); }
  process.stderr.write(`${readFileSync(join(AT, 'log'), 'utf8').trim().split('\n').slice(-3).join(' ').slice(0, 300) || 'It did not start'}\n`); process.exitCode = 1;
}

async function stay(stamp: string) {
  // A home of its own: another Waddle on that machine keeps its sessions and sign-ins to itself.
  process.env.WADDLE_HOME = join(AT, 'data'); process.umask(0o077);
  await import('../boot.ts');
  // The tools you use are on the path of your shell, not on that of a bare SSH command.
  await new Promise<void>((ok) => { execFile(process.env.SHELL || '/bin/sh', ['-lic', 'printf "\\n__P__%s\\n" "$PATH"'], { encoding: 'utf8', timeout: 8000 }, (_e, out) => { const path = /__P__(.+)/.exec(out ?? '')?.[1]; if (path) process.env.PATH = path; ok(); }).stdin?.end(); });
  const { serve } = await import('../app/server.ts');
  if (existsSync(SOCK)) rmSync(SOCK);
  const app = await serve({ sock: SOCK }); chmodSync(SOCK, 0o600);
  writeFileSync(INFO, JSON.stringify({ pid: process.pid, key: app.key, stamp }), { mode: 0o600 }); chmodSync(INFO, 0o600);
  let ending = false, quiet = Date.now();
  const end = () => { if (ending) return; ending = true; const out = () => { if (read()?.pid === process.pid) { rmSync(INFO, { force: true }); rmSync(SOCK, { force: true }); } process.exit(0); }; setTimeout(out, 3000).unref(); void app.close().finally(out); };
  process.on('SIGTERM', end); process.on('SIGINT', end); process.on('SIGHUP', () => {});
  process.on('unhandledRejection', (e) => { process.stderr.write(`${e instanceof Error ? e.stack : e}\n`); });
  setInterval(() => { const s = app.still(); if (s.watched || s.works || s.later) quiet = Date.now(); else if (Date.now() - quiet > IDLE) end(); }, Math.min(15_000, IDLE / 4));
}
