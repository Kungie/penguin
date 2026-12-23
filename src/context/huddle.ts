// The huddle: context in rings, like penguins in the cold. The core never moves. Recent turns stand close and keep every word.
// Older turns stand further out with their long tool output folded. What is outside is a note, and comes back in when called.
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { get } from '../settings.ts';
import { idOf } from '../state.ts';
import { core, index } from './rookery.ts';

const LONG = 1200, KEEP = 400, /** Tokens from which old output is folded, however large the model's context is. */ FULL = 80_000, /** A fold costs the cache of what follows, so it has to free this much. */ WORTH = 15_000, /** Results of the turn that runs which stay as they are. */ FRESH = 24;
const chars = (v: unknown): number => (typeof v === 'string' ? v.length : v && typeof v === 'object' ? (Array.isArray(v) ? v : Object.values(v)).reduce((n: number, x) => n + chars(x), 0) : v === undefined || v === null ? 0 : 4);
export const tokens = (v: unknown) => Math.ceil(chars(v) / 3.7);

/** Where the older turns end. It moves in steps of four turns, so that the provider's cache of the start stays good. */
export function border(messages: readonly { role: string }[], near: number) {
  const turns = messages.flatMap((m, i) => (m.role === 'user' ? [i] : []));
  const old = Math.floor((turns.length - near) / 4) * 4;
  return old > 0 ? turns[old]! : 0;
}

/** In one long turn the same: all but the newest results may be folded, moving in steps of half as many. */
export function reach(messages: readonly { role: string }[], from: number) {
  const results = messages.flatMap((m, i) => (i >= from && m.role === 'toolResult' ? [i] : [])), old = Math.floor((results.length - FRESH) / (FRESH / 2)) * (FRESH / 2);
  return old > 0 ? results[old]! : from;
}
/** Files read or written after a place: an older look at them is out of date. */
function later(messages: readonly any[], until: number) {
  const calls = new Map<string, string>(), last = new Map<string, number>();
  messages.forEach((m, i) => { if (m.role === 'assistant' && Array.isArray(m.content)) for (const b of m.content) if (b.type === 'toolCall' && /^(?:read|edit|write)$/.test(b.name) && typeof b.arguments?.path === 'string') { calls.set(b.id, b.arguments.path); last.set(b.arguments.path, i); } });
  return (m: any, i: number) => { const path = i < until && m.toolName === 'read' ? calls.get(m.toolCallId) : undefined; return path !== undefined && last.get(path)! > i; };
}
/** What a fold would free, in tokens. */
const frees = (a: readonly any[], b: readonly any[]) => a.reduce((n, m, i) => n + (m === b[i] ? 0 : tokens(m.content) - tokens(b[i].content)), 0);

export function fold<T extends { role: string; content?: any }>(messages: readonly T[], until: number): T[] {
  const old = later(messages, until);
  return messages.map((m, i) => {
    if (i >= until || m.role !== 'toolResult' || !Array.isArray(m.content)) return m;
    let changed = false;
    const content = m.content.map((b: any) => {
      if (b.type !== 'text' || b.text.length <= LONG) return b;
      changed = true;
      if (old(m, i)) return { ...b, text: '[An older look at this file. A newer one follows below.]' };
      return { ...b, text: `${b.text.slice(0, KEEP)}\n[… ${b.text.length - KEEP} characters folded. Run the tool again if you need them.]` };
    });
    return changed ? { ...m, content } : m;
  });
}

/** pi compacts when less than `reserveTokens` are free. A small model must still have something older than what is kept, and room to work in. */
export function compactAt<T extends { reserveTokens: number; keepRecentTokens: number; enabled: boolean }>(usual: T, size: number): T {
  const at = get('huddle.auto'); if (at === 'off') return { ...usual, enabled: false };
  if (!size) return { ...usual, enabled: true };
  const limit = Math.round(size * Number(at) / 100);
  return { ...usual, enabled: true, reserveTokens: Math.max(Math.min(usual.reserveTokens, Math.round(size * 0.2)), size - limit), keepRecentTokens: Math.min(usual.keepRecentTokens, Math.round(limit / 3)) };
}

export type Ring = { id: 'rules' | 'notes' | 'near' | 'far'; name: string; tokens: number; detail: string };
type Seen = { messages: readonly any[]; until: number; system: string; tools: number };
const seen = new Map<string, Seen>();

/** The rings of a session, scaled to what the provider really counted. */
export function rings(session: string, cwd: string, used: number | null | undefined): Ring[] {
  const s = seen.get(session);
  const memory = tokens(core(cwd)) + tokens(index(cwd));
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
    // Once folded, a turn stays folded. The border moves only when that frees enough.
    const was = Math.min(borders.get(id) ?? 0, event.messages.length), all = event.messages as any[], used = ctx.getContextUsage()?.tokens ?? 0;
    const size = ctx.model?.contextWindow ?? 0, full = size && size <= 65_536 ? size / 2 : FULL;
    let at = was;
    if (percent >= get<number>('huddle.fold') || used >= full) {
      const turn = all.findLastIndex((m) => m.role === 'user'), to = Math.max(was, border(all, near), used >= full ? reach(all, Math.max(0, turn)) : 0);
      if (to > was && (percent >= get<number>('huddle.fold') || frees(fold(all, was), fold(all, to)) >= WORTH)) at = to;
    }
    borders.set(id, at);
    const messages = at ? fold(event.messages as any[], at) : event.messages;
    seen.set(id, { messages, until: at, system: ctx.getSystemPrompt(), tools: pi.getAllTools().filter((t) => pi.getActiveTools().includes(t.name)).reduce((n, t) => n + tokens([t.name, t.description, t.parameters]), 0) });
    return at ? { messages } : undefined;
  });
}
