// Models you run yourself: finds them, learns what they can and how much context fits, and makes them known to pi.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, totalmem } from 'node:os';
import { join } from 'node:path';
import type { ModelRuntime } from '@earendil-works/pi-coding-agent';
import { goodHost, run } from '../far/ssh.ts';
import { HOME } from '../home.ts';
import { get } from '../settings.ts';
import { keyOf, known, speak, type Known } from './speak.ts';
import { ask, hangUp, PORTS } from './wire.ts';

export type LocalModel = { provider: string; id: string; size?: number; loaded: boolean; memory?: number; window: number; sees: boolean; thinks: boolean; tools: boolean };
/** `at` is the machine, empty for this one. */
export type LocalServer = { provider: string; at: string; port: number; name: string; models: LocalModel[] };
/** A server of yours elsewhere, as you gave it, and how it stands. */
export type Away = { at: string; state: 'here' | 'looks' | 'gone'; text?: string };
type Runtime = Pick<ModelRuntime, 'registerProvider'> & Partial<Pick<ModelRuntime, 'unregisterProvider'>>;

const FILE = join(HOME, 'servers.json');
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 200;
/** `name` or `user@host` for SSH, or an address that starts with http. Nothing that could hold a password. */
export function goodServer(at: unknown): at is string {
  if (typeof at !== 'string') return false;
  if (!/^https?:/i.test(at)) return goodHost(at);
  try { const u = new URL(at); return /^https?:$/.test(u.protocol) && !u.username && !u.password && !u.search && !u.hash && at.length < 200; } catch { return false; }
}
let mine: string[] = [], kept: (LocalServer & { found: Found[] })[] = [], written = '';
/** Your servers, and what was last seen on any of them: a model you chose stays chosen until its server answers again. */
function reread() {
  mine = []; kept = [];
  try { const j = JSON.parse(readFileSync(FILE, 'utf8')); mine = [j.mine ?? []].flat().filter(goodServer); kept = [j.seen ?? []].flat().filter((s: any) => isText(s?.provider) && Array.isArray(s.found) && s.found.every((m: any) => isText(m?.id) && isText(m.known?.base) && (m.known.base.startsWith('ssh:') || /^https?:/.test(m.known.base)))); } catch { /* none yet */ }
}
reread();
function save() {
  const text = JSON.stringify({ mine, seen: kept }); if (text === written) return; written = text;
  mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(`${FILE}.new`, text, { mode: 0o600 }); renameSync(`${FILE}.new`, FILE);
}
/** What was there last time, before anything is asked. */
export function remember(runtime: Runtime) { for (const s of kept) if (s.at === '' || mine.some((w) => belongs(w, s))) register(runtime, s); }

const loopback = (host: string) => host === 'localhost' || host === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(host);
const portOf = (u: URL) => Number(u.port) || (u.protocol === 'https:' ? 443 : 80);

// ── how much context ──

/** Memory for one token of context, from the shape of the model. */
export function perToken(info: Record<string, any> | undefined, size: number) {
  const a = info?.['general.architecture'], v = (k: string) => info?.[`${a}.${k}`], layers = v('block_count'), kv = [v('attention.head_count_kv')].flat(), heads = v('attention.head_count');
  const wide = v('attention.key_length') ?? (v('embedding_length') && heads ? v('embedding_length') / [heads].flat()[0] : undefined);
  if (!layers || !kv[0] || !wide) return Math.max(60_000, size / 20_000);
  const all = kv.length > 1 ? kv.reduce((n: number, x: number) => n + x, 0) : layers * kv[0];
  return all * (wide + (v('attention.value_length') ?? wide)) * 2;
}
const STEPS = [8192, 16384, 32768, 65536, 131072, 262144];
/** The largest step that fits into memory next to the model. Above 64k only when you choose it: it is slow and rarely needed. */
export function fits(o: { size: number; most: number; each: number; memory?: { total: number; card?: number } }) {
  const own = get('local.context'); if (own !== 'auto') return Math.min(Number(own), o.most);
  const room = o.memory ? (o.memory.card ? o.memory.card * 0.92 : o.memory.total * 0.7) - o.size : undefined;
  const step = room === undefined ? 16384 : STEPS.filter((s) => s <= 65536 && s * o.each <= room).at(-1) ?? STEPS[0]!;
  return Math.min(step, o.most);
}

const memories = new Map<string, Promise<{ total: number; card?: number } | undefined>>();
const CARD = 'nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits';
function memoryOf(at: string) {
  if (!memories.has(at)) memories.set(at, (async () => {
    if (!at) {
      const card = process.platform === 'darwin' ? 0 : await new Promise<number>((ok) => execFile(CARD.split(' ')[0]!, CARD.split(' ').slice(1), { timeout: 3000 }, (e, out) => ok(e ? 0 : out.split('\n').reduce((n, l) => n + (parseInt(l) || 0), 0) * 2 ** 20)));
      return { total: totalmem(), ...(card && { card }) };
    }
    if (/^https?:/i.test(at)) return;
    const [total, ...cards] = (await run(at, `awk '/MemTotal/{print $2*1024}' /proc/meminfo 2>/dev/null || sysctl -n hw.memsize; ${CARD} 2>/dev/null || true`, { timeout: 15_000 })).trim().split('\n').map(Number);
    const card = cards.reduce((n, x) => n + (x || 0), 0) * 2 ** 20; return total ? { total, ...(card && { card }) } : undefined;
  })().catch(() => { memories.delete(at); return undefined; }));
  return memories.get(at)!;
}

// ── what a server has ──

type Found = LocalModel & { known: Known };
const shows = new Map<string, any>();
const big = (text: unknown) => { const m = /^([\d.]+)\s*([BMT])/i.exec(String(text ?? '')); return m ? Number(m[1]) * { B: 1e9, M: 1e6, T: 1e12 }[m[2]!.toUpperCase() as 'B'] : undefined; };
/** Few parameters or little context: such a model does better with fewer tools, and a slow machine starts sooner. */
const isSmall = (o: { params?: number; size?: number; window: number }) => { const own = get('local.tools'); return own === 'auto' ? o.window <= 16384 || (o.params ? o.params < 9e9 : o.size ? o.size < 6e9 : false) : own === 'few'; };

async function ollama(base: string, at: string, provider: string, tags: any): Promise<Found[]> {
  const ps = await ask(base, '/api/ps').catch(() => undefined), up = new Map<string, any>((ps?.models ?? []).map((m: any) => [m.name, m])), memory = await memoryOf(at);
  // Ollama passes models that end in "cloud" on to its own servers. They are not yours.
  const list = (tags.models as any[]).filter((m) => isText(m?.name) && !/[:-]cloud$/i.test(m.name) && !m.remote_host && !m.remote_model);
  return (await Promise.all(list.map(async (m): Promise<Found | undefined> => {
    const key = `${base} ${m.name} ${m.digest}`;
    if (!shows.has(key)) { const d = await ask(base, '/api/show', { body: JSON.stringify({ model: m.name }), ms: 8000 }).catch(() => undefined); if (d) shows.set(key, { capabilities: d.capabilities, info: Object.fromEntries(Object.entries(d.model_info ?? {}).filter(([k]) => !k.startsWith('tokenizer.'))), family: d.details?.family }); }
    const d = shows.get(key), can: string[] = d?.capabilities ?? m.capabilities ?? ['completion', 'tools'], info = d?.info, arch = info?.['general.architecture'];
    if (!can.includes('completion')) return;
    const size = m.size ?? 0, most = info?.[`${arch}.context_length`] ?? m.details?.context_length ?? 32768, window = fits({ size, most, each: perToken(info, size), memory });
    const think = !can.includes('thinking') ? undefined : /gpt-?oss/i.test(`${arch} ${m.name}`) ? 'levels' as const : info?.['general.finetune'] === 'Thinking' ? 'always' as const : 'switch' as const;
    return { provider, id: m.name, size, loaded: up.has(m.name), memory: up.get(m.name)?.size, window, sees: can.includes('vision'), thinks: !!think, tools: can.includes('tools'),
      known: { kind: 'ollama', base, window, think, small: isSmall({ params: info?.['general.parameter_count'] ?? big(m.details?.parameter_size), size, window }) } };
  }))).filter((m) => !!m);
}

async function studio(base: string, at: string, provider: string, data: any): Promise<Found[]> {
  const memory = await memoryOf(at), fresh = Array.isArray(data.models);
  return ((fresh ? data.models : data.data) as any[]).filter((m) => isText(fresh ? m?.key : m?.id) && /^(llm|vlm)$/.test(m.type)).map((m) => {
    const id: string = fresh ? m.key : m.id, up = fresh ? m.loaded_instances?.[0]?.config?.context_length : m.state === 'loaded' ? m.loaded_context_length : undefined, size = m.size_bytes ?? 0, most = m.max_context_length ?? 32768;
    const loaded = fresh ? !!m.loaded_instances?.length : m.state === 'loaded', window = up ?? (fresh ? fits({ size, most, each: perToken(undefined, size), memory }) : Math.min(8192, most));
    const how: string[] | undefined = m.capabilities?.reasoning?.allowed_options, think = how?.length ? 'always' as const : undefined;
    return { provider, id, size: size || undefined, loaded, window, sees: fresh ? !!m.capabilities?.vision : m.type === 'vlm', thinks: !!think, tools: fresh ? m.capabilities?.trained_for_tool_use !== false : true,
      known: { kind: 'openai', base, window, think, small: isSmall({ params: big(m.params_string), size, window }),
        // Left alone, LM Studio loads a model with far less context than it can have.
        ...(!loaded && fresh && { load: async () => { const now = (await ask(base, '/api/v1/models'))?.models?.find((x: any) => x.key === id); if (!now?.loaded_instances?.length) await ask(base, '/api/v1/models/load', { body: JSON.stringify({ model: id, context_length: window }), ms: 10 * 60_000 }); } }) } };
  });
}

async function other(base: string, provider: string, data: any[]): Promise<Found[]> {
  return Promise.all(data.filter((m) => isText(m?.id) && !/embed|rerank/i.test(m.id) && (m.architecture?.output_modalities ?? ['text']).includes('text')).map(async (m) => {
    const llama = m.owned_by === 'llamacpp' || !!m.status, up = !m.status || m.status.value === 'loaded';
    const props = llama && up ? await ask(base, m.status ? `/props?model=${encodeURIComponent(m.id)}&autoload=false` : '/props').catch(() => undefined) : undefined;
    const window = m.context_length ?? props?.default_generation_settings?.n_ctx ?? m.max_model_len ?? 16384, form = String(props?.chat_template ?? '');
    const think = /enable_thinking/.test(form) ? 'switch' as const : /<think>|reasoning_content/.test(form) ? 'always' as const : undefined, size = m.meta?.size;
    return { provider, id: m.id, size, loaded: up, window, sees: !!(props?.modalities?.vision ?? m.architecture?.input_modalities?.includes('image')), thinks: !!think, tools: true,
      known: { kind: 'openai' as const, base, window, think, progress: llama, small: isSmall({ params: m.meta?.n_params, size, window }) } };
  }));
}

/** Asks one address what runs there. Undefined: nothing that Waddle knows. */
async function at(base: string, where: string, port: number, provider: string, name: string): Promise<(LocalServer & { found: Found[] }) | undefined> {
  // All of them answer this one. Whatever else listens on such a port is asked nothing more.
  const o = where ? { ms: 15_000 } : {}, list = await ask(base, '/v1/models', o); if (!Array.isArray(list?.data)) return;
  const [tags, v1, v0] = await Promise.all(['/api/tags', '/api/v1/models', '/api/v0/models'].map((p) => ask(base, p, o).catch(() => undefined)));
  const [kind, found] = Array.isArray(tags?.models) && !tags.models.some((m: any) => m?.key) ? ['Ollama', await ollama(base, where, provider, tags)] as const
    : Array.isArray(v1?.models) && v1.models.every((m: any) => m?.key) ? ['LM Studio', await studio(base, where, provider, v1)] as const
    : Array.isArray(v0?.data) && v0.data.every((m: any) => m?.type) && v0.data.length ? ['LM Studio', await studio(base, where, provider, v0)] as const
    : [list.data[0]?.owned_by === 'vllm' ? 'vLLM' : list.data[0]?.owned_by === 'llamacpp' ? 'llama.cpp' : name, await other(base, provider, list.data)] as const;
  return { provider, at: where, port, name: kind, models: found.map(({ known: _, ...m }) => m), found };
}

const now = new Map<string, LocalServer>(), stands = new Map<string, Away>(), looking = new Map<string, Promise<void>>(), looked = new Map<string, number>();
const COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, NO = { minimal: null, low: null, high: null, xhigh: undefined, max: undefined };

function enter(runtime: Runtime, s: LocalServer & { found: Found[] }) {
  const { found, ...server } = s; now.set(s.provider, server);
  kept = [...kept.filter((x) => x.provider !== s.provider), { ...s, models: [], found: found.map((m) => ({ ...m, loaded: false, memory: undefined })) }].sort((a, b) => a.provider.localeCompare(b.provider));
  register(runtime, s);
}
function register(runtime: Runtime, { provider, at, found }: LocalServer & { found: Found[] }) {
  if (!found.length) return;
  for (const m of found) known.set(keyOf(m), m.known);
  runtime.registerProvider(provider, {
    name: at || 'Local', baseUrl: found[0]!.known.base, apiKey: 'local', api: 'waddle-local', streamSimple: speak as any,
    models: found.map((m) => ({ id: m.id, name: m.id, reasoning: m.thinks, input: m.sees ? ['text', 'image'] : ['text'], cost: COST, contextWindow: m.window, maxTokens: Math.min(16384, Math.floor(m.window / 2)),
      ...(m.thinks && { thinkingLevelMap: m.known.think === 'levels' ? { off: null, minimal: null } : m.known.think === 'always' ? { off: null, ...NO } : NO }) })),
  } as any);
}

/** This machine, now. */
async function here(runtime: Runtime) {
  await Promise.all(PORTS.map(async ([port, name]) => { const provider = `local-${port}`, s = await at(`http://127.0.0.1:${port}`, '', port, provider, name).catch(() => undefined); if (s) enter(runtime, s); else now.delete(provider); }));
  save();
}
const belongs = (where: string, s: LocalServer) => { if (!/^https?:/i.test(where)) return s.at === where; const u = new URL(where); return loopback(u.hostname) ? !s.at && s.port === portOf(u) : s.at === u.host; };
const stateOf = (where: string) => JSON.stringify([stands.get(where), [...now.values()].filter((s) => belongs(where, s))]);
/** One of your servers elsewhere. Its provider never starts with "local-": what goes there leaves this machine. */
function there(runtime: Runtime, where: string, changed: () => void, anew = true) {
  if (looking.has(where)) return looking.get(where)!;
  if (!anew && Date.now() - (looked.get(where) ?? 0) < 30_000) return Promise.resolve();
  const before = stateOf(where);
  const url = /^https?:/i.test(where) ? new URL(where) : undefined, own = !!url && loopback(url.hostname);
  const ports: [number, string, string][] = url ? [[portOf(url), 'Server', url.href.replace(/\/(?:v1\/?)?$/, '')]] : PORTS.map(([port, name]) => [port, name, `ssh://${where}/${port}`]);
  if (!stands.has(where)) stands.set(where, { at: where, state: 'looks' });
  const work = (async () => {
    let error: any; const all = await Promise.all(ports.map(async ([port, name, base]) => { const provider = own ? `local-${port}` : `away-${(url?.hostname ?? where).replace(/[^\w.-]/g, '-')}-${port}`; try { const s = await at(base, own ? '' : url ? url.host : where, port, provider, name); if (s) enter(runtime, s); else now.delete(provider); return s; } catch (e) { now.delete(provider); error ??= e; return; } }));
    // SSH closes the way to a port where nothing listens. Only when all fail is it the machine.
    const any = all.some(Boolean), dead = error && !/ECONNRESET|socket hang up/i.test(`${error.code} ${error.message}`);
    stands.set(where, any ? { at: where, state: 'here' } : { at: where, state: 'gone', text: dead ? /ECONNREFUSED|ABORT_ERR|EHOSTUNREACH|ETIMEDOUT/.test(error.code) || error.errors ? 'Nothing answers there' : String(error.message ?? error).slice(0, 200) : 'No model server runs there' });
  })().finally(() => { looking.delete(where); looked.set(where, Date.now()); if (!mine.includes(where)) return void stands.delete(where); save(); if (stateOf(where) !== before) changed(); });
  looking.set(where, work); return work;
}

/** Looks here, which takes a moment, and starts to look elsewhere, which may take longer: `changed` tells when that is known. */
export async function discover(runtime: Runtime, changed: () => void = () => {}, anew = false) {
  for (const w of mine) void there(runtime, w, changed, anew);
  await here(runtime); return servers();
}
export const answers = (provider: string) => now.has(provider);
export const servers = () => [...now.values()].sort((a, b) => Number(!!a.at) - Number(!!b.at));
/** The server a provider stands for, as you gave it. */
export const serverOf = (provider: string) => { const s = now.get(provider) ?? kept.find((x) => x.provider === provider); return s ? mine.find((w) => belongs(w, s)) ?? s.at : ''; };
export const away = (): Away[] => mine.map((w) => stands.get(w) ?? { at: w, state: 'looks' });

export async function add(runtime: Runtime, where: string, changed: () => void) {
  where = where.trim().replace(/\/+$/, ''); if (!goodServer(where)) throw new Error('Use a machine from your SSH settings, or an address such as http://10.0.0.4:11434');
  if (mine.includes(where)) return;
  mine.push(where); await there(runtime, where, () => {});
  const s = stands.get(where); if (s?.state === 'gone') { mine = mine.filter((w) => w !== where); kept = kept.filter((x) => !belongs(where, x)); stands.delete(where); if (!/^https?:/i.test(where)) hangUp(where); save(); throw new Error(s.text); }
  save(); changed();
}
export function remove(runtime: Runtime, where: string, changed: () => void) {
  kept = kept.filter((s) => !belongs(where, s)); mine = mine.filter((w) => w !== where); save(); stands.delete(where); memories.delete(where); if (!/^https?:/i.test(where)) hangUp(where);
  for (const s of [...now.values()]) if (belongs(where, s)) { now.delete(s.provider); for (const m of s.models) known.delete(keyOf(m)); runtime.unregisterProvider?.(s.provider); }
  changed();
}

/** Memory that programs can still get, as macOS counts it. */
function available(): Promise<number | null> {
  return new Promise((ok) => execFile('/usr/bin/vm_stat', { timeout: 2000 }, (e, out) => {
    if (e) return ok(null);
    const page = +(/page size of (\d+)/.exec(out)?.[1] ?? 16384), n = (k: string) => +(new RegExp(`${k}:\\s+(\\d+)`).exec(out)?.[1] ?? 0);
    ok((n('Pages free') + n('Pages inactive') + n('Pages speculative') + n('Pages purgeable')) * page);
  }));
}
export async function machine() {
  return { total: totalmem(), free: await available(), load: Math.min(1, loadavg()[0]! / cpus().length), chip: cpus()[0]?.model ?? '', own: process.memoryUsage.rss() };
}
