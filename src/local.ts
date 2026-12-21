// Models on this machine: finds them, makes them known to pi, and watches them.
import { execFile } from 'node:child_process';
import { cpus, loadavg, totalmem } from 'node:os';
import type { ModelRuntime } from '@earendil-works/pi-coding-agent';

/** Where Ollama, llama.cpp and LM Studio listen. */
const PORTS: [number, string][] = [[11434, 'Ollama'], [9931, 'llama.cpp'], [8080, 'llama.cpp'], [1234, 'LM Studio']];
export type LocalModel = { provider: string; id: string; size?: number; loaded: boolean; memory?: number };
export type LocalServer = { port: number; name: string; models: LocalModel[] };

async function get(port: number, path: string, ms = 700): Promise<any> {
  try { const r = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(ms), redirect: 'error' }); return r.ok ? await r.json() : undefined; } catch { return undefined; }
}
const text = (v: unknown): v is string => typeof v === 'string' && v.length < 200;

export async function look(): Promise<LocalServer[]> {
  const found = await Promise.all(PORTS.map(async ([port, name]) => {
    const body = await get(port, '/v1/models');
    if (!Array.isArray(body?.data)) return;
    // Ollama passes models that end in "cloud" on to its own servers. They are not local.
    const ids: string[] = body.data.map((m: any) => m?.id).filter((id: unknown) => text(id) && !/[:-]cloud$/i.test(id) && !/embed/i.test(id));
    const [tags, ps] = name === 'Ollama' ? await Promise.all([get(port, '/api/tags'), get(port, '/api/ps')]) : [];
    const size = new Map<string, number>((tags?.models ?? []).map((m: any) => [m.name, m.size])), up = new Map<string, number>((ps?.models ?? []).map((m: any) => [m.name, m.size]));
    return { port, name, models: ids.map((id) => ({ provider: `local-${port}`, id, size: size.get(id), loaded: name === 'Ollama' ? up.has(id) : true, memory: up.get(id) })) };
  }));
  return found.filter((s) => !!s);
}

export async function discover(runtime: Pick<ModelRuntime, 'registerProvider'>) {
  const servers = await look();
  for (const { port, models } of servers) {
    if (!models.length) continue;
    runtime.registerProvider(`local-${port}`, {
      name: 'Local', baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'local', api: 'openai-completions',
      models: models.map(({ id }) => ({ id, name: id, reasoning: false, input: ['text'], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 32768, maxTokens: 8192, compat: { supportsDeveloperRole: false, supportsStore: false } })),
    } as any);
  }
  return servers;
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
