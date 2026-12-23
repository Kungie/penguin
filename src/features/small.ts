// A model you run yourself reads slowly and has little room. A small one gets the tools it uses well and rules it can keep,
// no result fills its whole context, and nothing is said to it that is not true here.
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { keyOf, known } from '../local/speak.ts';
import { isLocal, payerFor } from '../membrane/guard.ts';
import { idOf, modeOf } from '../state.ts';
import { searching } from './websearch.ts';

const EXTRA = new Set(['agent', 'task', 'note', 'recall', 'show', 'steps', 'question', 'terminal', 'web_search']);
/** From this size on a model has room for any single result. */
const ROOM = 65_536;
const SHORT = `- Read a file before you change it. Do all of what was asked and nothing else.
- Write as the code around it does. Fix the cause, never weaken a test.
- Then run the tests or the program and read what comes out. When something fails twice, try another way.
- Do not commit, push or delete unless you were asked to.
- Answer in the language of the user, in a few plain sentences: what came out, and what you did not check.`;

const of = (model: any) => (model ? known.get(keyOf(model)) : undefined);
const gone = new Map<string, string[]>();
export const forgetSmall = (id: string) => { gone.delete(id); };

/** Puts the tools away that this model cannot use, and brings them back for one that can. In plan mode they are few anyway. */
export function fit(pi: Pick<ExtensionAPI, 'getActiveTools' | 'setActiveTools'>, ctx: any) {
  if (!ctx.model || modeOf(ctx) === 'plan') return;
  const id = idOf(ctx), model = ctx.model, was = pi.getActiveTools(), away = gone.get(id) ?? [], all = [...was, ...away.filter((t) => !was.includes(t))];
  const out = !of(model) ? [] : all.filter((t) => (of(model)!.small ? EXTRA.has(t) : t === 'web_search' && !searching(model) && !payerFor(id)));
  if (!out.length && !away.length) return;
  gone.set(id, out); const next = all.filter((t) => !out.includes(t));
  if (next.length !== was.length || next.some((t, i) => t !== was[i])) pi.setActiveTools(next);
}

/** Cuts a result to what fits. A file is cut at a line, and it is said where to go on. */
export function cut(tool: string, input: any, text: string, window: number) {
  const most = Math.round(window * 0.2 * 3.5); if (text.length <= most) return text;
  if (tool === 'bash') return `[The first ${text.length - most} characters are left out. Ask for less, for example with tail or grep.]\n${text.slice(-most)}`;
  const end = Math.max(text.lastIndexOf('\n', most), Math.round(most / 2)), part = text.slice(0, end), lines = part.split('\n').length;
  return `${part}\n${tool === 'read' ? `[Cut here to fit your context. Go on with offset ${(Number(input?.offset) || 1) + lines}.]` : '[Cut here to fit your context. Ask for less.]'}`;
}

export function small(pi: ExtensionAPI) {
  pi.on('session_start', (_e, ctx) => fit(pi, ctx));
  pi.on('model_select', (_e, ctx) => fit(pi, ctx));
  pi.on('tool_result', (event, ctx) => {
    const window = of(ctx.model)?.window; if (!window || window >= ROOM || !Array.isArray(event.content)) return;
    let changed = false; const content = event.content.map((b: any) => { if (b.type !== 'text') return b; const text = cut(event.toolName, event.input, b.text, window); if (text === b.text) return b; changed = true; return { ...b, text }; });
    return changed ? { content } : undefined;
  });
}
/** Has to come after everything else that writes rules. */
export function smallRules(pi: ExtensionAPI) {
  pi.on('before_agent_start', (event, ctx) => {
    const rules = event.systemPromptOptions.sections; if (!rules || !ctx.model) return;
    // Nothing is replaced on the way to a model on this machine.
    if (isLocal(ctx.model as any)) delete rules.private_data;
    if (!of(ctx.model)?.small) return;
    if (rules.how_you_work) rules.how_you_work = SHORT;
    delete rules.waddle_command; delete rules.newest_message;
  });
}
