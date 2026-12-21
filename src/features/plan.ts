// Modes: ask, auto and plan. /plan, or Shift+Tab to go round.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { MODES, state, type Mode } from '../state.ts';
import { pick } from '../ui/list.ts';
import { PLAN_TOOLS } from './gate.ts';

let before: string[] | undefined;

export function setMode(pi: ExtensionAPI, mode: Mode) {
  if (mode === 'plan' && state.mode !== 'plan') { before = pi.getActiveTools(); pi.setActiveTools(PLAN_TOOLS); }
  if (mode !== 'plan' && before) { pi.setActiveTools(before); before = undefined; }
  state.mode = mode;
}
export const nextMode = (pi: ExtensionAPI) => setMode(pi, MODES[(MODES.indexOf(state.mode) + 1) % MODES.length]!);

export function plan(pi: ExtensionAPI) {
  let answered = false;
  pi.on('session_start', () => { before = undefined; if (state.mode === 'plan') state.mode = 'ask'; });
  pi.on('before_agent_start', (event) => {
    answered = false;
    if (state.mode !== 'plan') return;
    (event.systemPromptOptions.sections ??= {}).plan_mode = 'Plan mode is on. Look at the project, then answer with a short plan: the steps, the files they touch and how you will check the result. Change nothing and run no commands. The user decides when to start.';
  });
  pi.on('agent_end', (event) => {
    const last: any = event.messages.at(-1);
    answered = last?.role === 'assistant' && last.stopReason === 'stop' && last.content.some((b: any) => b.type === 'text' && b.text.trim());
  });
  pi.on('agent_settled', async (_event, ctx: ExtensionContext) => {
    if (state.mode !== 'plan' || !answered || ctx.mode !== 'tui') return;
    answered = false;
    // Not awaited: pi is only done with this turn once the handler returns.
    void pick(ctx, [{ name: 'Start', note: 'and ask before each change', value: 'start', key: 's' }, { name: 'Keep planning', note: '', value: 'stay', key: 'k' }], { title: 'Start with this plan?' }).then((answer) => {
      if (answer !== 'start') return;
      setMode(pi, 'ask');
      pi.sendUserMessage('The plan is approved. Start.');
    });
  });
  pi.registerCommand('plan', {
    description: 'Plan before editing',
    handler: async (args) => {
      const text = args.trim();
      setMode(pi, text || state.mode !== 'plan' ? 'plan' : 'ask');
      if (text) pi.sendUserMessage(text);
    },
  });
}
