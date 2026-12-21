// More than one person in a session: the model knows who speaks, and nobody's change is undone by accident.
import { relative } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { idOf } from '../state.ts';
import { target } from './gate.ts';

/** Who the current run is for. Empty when nobody else is there. */
export const speaker = new Map<string, string>();
export type Touch = { file: string; who: string; at: number; over?: string };
export const touches = new Map<string, Touch[]>();
export const onTouch = new Set<(session: string) => void>();
const HEAD = /^From ([^\n:]{1,40}):\n/;
export const signed = (name: string, text: string) => `From ${name.replace(/[\n:]/g, ' ').slice(0, 40)}:\n${text}`;
export const unsign = (text: string) => { const m = HEAD.exec(text); return m ? { who: m[1]!, text: text.slice(m[0].length) } : { who: undefined, text }; };

export function together(pi: ExtensionAPI) {
  pi.on('before_agent_start', (event, ctx) => {
    if (!speaker.has(idOf(ctx))) return;
    (event.systemPromptOptions.sections ??= {}).people = 'Several people share this session. A message starts with "From <name>:". Answer the one who wrote. When two of them want different things, say so and ask before you undo what the other one asked for.';
  });
  pi.on('tool_result', (event, ctx) => {
    const id = idOf(ctx), who = speaker.get(id);
    if (!who || event.isError || !/^(?:edit|write)$/.test(event.toolName)) return;
    const file = relative(ctx.cwd, target(ctx.cwd, (event.input as any).path)), list = touches.get(id) ?? [];
    const before = list.findLast((t) => t.file === file);
    const other = before && before.who !== who ? before : undefined;
    touches.set(id, [...list.filter((t) => t.file !== file || t.who !== who), { file, who, at: Date.now(), ...(other && { over: other.who }) }].slice(-200));
    onTouch.forEach((f) => f(id));
    if (other) return { content: [...event.content, { type: 'text' as const, text: `Note: ${other.who} had this file changed ${Math.max(1, Math.round((Date.now() - other.at) / 60000))} min ago. Make sure that change still holds.` }] };
  });
}
