// The way to another machine: your own `ssh`, with your own settings and keys. Waddle keeps no key and answers no question of it.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import type { Readable } from 'node:stream';

/** `name` from your SSH settings, or `user@host`, with a port if you like. Never something `ssh` could read as an option. */
export const goodHost = (h: unknown): h is string => typeof h === 'string' && /^[A-Za-z0-9_][\w.-]{0,100}(?:@[A-Za-z0-9_][\w.-]{0,200})?(?::\d{1,5})?$/.test(h);

/** The machines your SSH settings name. Patterns are no machines. */
export function known(file = process.env.WADDLE_SSH || join(homedir(), '.ssh', 'config'), deep = 0): string[] {
  const out: string[] = []; if (deep > 3 || !existsSync(file)) return out;
  let text = ''; try { text = readFileSync(file, 'utf8'); } catch { return out; }
  for (const line of text.split('\n')) {
    const [, key, rest] = /^\s*(host|include)(?:\s+|\s*=\s*)(.+?)\s*$/i.exec(line) ?? []; if (!rest) continue;
    for (const word of rest.replace(/#.*$/, '').split(/\s+/).map((w) => w.replace(/^"|"$/g, '')).filter(Boolean)) {
      if (key!.toLowerCase() === 'host') { if (goodHost(word)) out.push(word); }
      else if (!/[*?]/.test(word)) out.push(...known(word.startsWith('~/') ? join(homedir(), word.slice(2)) : isAbsolute(word) ? word : join(homedir(), '.ssh', word), deep + 1));
    }
  }
  return [...new Set(out)];
}

export const argsFor = (host: string) => {
  if (!goodHost(host)) throw new Error('That is not a machine: use its name, or user@host');
  return [...(process.env.WADDLE_SSH ? ['-F', process.env.WADDLE_SSH] : []), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3', '-o', 'ControlMaster=no', '-o', 'ControlPath=none', '-T', /:\d+$/.test(host) ? `ssh://${host}` : host];
};

/** `final` is a problem that trying again does not solve, and that could get you locked out. */
export class Refused extends Error { final: boolean; constructor(text: string, final = false) { super(text); this.final = final; } }
export function why(host: string, err: string): Refused {
  if (/host key verification failed|no .* host key is known|remote host identification has changed/i.test(err)) return new Refused(/has changed/i.test(err) ? `The key of ${host} is not the one it had. Find out why before you connect` : `${host} is new to this Mac. Connect once in a terminal and check its key`, true);
  if (/permission denied|too many authentication/i.test(err)) return new Refused(`${host} did not take your key. Waddle uses keys only, no passwords`, true);
  if (/could not resolve/i.test(err)) return new Refused(`${host} was not found`);
  if (/timed out|unreachable|refused|closed|reset|not responding/i.test(err)) return new Refused(`${host} does not answer`);
  return new Refused(err.trim().split('\n').at(-1)?.slice(0, 200) || `${host} does not answer`);
}

/** Runs one command there. Its first words are ours; anything else goes in through `input`. */
export function run(host: string, command: string, o: { input?: string | Readable; timeout?: number; signal?: AbortSignal; line?: (l: string) => void } = {}): Promise<string> {
  return new Promise((ok, no) => {
    const child = spawn('ssh', [...argsFor(host), command], { stdio: ['pipe', 'pipe', 'pipe'], signal: o.signal }); let out = '', err = '', late = false;
    const timer = setTimeout(() => { late = true; child.kill(); }, o.timeout ?? 40_000);
    child.stdout.on('data', (d) => { out = (out + d).slice(-200_000); if (o.line) for (let at; (at = out.indexOf('\n')) >= 0; out = out.slice(at + 1)) o.line(out.slice(0, at)); });
    child.stderr.on('data', (d) => { err = (err + d).slice(-20_000); });
    child.stdin.on('error', () => {});
    if (typeof o.input === 'string') child.stdin.end(o.input); else if (o.input) { o.input.on('error', (e) => { err += e.message; child.kill(); }); o.input.pipe(child.stdin); } else child.stdin.end();
    child.on('error', (e: any) => { clearTimeout(timer); no(o.signal?.aborted ? new Refused('Stopped') : e.code === 'ENOENT' ? new Refused('There is no ssh on this machine', true) : e); });
    child.on('close', (code) => { clearTimeout(timer); if (code === 0) return ok(out); no(late ? new Refused(`${host} took too long`) : code === 255 ? why(host, err) : new Refused((err.trim() || out.trim()).split('\n').at(-1)?.slice(0, 300) || `It ended with ${code}`)); });
  });
}

/** Keeps a way open until `close`. `over` is called once when it breaks. */
export function way(host: string, forward: string | string[], over: (e: Refused) => void) {
  const child = spawn('ssh', [...argsFor(host).slice(0, -1), '-N', '-o', 'ExitOnForwardFailure=yes', '-o', 'StreamLocalBindUnlink=yes', ...[forward].flat().flatMap((f) => ['-L', f]), argsFor(host).at(-1)!], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '', done = false; const end = () => { if (!done) { done = true; over(why(host, err || 'closed')); } };
  child.stderr.on('data', (d) => { err = (err + d).slice(-20_000); }); child.on('error', end); child.on('close', end);
  const stop = () => child.kill(); process.once('exit', stop);
  return { close() { done = true; process.off('exit', stop); child.kill(); } };
}
