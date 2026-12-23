// How much of each account is used, as far as its provider says so in the headers of an answer. Numbers only, kept on this machine.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './state.ts';

/** One limit of an account. `long` ones are worth switching for; the others are over in a minute. */
export type Window = { name: string; used: number; reset: number; long: boolean };
const FILE = join(HOME, 'limits.json');
let known: Record<string, { at: number; windows: Window[]; rest?: number }> = {};
try { known = JSON.parse(readFileSync(FILE, 'utf8')) ?? {}; } catch { /* first start */ }
export const onLimits = new Set<() => void>();

let timer: NodeJS.Timeout | undefined;
const changed = () => {
  onLimits.forEach((f) => f());
  timer ??= setTimeout(() => { timer = undefined; mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(FILE, JSON.stringify(known), { mode: 0o600 }); }, 500);
  timer.unref();
};

export const clearLimits = () => { known = {}; changed(); };

const span = (min: number) => (min >= 10_080 ? '7 days' : min >= 1440 ? `${Math.round(min / 1440)} days` : min >= 60 ? `${Math.round(min / 60)} hours` : `${min} min`);
/** "1h2m3s", "250ms" or a number of seconds. */
const wait = (v: string) => { const n = Number(v); if (v && Number.isFinite(n)) return n * 1000; let ms = 0; for (const [, x, u] of v.matchAll(/([\d.]+)(ms|h|m|s)/g)) ms += Number(x) * { ms: 1, s: 1e3, m: 6e4, h: 36e5 }[u as 'ms']; return ms; };
const when = (v = '') => { const n = Number(v); if (v && Number.isFinite(n)) return n * 1000; const t = Date.parse(v); return Number.isFinite(t) ? t : 0; };

/** Reads the limits out of an answer's headers. */
export function read(headers: Record<string, string>, now = Date.now()): Window[] {
  const h: Record<string, string> = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])), out: Window[] = [];
  const add = (name: string, used: number, reset: number, long: boolean) => { if (Number.isFinite(used)) out.push({ name, used: Math.max(0, Math.min(1, used)), reset, long }); };
  // A Claude plan: anthropic-ratelimit-unified-5h-utilization
  for (const [k, v] of Object.entries(h)) {
    const m = /^anthropic-ratelimit-unified-(\d+)(h|d)-utilization$/.exec(k);
    if (m) add(span(Number(m[1]) * (m[2] === 'h' ? 60 : 1440)), Number(v), when(h[`anthropic-ratelimit-unified-${m[1]}${m[2]}-reset`]), true);
  }
  // A ChatGPT plan: x-codex-primary-used-percent
  for (const k of ['primary', 'secondary']) {
    const used = h[`x-codex-${k}-used-percent`], min = Number(h[`x-codex-${k}-window-minutes`]) || 0;
    if (used !== undefined && min) add(span(min), Number(used) / 100, when(h[`x-codex-${k}-reset-at`]) || now + (Number(h[`x-codex-${k}-reset-after-seconds`]) || 0) * 1000, true);
  }
  // Keys: what is left of this minute.
  if (!out.length) for (const [limit, left, reset] of [['anthropic-ratelimit-tokens-limit', 'anthropic-ratelimit-tokens-remaining', 'anthropic-ratelimit-tokens-reset'], ['x-ratelimit-limit-tokens', 'x-ratelimit-remaining-tokens', 'x-ratelimit-reset-tokens']] as const)
    if (Number(h[limit]) > 0 && h[left] !== undefined) add('This minute', 1 - Number(h[left]) / Number(h[limit]), limit.startsWith('x-') ? now + wait(h[reset] ?? '') : when(h[reset]), false);
  return out;
}

export function learn(provider: string, status: number, headers: Record<string, string>) {
  const windows = read(headers), after = status === 429 ? wait(headers['retry-after'] ?? '') : 0;
  if (!windows.length && !after) return;
  known[provider] = { at: Date.now(), windows: windows.length ? windows : known[provider]?.windows ?? [], rest: after ? Date.now() + after : known[provider]?.rest };
  changed();
}
/** The account said no. It rests until its fullest limit starts again, or for an hour. */
export function rest(provider: string) {
  const now = Date.now(), k = known[provider], full = windowsOf(provider).filter((w) => w.used >= 0.99 && w.reset > now).sort((a, b) => b.reset - a.reset)[0];
  known[provider] = { at: now, windows: k?.windows ?? [], rest: full?.reset ?? (k?.rest && k.rest > now + 60e3 ? k.rest : now + 3600e3) };
  changed();
}
export const rests = (provider: string) => (known[provider]?.rest ?? 0) > Date.now();
export const restsUntil = (provider: string) => (rests(provider) ? known[provider]!.rest! : 0);
/** A window that has started again since is empty. */
export const windowsOf = (provider: string): Window[] => (known[provider]?.windows ?? []).filter((w) => w.long || Date.now() - known[provider]!.at < 120e3).map((w) => (w.reset && w.reset < Date.now() ? { ...w, used: 0, reset: 0 } : w));
/** The fullest of the limits that matter, from 0 to 1. */
export const fullest = (provider: string) => Math.max(0, ...windowsOf(provider).filter((w) => w.long).map((w) => w.used));

/** Lets a request tell what is left. A ChatGPT plan does so only over plain HTTP, not over a WebSocket. */
export const watched = (options: any, provider: string) => ({
  ...(provider === 'openai-codex' && { transport: 'sse' }),
  onResponse: async (response: { status: number; headers: Record<string, string> }, model: any) => { try { learn(provider, response.status, response.headers); } catch { /* a header nobody can read is no reason to stop */ } await options?.onResponse?.(response, model); },
});
