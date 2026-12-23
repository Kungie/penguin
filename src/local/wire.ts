// The way to a server you run yourself: on this machine, at an address, or on another machine over your own SSH.
// Plain http without a time limit: a small computer may read a long conversation for minutes before its first word.
import { mkdirSync, rmSync } from 'node:fs';
import { request as http, type IncomingMessage } from 'node:http';
import { request as https } from 'node:https';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { goodHost, Refused, way } from '../far/ssh.ts';
import { HOME } from '../home.ts';

/** Where the usual servers listen. */
export const PORTS: [number, string][] = [[11434, 'Ollama'], [9931, 'llama.cpp'], [8080, 'llama.cpp'], [1234, 'LM Studio'], [8000, 'vLLM']];
const IDLE = 15 * 60_000;

type Way = { dir: string; close(): void; used: number; busy: number; timer: NodeJS.Timeout; broken?: Refused };
const ways = new Map<string, Way>();

/** One SSH connection for all ports of a machine. It ends when nothing used it for a while. */
function reach(host: string): Way {
  const old = ways.get(host); if (old && !old.broken) return old;
  if (!goodHost(host)) throw new Refused('That is not a machine: use its name, or user@host', true);
  const dir = join(HOME, 'far', `m-${createHash('sha256').update(host).digest('hex').slice(0, 10)}`);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true, mode: 0o700 });
  const w: Way = { dir, used: Date.now(), busy: 0, close() { clearInterval(w.timer); ssh.close(); if (ways.get(host) === w) ways.delete(host); }, timer: setInterval(() => { if (!w.busy && Date.now() - w.used > IDLE) w.close(); }, 60_000) };
  const ssh = way(host, PORTS.map(([port]) => `${join(dir, String(port))}:127.0.0.1:${port}`), (e) => { w.broken = e; w.close(); });
  w.timer.unref(); ways.set(host, w); return w;
}
export const hangUp = (host: string) => ways.get(host)?.close();

export type Call = { method?: string; body?: string; signal?: AbortSignal; /** Only for questions about the server. An answer of a model has no limit. */ ms?: number; headers?: Record<string, string> };

/** `ssh://box/11434` goes through SSH, anything else is an ordinary address. Redirects are not followed. */
export async function call(base: string, path: string, o: Call = {}): Promise<IncomingMessage> {
  const at = new URL(base), far = at.protocol === 'ssh:';
  const signal = o.ms ? AbortSignal.any([AbortSignal.timeout(o.ms), ...(o.signal ? [o.signal] : [])]) : o.signal;
  const w = far ? reach(decodeURIComponent(base.slice(6, base.indexOf('/', 6)))) : undefined;
  if (w) { w.used = Date.now(); w.busy++; }
  let done = false; const end = () => { if (w && !done) { done = true; w.busy--; w.used = Date.now(); } };
  const once = () => new Promise<IncomingMessage>((ok, no) => {
    const headers = { ...(o.body !== undefined && { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(o.body)) }), ...o.headers };
    const r = far ? http({ socketPath: join(w!.dir, at.pathname.slice(1)), path, method: o.method, headers: { host: '127.0.0.1', ...headers }, signal }, ok)
      : (at.protocol === 'https:' ? https : http)(new URL(at.pathname.replace(/\/$/, '') + path, at), { method: o.method, headers, signal }, ok);
    r.on('error', no); r.end(o.body);
  });
  try {
    for (let i = 0; ; i++) {
      // The sockets are there as soon as SSH is connected.
      try { const res = await once(); res.once('close', end); return res; } catch (e: any) {
        if (signal?.aborted || !w || i > 150 || !/^(ENOENT|ECONNREFUSED)$/.test(e.code)) throw w?.broken ?? e;
        if (w.broken) throw w.broken;
        await new Promise((ok) => setTimeout(ok, 100));
      }
    }
  } catch (e) { end(); throw e; }
}

export async function read(res: IncomingMessage, most = 4_000_000) {
  let out = ''; res.setEncoding('utf8');
  for await (const part of res) { out += part; if (out.length > most) { res.destroy(); break; } }
  return out;
}
/** Asks a server about itself. Undefined when it has no such answer. */
export async function ask(base: string, path: string, o: Call = {}): Promise<any> {
  const res = await call(base, path, { ms: 1500, ...o, ...(o.body && { method: 'POST' }) }), text = await read(res);
  if (res.statusCode !== 200) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
}
