// Turns pi's session entries into what the conversation shows.
import { unsign } from '../features/together.ts';
import { unpack } from './look.ts';

export type Item =
  | { id: string; kind: 'you'; text: string; who?: string; images?: number; files?: string[]; at: number }
  | { id: string; kind: 'text' | 'thinking'; text: string }
  | { id: string; kind: 'tool'; tool: string; on: string; input: any; state: 'run' | 'ok' | 'error'; out: string; more?: boolean }
  | { id: string; kind: 'note'; text: string; tone?: 'error' };

const OUT = 6000;
const textOf = (c: any): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '');
const cut = (s: any, n: number) => (typeof s === 'string' && s.length > n ? `${s.slice(0, n)}…` : s);

/** The one thing a tool call is about. */
function subject(tool: string, a: any = {}) {
  const v = tool === 'agent' ? a.who : tool === 'steps' ? '' : a.path ?? a.command ?? a.pattern ?? a.url ?? a.query ?? a.title ?? a.action ?? Object.values(a).find((x) => typeof x === 'string') ?? '';
  return String(v).split('\n')[0]!.slice(0, 200);
}
export function toolItem(call: any): Extract<Item, { kind: 'tool' }> {
  const a = call.arguments ?? {};
  const input = call.name === 'edit' ? { edits: (Array.isArray(a.edits) ? a.edits : [a]).map((e: any) => ({ oldText: cut(e.oldText, OUT), newText: cut(e.newText, OUT) })) } : call.name === 'write' ? { content: cut(a.content, OUT) } : call.name === 'agent' ? { who: a.who, task: cut(a.task, 1000) } : call.name === 'bash' ? { command: cut(a.command, OUT) } : call.name === 'show' ? { title: cut(a.title, 200), why: cut(a.why, 1000) } : {};
  return { id: call.id, kind: 'tool', tool: call.name, on: subject(call.name, a), input, state: 'run', out: '' };
}
export function result(item: Extract<Item, { kind: 'tool' }>, content: any, error: boolean, details?: any): Item {
  if (item.tool === 'show' && !error && typeof details?.code === 'string') return { ...item, state: 'ok', input: { ...item.input, from: details.from, code: cut(details.code, OUT * 2) } };
  const text = textOf(content);
  return { ...item, state: error ? 'error' : 'ok', out: text.slice(0, OUT), ...(text.length > OUT && { more: true }) };
}

export function blocks(message: any, key: string): Item[] {
  const out: Item[] = [];
  message.content.forEach((b: any, i: number) => {
    if (b.type === 'text' && b.text.trim()) out.push({ id: `${key}.${i}`, kind: 'text', text: b.text });
    if (b.type === 'thinking' && b.thinking?.trim()) out.push({ id: `${key}.${i}`, kind: 'thinking', text: b.thinking });
    if (b.type === 'toolCall' && b.name !== 'steps') out.push(toolItem(b));
  });
  return out;
}

/** Items of one entry. Tool results change an item that is there already, found through `known`. */
export function entryItems(entry: any, known: (id: string) => Item | undefined): Item[] {
  if (entry.type === 'compaction') return [{ id: entry.id, kind: 'note', text: 'Older turns were folded into a note' }];
  if (entry.type === 'custom_message') return entry.display === false ? [] : [{ id: entry.id, kind: 'note', text: textOf(entry.content).split('\n')[0]! }];
  if (entry.type !== 'message') return [];
  const m = entry.message;
  if (m.role === 'user') { const { who, text: whole } = unsign(textOf(m.content)), { text, files } = unpack(whole); return [{ id: entry.id, kind: 'you', text, ...(files && { files }), ...(who && { who }), ...(Array.isArray(m.content) && { images: m.content.filter((b: any) => b.type === 'image').length }), at: m.timestamp }]; }
  if (m.role === 'assistant') return [...blocks(m, entry.id), ...(m.stopReason === 'error' ? [{ id: `${entry.id}.e`, kind: 'note' as const, text: m.errorMessage || 'The model stopped with an error', tone: 'error' as const }] : m.stopReason === 'aborted' ? [{ id: `${entry.id}.e`, kind: 'note' as const, text: 'Stopped' }] : [])];
  if (m.role === 'toolResult') { const item = known(m.toolCallId); return item?.kind === 'tool' ? [result(item, m.content, m.isError, m.details)] : []; }
  if (m.role === 'bashExecution') return [{ id: entry.id, kind: 'tool', tool: 'bash', on: m.command, input: { command: m.command }, state: m.exitCode ? 'error' : 'ok', out: String(m.output ?? '').slice(0, OUT) }];
  return [];
}
export function allItems(entries: readonly any[]): Map<string, Item> {
  const map = new Map<string, Item>();
  for (const e of entries) for (const i of entryItems(e, (id) => map.get(id))) map.set(i.id, i);
  // A call without a result belongs to a run that was cut off.
  for (const [id, i] of map) if (i.kind === 'tool' && i.state === 'run') map.set(id, { ...i, state: 'error', out: 'Stopped' });
  return map;
}
