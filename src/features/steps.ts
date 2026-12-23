// The list of steps the agent keeps, for the bar at the top.
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { idOf } from '../state.ts';

export type Step = { text: string; state: 'todo' | 'now' | 'done' };
export const stepsOf = new Map<string, Step[]>();
export const onSteps = new Set<(session: string) => void>();

export function steps(pi: ExtensionAPI) {
  const load = (ctx: any) => {
    let found: Step[] = [];
    for (const e of ctx.sessionManager.getBranch() as any[]) if (e.type === 'custom' && e.customType === 'penguin.steps') found = e.data ?? [];
    stepsOf.set(idOf(ctx), found); onSteps.forEach((f) => f(idOf(ctx)));
  };
  pi.on('session_start', (_e, ctx) => load(ctx));
  pi.on('session_tree', (_e, ctx) => load(ctx));
  pi.registerTool({
    name: 'steps', label: 'steps',
    description: 'Your to-do list for this task, which the user follows on screen. Use it for work of three steps or more, and when the user gives several things to do: write the list before you start, one step per thing. Send the whole list each time. Exactly one step is now while you work. Mark a step done as soon as it is really done, not later and not several at once, and never while a test fails or a part is missing. Add what you find on the way, take out what no longer applies. Not for a question or a single small change.',
    promptSnippet: 'Keep the to-do list of a longer task, on screen for the user',
    parameters: { type: 'object', properties: { steps: { type: 'array', maxItems: 20, items: { type: 'object', properties: { text: { type: 'string', description: 'At most six words' }, state: { type: 'string', enum: ['todo', 'now', 'done'] } }, required: ['text', 'state'] } } }, required: ['steps'] } as any,
    async execute(_id, p: any, _s, _u, ctx) {
      const list: Step[] = p.steps.map((s: any) => ({ text: String(s.text).slice(0, 80), state: ['todo', 'now', 'done'].includes(s.state) ? s.state : 'todo' }));
      stepsOf.set(idOf(ctx), list);
      pi.appendEntry('penguin.steps', list);
      onSteps.forEach((f) => f(idOf(ctx)));
      return { content: [{ type: 'text', text: 'Shown' }], details: undefined };
    },
  });
}
