// /model and /login: Claude, ChatGPT, Gemini, or a model on this machine.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { PREFERRED, PROVIDERS } from '../family.ts';
import { discover, remember } from '../local/find.ts';
import { isLocal } from '../membrane/guard.ts';
import { familyName } from '../settings.ts';
import { ask } from '../ask.ts';
import type { Row } from '../ui/list.ts';

type Family = { name: string; providers: string[]; login: string };
export const FAMILIES: Family[] = Object.entries(PROVIDERS).map(([id, providers]) => ({ name: familyName(id), providers, login: providers[0]! }));

type Model = NonNullable<ExtensionContext['model']>;
type Login = (provider?: string) => void;

export function label(model: Model | undefined) {
  if (!model || model.provider === 'unknown') return 'no model';
  if (isLocal(model)) return model.id;
  return (model.name ?? model.id).replace(/^Claude /, '').replace(/ \(latest\)$/, '');
}

let remembered = false;
/** Finds models on this machine and makes them known to pi. Those of your servers elsewhere stand under Other. */
export async function findLocal(pi: ExtensionAPI, ctx: ExtensionContext): Promise<Model[]> {
  const runtime = { registerProvider: (name: string, config: any) => pi.registerProvider(name, config) } as any;
  if (!remembered) { remembered = true; remember(runtime); }
  return (await discover(runtime)).filter((s) => !s.at).flatMap((s) => s.models.flatMap((m) => ctx.modelRegistry.find(m.provider, m.id) ?? [])) as Model[];
}

async function choose(pi: ExtensionAPI, ctx: ExtensionContext, models: Model[], typed: string) {
  const current = ctx.model;
  const rows: Row<Model>[] = models.map((m) => ({ name: m.name || m.id, note: `${Math.round(m.contextWindow / 1000)}k context`, value: m }));
  const at = models.findIndex((m) => m.id === current?.id && m.provider === current?.provider);
  const model = models.length === 1 ? models[0] : await ask(ctx, rows, { selected: Math.max(0, at), typed });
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
  await findLocal(pi, ctx);
  const available = ctx.modelRegistry.getAvailable() as Model[];
  const of = (f: Family) => { for (const p of f.providers) { const list = available.filter((m) => m.provider === p); if (list.length) return list; } return []; };
  const rows: Row<Family | 'local' | 'other'>[] = FAMILIES.map((f) => ({ name: f.name, note: of(f).length ? 'signed in' : 'sign in', value: f }));
  rows.push({ name: 'Local', note: 'on this machine', value: 'local' });
  const known = new Set(FAMILIES.flatMap((f) => f.providers));
  const other = available.filter((m) => !known.has(m.provider) && !m.provider.startsWith('local-'));
  if (other.length) rows.push({ name: 'Other', note: 'from your own setup', value: 'other' });
  const selected = Math.max(0, FAMILIES.findIndex((f) => f.providers.includes(ctx.model?.provider ?? '')));
  const choice = await ask(ctx, rows, { typed: '/model', selected });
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
  const choice = await ask<string>(ctx, [
    ...FAMILIES.map((f) => ({ name: f.name, note: { Claude: 'Pro or Max, billed as extra usage', ChatGPT: 'Plus or Pro', Gemini: 'Google AI Ultra, renews every 7 days' }[f.name], value: f.login })),
    { name: 'Other', note: 'API key or another provider', value: '' },
  ], { typed: '/login' });
  if (choice !== undefined) login(choice || undefined);
}
