// Modes: plan, ask, auto and bypass. /plan, or Shift+Tab to go round.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { idOf, keepMode, modeOf, MODES, type HasSession, type Mode } from '../state.ts';
import { ask, canAsk } from '../ask.ts';
import { PLAN_TOOLS } from './gate.ts';
import { rightsOf } from './rights.ts';
import { fit } from './small.ts';

const before = new Map<string, string[]>();

export function setMode(pi: ExtensionAPI, ctx: HasSession, mode: Mode) {
  const id = idOf(ctx), tools = before.get(id);
  if (mode === 'plan' && modeOf(ctx) !== 'plan') { before.set(id, pi.getActiveTools()); pi.setActiveTools(PLAN_TOOLS.filter((t) => pi.getAllTools().some((x) => x.name === t))); }
  if (mode !== 'plan' && tools) { pi.setActiveTools(tools); before.delete(id); }
  keepMode(ctx, mode); fit(pi, ctx);
}
export const nextMode = (pi: ExtensionAPI, ctx: HasSession) => setMode(pi, ctx, MODES[(MODES.indexOf(modeOf(ctx)) + 1) % MODES.length]!);

export function plan(pi: ExtensionAPI) {
  let answered = false;
  pi.on('before_agent_start', (event, ctx) => {
    answered = false;
    if (rightsOf(ctx) === 'bypass') (event.systemPromptOptions.sections ??= {}).bypass_mode = 'Bypass mode is on: the user is asked nothing, also not for reach "network" or "mac". Do not wait for an answer. Decide yourself and say what you decided. Look twice before what cannot be undone.';
    if (modeOf(ctx) !== 'plan') return;
    (event.systemPromptOptions.sections ??= {}).plan_mode = 'Plan mode is on. Look at the project, then answer with a short plan: the steps, the files they touch and how you will check the result. Change nothing and run no commands. The user decides when to start.';
  });
  pi.on('agent_end', (event) => {
    const last: any = event.messages.at(-1);
    answered = last?.role === 'assistant' && last.stopReason === 'stop' && last.content.some((b: any) => b.type === 'text' && b.text.trim());
  });
  pi.on('agent_settled', async (_event, ctx: ExtensionContext) => {
    if (modeOf(ctx) !== 'plan' || !answered || !canAsk(ctx)) return;
    answered = false;
    // Not awaited: pi is only done with this turn once the handler returns.
    void ask(ctx, [{ name: 'Start', note: 'and ask before each change', value: 'start', key: 's' }, { name: 'Keep planning', note: '', value: 'stay', key: 'k' }], { title: 'Start with this plan?' }).then((answer) => {
      if (answer !== 'start') return;
      setMode(pi, ctx, 'ask');
      pi.sendUserMessage('The plan is approved. Start.');
    });
  });
  pi.registerCommand('plan', {
    description: 'Plan before editing',
    handler: async (args, ctx) => {
      const text = args.trim();
      setMode(pi, ctx, text || modeOf(ctx) !== 'plan' ? 'plan' : 'ask');
      if (text) pi.sendUserMessage(text);
    },
  });
}
