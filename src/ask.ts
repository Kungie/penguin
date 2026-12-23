// One way to ask, wherever Waddle runs: a list in the terminal, a card in the app, a friend's screen in a shared session.
import type { ExtensionContext } from '@earendil-works/pi-coding-agent';
import { idOf } from './state.ts';
import { pick, words, type Row } from './ui/list.ts';

export type Question = { title?: string; body?: string; selected?: number; typed?: string; diff?: boolean; /** More than one row can be right. */ many?: boolean; /** An answer in your own words counts. */ words?: boolean; /** Which question of how many. */ step?: [number, number] };
export type Choice = { at: number[]; text?: string; back?: boolean };
export type Asker = (rows: { name: string; note?: string; key?: string }[], question: Question, signal?: AbortSignal) => Promise<number | Choice | undefined>;

const askers = new Map<string, Asker>();
/** The app answers for its sessions here. Agents get the asker of the session they work for. */
export const answerFor = (session: string, asker: Asker | undefined) => { asker ? askers.set(session, asker) : askers.delete(session); };
export const askerOf = (session: string) => askers.get(session);

export async function ask<T>(ctx: ExtensionContext, rows: Row<T>[], question: Question = {}): Promise<T | undefined> {
  const asker = askers.get(idOf(ctx));
  if (asker) {
    const at = await asker(rows.map(({ name, note, key }) => ({ name, note, key })), question, ctx.signal);
    return typeof at === 'number' ? rows[at]?.value : undefined;
  }
  return ctx.mode === 'tui' ? pick(ctx, rows, question) : undefined;
}
/** A question with more than one way to answer: several rows, or your own words. */
export async function choose(ctx: ExtensionContext, rows: { name: string; note?: string }[], q: Question): Promise<Choice | undefined> {
  const asker = askers.get(idOf(ctx));
  if (asker) { const a = await asker(rows.map((r, i) => ({ ...r, key: String(i + 1) })), q, ctx.signal); return typeof a === 'number' ? { at: [a] } : a; }
  if (ctx.mode !== 'tui') return undefined;
  const on = new Set<number>(), title = q.step ? `${q.title}  ${q.step[0]} of ${q.step[1]}` : q.title;
  for (;;) {
    const at = await pick<number>(ctx, [...rows.map((r, i) => ({ name: q.many ? `${on.has(i) ? '×' : '·'} ${r.name}` : r.name, note: r.note, value: i })), { name: 'Something else', value: -1 }, ...(q.many ? [{ name: 'Done', value: -2 }] : [])], { title });
    if (at === undefined) return undefined;
    if (at === -1) { const text = (await words(ctx, q.title ?? ''))?.trim(); if (text) return { at: [...on], text }; continue; }
    if (at === -2) return { at: [...on] };
    if (!q.many) return { at: [at] };
    on.has(at) ? on.delete(at) : on.add(at);
  }
}
export const canAsk = (ctx: ExtensionContext) => askers.has(idOf(ctx)) || ctx.mode === 'tui';
