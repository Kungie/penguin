// Turns pi's session entries into what the conversation shows.
import { unsign } from '../features/together.ts';
import { unpack } from './look.ts';
import { paths } from './pictures.ts';

export type Item =
  | { id: string; kind: 'you'; text: string; who?: string; images?: number; files?: string[]; at: number }
  | { id: string; kind: 'text' | 'thinking'; text: string }
  | { id: string; kind: 'tool'; tool: string; on: string; input: any; state: 'run' | 'ok' | 'error'; out: string; more?: boolean; part?: boolean; /** Pictures or PDFs belong to it, see pictures.ts. */ pics?: boolean; /** Errors the check found after an edit, see check.ts. */ faults?: number }
  | { id: string; kind: 'note'; text: string; tone?: 'error' };

/** The first line of a message as a title. A long one ends at a word. */
export function short(text: string, most = 60) {
  const line = text.trim().split('\n')[0]!; if (line.length <= most) return line;
  const cut = line.slice(0, most), at = cut.lastIndexOf(' '); return `${(at > most / 2 ? cut.slice(0, at) : cut).trimEnd()} …`;
}

const OUT = 6000;
const textOf = (c: any): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '');
const cut = (s: any, n: number) => (typeof s === 'string' && s.length > n ? `${s.slice(0, n)}…` : s);

/** The one thing a tool call is about. */
function subject(tool: string, a: any = {}) {
  const v = tool === 'agent' ? a.who : tool === 'steps' ? '' : a.path ?? a.command ?? a.pattern ?? a.url ?? a.query ?? a.title ?? a.questions?.[0]?.question ?? a.action ?? Object.values(a).find((x) => typeof x === 'string') ?? '';
  return String(v).split('\n')[0]!.slice(0, 200);
}
export function toolItem(call: any): Extract<Item, { kind: 'tool' }> {
  const a = call.arguments ?? {};
  const input = call.name === 'edit' ? { edits: (Array.isArray(a.edits) ? a.edits : [a]).map((e: any) => ({ oldText: cut(e.oldText, OUT), newText: cut(e.newText, OUT) })) } : call.name === 'write' ? { content: cut(a.content, OUT) } : call.name === 'agent' ? { who: a.who, task: cut(a.task, 1000) } : call.name === 'bash' ? { command: cut(a.command, OUT) } : call.name === 'terminal' ? { action: a.action, command: cut(a.command, OUT), why: cut(a.why, 400) } : call.name === 'browser' ? { action: a.action } : call.name === 'question' ? { questions: (Array.isArray(a.questions) ? a.questions : []).slice(0, 4).map((q: any) => ({ question: cut(String(q?.question ?? ''), 400) })) } : call.name === 'show' ? { title: cut(a.title, 200), why: cut(a.why, 1000) } : {};
  return { id: call.id, kind: 'tool', tool: call.name, on: subject(call.name, a), input, state: 'run', out: '' };
}
/** Whether the tool says that this is not all of it. */
const partly = (d: any) => !!d && (d.truncation?.truncated === true || d.matchLimitReached !== undefined || d.resultLimitReached !== undefined || d.entryLimitReached !== undefined);
export function result(item: Extract<Item, { kind: 'tool' }>, content: any, error: boolean, details?: any): Item {
  if (item.tool === 'show' && !error && typeof details?.code === 'string') return { ...item, state: 'ok', input: { ...item.input, from: details.from, code: cut(details.code, OUT * 2) } };
  const text = textOf(content), pics = (Array.isArray(content) && content.some((b: any) => b.type === 'image')) || (!error && paths(item.tool, { ...item.input, path: item.on }, text).length > 0);
  if (item.tool === 'question' && Array.isArray(details?.answers)) item = { ...item, input: { questions: details.answers.map((a: any) => ({ question: String(a.question), answer: a.answer === undefined ? undefined : String(a.answer) })) } };
  return { ...item, state: error ? 'error' : 'ok', out: text.slice(0, OUT), ...(text.length > OUT && { more: true }), ...(!error && partly(details) && { part: true }), ...(pics && { pics: true }), ...(!error && Number.isInteger(details?.faults) && details.faults > 0 && { faults: details.faults }) };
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
  if (entry.type === 'compaction') return [{ id: entry.id, kind: 'note', text: 'Compacted: older turns are now a note' }];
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
