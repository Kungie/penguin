// One way to ask, wherever Penguin runs: a list in the terminal, a card in the app, a friend's screen in a shared session.
import type { ExtensionContext } from '@earendil-works/pi-coding-agent';
import { idOf } from './state.ts';
import { pick, type Row } from './ui/list.ts';

export type Question = { title?: string; body?: string; selected?: number; typed?: string; diff?: boolean };
export type Asker = (rows: { name: string; note?: string; key?: string }[], question: Question, signal?: AbortSignal) => Promise<number | undefined>;

const askers = new Map<string, Asker>();
/** The app answers for its sessions here. Agents get the asker of the session they work for. */
export const answerFor = (session: string, asker: Asker | undefined) => { asker ? askers.set(session, asker) : askers.delete(session); };
export const askerOf = (session: string) => askers.get(session);

export async function ask<T>(ctx: ExtensionContext, rows: Row<T>[], question: Question = {}): Promise<T | undefined> {
  const asker = askers.get(idOf(ctx));
  if (asker) {
    const at = await asker(rows.map(({ name, note, key }) => ({ name, note, key })), question, ctx.signal);
    return at === undefined ? undefined : rows[at]?.value;
  }
  return ctx.mode === 'tui' ? pick(ctx, rows, question) : undefined;
}
export const canAsk = (ctx: ExtensionContext) => askers.has(idOf(ctx)) || ctx.mode === 'tui';
