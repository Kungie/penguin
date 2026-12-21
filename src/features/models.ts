// /model and /login: Claude, ChatGPT, Gemini, or a model on this machine.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { isLocal } from '../membrane/guard.ts';
import { pick, type Row } from '../ui/list.ts';

type Family = { name: string; providers: string[]; login: string };
export const FAMILIES: Family[] = [
  { name: 'Claude', providers: ['anthropic'], login: 'anthropic' },
  { name: 'ChatGPT', providers: ['openai-codex', 'openai'], login: 'openai-codex' },
  { name: 'Gemini', providers: ['google-ai-ultra', 'google'], login: 'google-ai-ultra' },
];
const PREFERRED: Record<string, string> = { anthropic: 'claude-opus-5-5', 'openai-codex': 'gpt-6.2-sol', openai: 'gpt-6.2-sol' };
/** Where Ollama, llama.cpp and LM Studio listen. */
const PORTS = [11434, 9931, 8080, 1234];

type Model = NonNullable<ExtensionContext['model']>;
type Login = (provider?: string) => void;

export function label(model: Model | undefined) {
  if (!model || model.provider === 'unknown') return 'no model';
  if (isLocal(model)) return model.id;
  return FAMILIES.find((f) => f.providers.includes(model.provider))?.name ?? model.name ?? model.id;
}

async function serverModels(port: number) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/models`, { signal: AbortSignal.timeout(700), redirect: 'error' });
    const body: any = await res.json();
    return (Array.isArray(body?.data) ? body.data : []).map((m: any) => m?.id).filter((id: unknown): id is string => typeof id === 'string' && !/[:-]cloud$/i.test(id) && !/embed/i.test(id));
  } catch { return []; }
}

/** Finds models on this machine and makes them known to pi. */
export async function findLocal(pi: ExtensionAPI, ctx: ExtensionContext): Promise<Model[]> {
  const found = await Promise.all(PORTS.map(async (port) => ({ port, ids: await serverModels(port) })));
  const out: Model[] = [];
  for (const { port, ids } of found) {
    if (!ids.length) continue;
    const provider = `local-${port}`;
    pi.registerProvider(provider, {
      name: 'Local', baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'local', api: 'openai-completions',
      models: ids.map((id: string) => ({ id, name: id, reasoning: false, input: ['text'], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 32768, maxTokens: 8192, compat: { supportsDeveloperRole: false, supportsStore: false } })),
    } as any);
    for (const id of ids) { const m = ctx.modelRegistry.find(provider, id); if (m) out.push(m as Model); }
  }
  return out;
}

async function choose(pi: ExtensionAPI, ctx: ExtensionContext, models: Model[], typed: string) {
  const current = ctx.model;
  const rows: Row<Model>[] = models.map((m) => ({ name: m.name || m.id, note: `${Math.round(m.contextWindow / 1000)}k context`, value: m }));
  const at = models.findIndex((m) => m.id === current?.id && m.provider === current?.provider);
  const model = models.length === 1 ? models[0] : await pick(ctx, rows, { selected: Math.max(0, at), typed });
  if (!model) return false;
  if (await pi.setModel(model)) return true;
  ctx.ui.notify('This model is not signed in. Use /login', 'warning');
  return false;
}

export async function chooseLocal(pi: ExtensionAPI, ctx: ExtensionContext) {
  const models = await findLocal(pi, ctx);
  if (models.length) return choose(pi, ctx, models, '/model');
  ctx.ui.notify('No local model is running. Start Ollama, llama.cpp or LM Studio first', 'warning');
  return false;
}

export async function chooseModel(pi: ExtensionAPI, ctx: ExtensionContext, login: Login) {
  const available = ctx.modelRegistry.getAvailable() as Model[];
  const of = (f: Family) => { for (const p of f.providers) { const list = available.filter((m) => m.provider === p); if (list.length) return list; } return []; };
  const rows: Row<Family | 'local' | 'other'>[] = FAMILIES.map((f) => ({ name: f.name, note: of(f).length ? 'signed in' : 'sign in', value: f }));
  rows.push({ name: 'Local', note: 'on this machine', value: 'local' });
  const known = new Set(FAMILIES.flatMap((f) => f.providers));
  const other = available.filter((m) => !known.has(m.provider) && !m.provider.startsWith('local-'));
  if (other.length) rows.push({ name: 'Other', note: 'from your own setup', value: 'other' });
  const selected = Math.max(0, FAMILIES.findIndex((f) => f.providers.includes(ctx.model?.provider ?? '')));
  const choice = await pick(ctx, rows, { typed: '/model', selected });
  if (!choice) return;
  if (choice === 'local') return void (await chooseLocal(pi, ctx));
  if (choice === 'other') return void (await choose(pi, ctx, other, '/model'));
  const models = of(choice);
  if (!models.length) return login(choice.login);
  const best = models.findIndex((m) => m.id === PREFERRED[m.provider]);
  if (best > 0) models.unshift(...models.splice(best, 1));
  await choose(pi, ctx, models, `/model ${choice.name}`);
}

export async function chooseLogin(ctx: ExtensionContext, login: Login) {
  const choice = await pick<string>(ctx, [
    ...FAMILIES.map((f) => ({ name: f.name, note: { Claude: 'Pro or Max, billed as extra usage', ChatGPT: 'Plus or Pro', Gemini: 'Google AI Ultra, renews every 7 days' }[f.name], value: f.login })),
    { name: 'Other', note: 'API key or another provider', value: '' },
  ], { typed: '/login' });
  if (choice !== undefined) login(choice || undefined);
}
