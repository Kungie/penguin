// More than one person in a session: the model knows who speaks, and nobody's change is undone by accident.
import { relative } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { idOf } from '../state.ts';
import { real, target } from './gate.ts';

/** Who the current run is for. Empty when nobody else is there. */
export const speaker = new Map<string, string>();
export type Touch = { file: string; who: string; at: number; over?: string };
export const touches = new Map<string, Touch[]>();
/** People who work at the same time each have a session of their own. Together they are a group, named after the session of the host. */
export const groupOf = new Map<string, string>();
const group = (id: string) => groupOf.get(id) ?? id;
export const touchesOf = (id: string) => touches.get(group(id)) ?? [];
/** One finished turn of somebody, told without asking a model. */
export type Turn = { who: string; at: number; asked: string; files: string[]; said: string };
/** What the others did since this session heard of them the last time, set by share/host.ts. */
let news: (id: string) => Turn[] = () => []; export const setNews = (f: typeof news) => { news = f; };
const NEWS = 2400;
/** Short on purpose: whoever needs more reads the files. The newest turns come first, and what does not fit is left out. */
export function digest(turns: Turn[]) {
  const files = [...new Set(turns.flatMap((t) => t.files))], who = [...new Set(turns.map((t) => t.who))].join(', ');
  let text = `${who} ${files.length ? `changed ${files.slice(0, 3).join(', ')}${files.length > 3 ? ` and ${files.length - 3} more` : ''}` : 'worked here'}\nThis happened in their own sessions in this folder. It is background, not a task:`;
  for (const t of [...turns].reverse()) { const one = `\n- ${t.who} asked: ${t.asked}${t.files.length ? `\n  Files: ${t.files.slice(0, 12).join(', ')}` : ''}${t.said ? `\n  Result: ${t.said}` : ''}`; if (text.length + one.length > NEWS) break; text += one; }
  return text;
}
export const onTouch = new Set<(session: string) => void>();
const HEAD = /^From ([^\n:]{1,40}):\n/;
export const signed = (name: string, text: string) => `From ${name.replace(/[\n:]/g, ' ').slice(0, 40)}:\n${text}`;
export const unsign = (text: string) => { const m = HEAD.exec(text); return m ? { who: m[1]!, text: text.slice(m[0].length) } : { who: undefined, text }; };

export function together(pi: ExtensionAPI) {
  pi.on('before_agent_start', (event, ctx) => {
    const id = idOf(ctx);
    if (groupOf.has(id)) {
      (event.systemPromptOptions.sections ??= {}).people = 'Other people work in this folder at the same time, each in a session of their own. You are told in short what they did. Keep to what your own user asked. Do not undo what somebody else changed: when it is in the way, say so and ask.';
      const list = news(id); return list.length ? { message: { customType: 'waddle.others', content: digest(list), display: true } } : undefined;
    }
    if (!speaker.has(id)) return;
    (event.systemPromptOptions.sections ??= {}).people = 'Several people share this session. A message starts with "From <name>:". Answer the one who wrote. When two of them want different things, say so and ask before you undo what the other one asked for.';
  });
  // When this session last saw a file. What somebody else changed after that is read again before it is written over.
  const seen = new Map<string, number>(), at = (ctx: any, path: unknown) => relative(real(ctx.cwd), target(ctx.cwd, path));
  pi.on('tool_call', (event, ctx) => {
    if (!groupOf.has(idOf(ctx)) || !/^(?:edit|write)$/.test(event.toolName)) return;
    const file = at(ctx, (event.input as any).path), other = touchesOf(idOf(ctx)).findLast((t) => t.file === file && t.who !== speaker.get(idOf(ctx)));
    if (other && other.at > (seen.get(file) ?? 0)) return { block: true, reason: `${other.who} changed ${file} after you last read it. Read it again, keep that change, and then make yours.` };
  });
  pi.on('tool_result', (event, ctx) => {
    if (groupOf.has(idOf(ctx)) && !event.isError && /^(?:read|edit|write)$/.test(event.toolName)) seen.set(at(ctx, (event.input as any).path), Date.now());
  });
  pi.on('tool_result', (event, ctx) => {
    const id = group(idOf(ctx)), who = speaker.get(idOf(ctx));
    if (!who || event.isError || !/^(?:edit|write)$/.test(event.toolName)) return;
    const file = at(ctx, (event.input as any).path), list = touches.get(id) ?? [];
    const before = list.findLast((t) => t.file === file);
    const other = before && before.who !== who ? before : undefined;
    touches.set(id, [...list.filter((t) => t.file !== file || t.who !== who), { file, who, at: Date.now(), ...(other && { over: other.who }) }].slice(-200));
    onTouch.forEach((f) => f(id)); if (id !== idOf(ctx)) onTouch.forEach((f) => f(idOf(ctx)));
    if (other) return { content: [...event.content, { type: 'text' as const, text: `Note: ${other.who} had this file changed ${Math.max(1, Math.round((Date.now() - other.at) / 60000))} min ago. Make sure that change still holds.` }] };
  });
}
