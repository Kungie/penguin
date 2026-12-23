// The huddle: context in rings, like penguins in the cold. The core never moves. Recent turns stand close and keep every word.
// Older turns stand further out with their long tool output folded. What is outside is a note, and comes back in when called.
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { get } from '../settings.ts';
import { idOf } from '../state.ts';
import { core, list } from './rookery.ts';

const LONG = 1200, KEEP = 400;
const chars = (v: unknown): number => (typeof v === 'string' ? v.length : v && typeof v === 'object' ? (Array.isArray(v) ? v : Object.values(v)).reduce((n: number, x) => n + chars(x), 0) : v === undefined || v === null ? 0 : 4);
export const tokens = (v: unknown) => Math.ceil(chars(v) / 3.7);

/** Where the older turns end. It moves in steps of four turns, so that the provider's cache of the start stays good. */
export function border(messages: readonly { role: string }[], near: number) {
  const turns = messages.flatMap((m, i) => (m.role === 'user' ? [i] : []));
  const old = Math.floor((turns.length - near) / 4) * 4;
  return old > 0 ? turns[old]! : 0;
}

export function fold<T extends { role: string; content?: any }>(messages: readonly T[], until: number): T[] {
  return messages.map((m, i) => {
    if (i >= until || m.role !== 'toolResult' || !Array.isArray(m.content)) return m;
    let changed = false;
    const content = m.content.map((b: any) => {
      if (b.type !== 'text' || b.text.length <= LONG) return b;
      changed = true;
      return { ...b, text: `${b.text.slice(0, KEEP)}\n[… ${b.text.length - KEEP} characters folded. Run the tool again if you need them.]` };
    });
    return changed ? { ...m, content } : m;
  });
}

export type Ring = { id: 'rules' | 'notes' | 'near' | 'far'; name: string; tokens: number; detail: string };
type Seen = { messages: readonly any[]; until: number; system: string; tools: number };
const seen = new Map<string, Seen>();

/** The rings of a session, scaled to what the provider really counted. */
export function rings(session: string, cwd: string, used: number | null | undefined): Ring[] {
  const s = seen.get(session);
  const memory = tokens(core(cwd)) + tokens(list(cwd).slice(0, 30).map((n) => n.title));
  const near = s ? tokens(s.messages.slice(s.until).map((m) => m.content ?? m.summary)) : 0, far = s ? tokens(s.messages.slice(0, s.until).map((m) => m.content ?? m.summary)) : 0;
  const rules = s ? Math.max(0, tokens(s.system) - memory) + s.tools : 0;
  const sum = rules + memory + near + far, k = used && sum ? used / sum : 1;
  const n = (x: number) => Math.round(x * k), turns = (list: readonly any[]) => list.filter((m) => m.role === 'user').length;
  const word = (t: number) => `${t} ${t === 1 ? 'turn' : 'turns'}`;
  return [
    { id: 'rules', name: 'Rules', tokens: n(rules), detail: 'system prompt and tools' },
    { id: 'notes', name: 'Notes', tokens: n(memory), detail: core(cwd) ? 'core.md and titles' : 'titles' },
    { id: 'near', name: 'Recent', tokens: n(near), detail: s ? `${word(turns(s.messages.slice(s.until)))}, every word` : 'every word' },
    { id: 'far', name: 'Older', tokens: n(far), detail: s ? `${word(turns(s.messages.slice(0, s.until)))}, folded` : 'folded' },
  ];
}
export const forget = (session: string) => { seen.delete(session); };

export function huddle(pi: ExtensionAPI) {
  const borders = new Map<string, number>();
  const settle = (ctx: any) => { borders.delete(idOf(ctx)); };
  pi.on('session_compact', (_e, ctx) => settle(ctx));
  pi.on('session_tree', (_e, ctx) => settle(ctx));
  pi.on('context', (event, ctx) => {
    const id = idOf(ctx), percent = ctx.getContextUsage()?.percent ?? 0, near = get<number>('huddle.near');
    // Once folded, a turn stays folded.
    const until = Math.max(borders.get(id) ?? 0, percent >= get<number>('huddle.fold') ? border(event.messages as any[], near) : 0);
    const at = Math.min(until, event.messages.length);
    borders.set(id, at);
    const messages = at ? fold(event.messages as any[], at) : event.messages;
    seen.set(id, { messages, until: at, system: ctx.getSystemPrompt(), tools: pi.getAllTools().filter((t) => pi.getActiveTools().includes(t.name)).reduce((n, t) => n + tokens([t.name, t.description, t.parameters]), 0) });
    return at ? { messages } : undefined;
  });
}
