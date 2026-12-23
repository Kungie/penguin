// What each answer cost, in tokens, money and time. Kept on this machine; numbers only.
import { appendFileSync, createReadStream, existsSync, mkdirSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { familyOf, type Family } from './family.ts';
import { fullest } from './limits.ts';
import { get } from './settings.ts';
import { HOME, idOf } from './state.ts';

export type Spent = { at: number; session: string; provider: string; model: string; in: number; out: number; read: number; write: number; cost: number; plan: boolean; ms: number; who?: string };
export type Ran = { at: number; run: number; tools: number };
const FILE = join(HOME, 'usage.jsonl');

const append = (o: object) => { mkdirSync(HOME, { recursive: true, mode: 0o700 }); appendFileSync(FILE, JSON.stringify(o) + '\n', { mode: 0o600 }); };

let runs: number[] | undefined;
export const clearUsage = () => { rmSync(FILE, { force: true }); runs = undefined; };
async function* rows(): AsyncGenerator<any> {
  if (!existsSync(FILE)) return;
  for await (const line of createInterface({ input: createReadStream(FILE), crlfDelay: Infinity })) { try { yield JSON.parse(line); } catch { /* a cut line */ } }
}

/** Whose account is in use for a session, when it is not yours. */
export const payerName = new Map<string, string>();

/** Writes down what an answer cost, also one that is not part of the conversation. */
export function spent(ctx: ExtensionContext, m: any) {
  if (m.role !== 'assistant' || !m.usage || !(m.usage.input || m.usage.output)) return;
  const who = payerName.get(idOf(ctx));
  append({ at: Date.now(), session: idOf(ctx), provider: m.provider, model: m.model, in: m.usage.input, out: m.usage.output, read: m.usage.cacheRead, write: m.usage.cacheWrite, cost: who ? 0 : m.usage.cost?.total ?? 0, plan: ctx.modelRegistry.isUsingOAuth(ctx.model ?? m), ms: m.durationMs ?? Date.now() - m.timestamp, ...(who && { who }) } satisfies Spent);
}

export function usage(pi: ExtensionAPI) {
  let started = 0, tools = 0;
  pi.on('agent_start', () => { started = Date.now(); tools = 0; });
  pi.on('tool_execution_end', () => { tools++; });
  pi.on('message_end', (event, ctx) => spent(ctx, event.message));
  pi.on('agent_settled', () => {
    if (!started) return;
    const run = Date.now() - started; started = 0;
    append({ at: Date.now(), run, tools } satisfies Ran);
    runs?.push(run);
  });
}

export type Summary = { days: { day: string; by: Record<string, number>; tokens: Record<string, number> }[]; models: { provider: string; model: string; family: string; cost: number; in: number; out: number; cached: number; answers: number; plan: boolean; speed: number }[]; today: number; week: number; month: number; tokens: { today: number; week: number; month: number }; paidByOthers: number; forecast: number | null; perAnswer: number; forecastTokens: number | null; perAnswerTokens: number };

export async function summary(days = 30, session?: string): Promise<Summary> {
  const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const from = new Date(start); from.setDate(from.getDate() - days + 1);
  const weekAgo = new Date(start); weekAgo.setDate(weekAgo.getDate() - 6);
  const table = new Map<string, Summary['days'][number]>();
  for (let i = 0; i < days; i++) { const d = new Date(from); d.setDate(d.getDate() + i); table.set(day(+d), { day: day(+d), by: {}, tokens: {} }); }
  const models = new Map<string, Summary['models'][number] & { ms: number }>();
  const tokens = { today: 0, week: 0, month: 0 };
  let today = 0, week = 0, month = 0, others = 0, answers = 0, first = Infinity;
  for await (const r of rows()) {
    if (!r.model || r.at < +from || (session && r.session !== session)) continue;
    if (r.who) { others++; continue; }
    const family = familyOf(r.provider) ?? r.provider, d = table.get(day(r.at)), n = r.in + r.out + r.read + r.write;
    if (d) { d.by[family] = (d.by[family] ?? 0) + r.cost; d.tokens[family] = (d.tokens[family] ?? 0) + n; }
    month += r.cost; tokens.month += n; answers++; first = Math.min(first, r.at);
    if (r.at >= +weekAgo) { week += r.cost; tokens.week += n; }
    if (r.at >= +start) { today += r.cost; tokens.today += n; }
    const key = `${r.provider}/${r.model}`;
    const m = models.get(key) ?? { provider: r.provider, model: r.model, family, cost: 0, in: 0, out: 0, cached: 0, answers: 0, plan: r.plan, speed: 0, ms: 0 };
    m.cost += r.cost; m.in += r.in + r.write; m.out += r.out; m.cached += r.read; m.answers++; m.ms += r.ms; m.plan = r.plan;
    models.set(key, m);
  }
  const span = Math.max(1, Math.ceil((Date.now() - first) / 864e5));
  return {
    days: [...table.values()], today, week, month, tokens, paidByOthers: others, perAnswer: answers ? month / answers : 0, perAnswerTokens: answers ? tokens.month / answers : 0,
    // Less than three days say nothing about a month.
    forecast: answers && span >= 3 ? (month / Math.min(span, days)) * 30 : null,
    forecastTokens: answers && span >= 3 ? (tokens.month / Math.min(span, days)) * 30 : null,
    models: [...models.values()].map(({ ms, ...m }) => ({ ...m, speed: ms ? Math.round(m.out / (ms / 1000)) : 0 })).sort((a, b) => b.cost - a.cost || b.out - a.out),
  };
}

/** Tokens of each family in the last seven days. Read again at most every five seconds. */
let weekly: { at: number; by: Promise<Record<string, number>> } | undefined;
export function sevenDays() {
  if (!weekly || Date.now() - weekly.at > 5000) weekly = { at: Date.now(), by: (async () => {
    const by: Record<string, number> = {}, from = Date.now() - 7 * 864e5;
    for await (const r of rows()) if (r.model && !r.who && r.at >= from) { const f = familyOf(r.provider); if (f) by[f] = (by[f] ?? 0) + r.in + r.out + r.read + r.write; }
    return by;
  })() };
  return weekly.by;
}
/** The limit you set yourself, and how much of it is used. */
export async function budget(family: Family | undefined) {
  const limit = family && family !== 'local' ? get<number>(`budget.${family}`) * 1e6 : 0;
  return limit ? { limit, used: ((await sevenDays())[family!] ?? 0) / limit } : undefined;
}
/** How much of an account is used, from 0 to 1: the provider's word or your own limit, whichever is closer. */
export const share = async (provider: string) => Math.max(fullest(provider), (await budget(familyOf(provider)))?.used ?? 0);

/** How long the rest may take, from the steps already done, or else from earlier runs that took at least this long. */
export async function left(elapsed: number, steps?: { done: number; all: number }): Promise<number | null> {
  if (steps && steps.done >= 1 && steps.all > steps.done) return (elapsed / steps.done) * (steps.all - steps.done);
  if (!runs) { runs = []; for await (const r of rows()) if (r.run) runs.push(r.run); runs = runs.slice(-300); }
  const longer = runs.filter((r) => r > elapsed).sort((a, b) => a - b);
  return longer.length >= 5 ? longer[longer.length >> 1]! - elapsed : null;
}
