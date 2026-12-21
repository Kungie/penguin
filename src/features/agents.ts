// Agents: penguins with one job each. An agent works in a session of its own, sees only its task, and reports back.
import { createAgentSession, DefaultResourceLoader, getAgentDir, SessionManager, SettingsManager, type ExtensionAPI, type ExtensionContext } from '@earendil-works/pi-coding-agent';
import { answerFor, ask } from '../ask.ts';
import { familyOf, PREFERRED, PROVIDERS, type Family } from '../family.ts';
import { payerFor, paidBy } from '../membrane/guard.ts';
import { BIRDS, familyName, get, type Bird } from '../settings.ts';
import { idOf, keepMode, modeOf } from '../state.ts';
import { makeViewer } from './gate.ts';

const JOB: Record<Bird, string> = {
  emperor: 'You lead. Break the task into parts, settle what is unclear from the code, and give back a clear plan with an order.',
  adelie: 'You write code. Make the smallest change that does the task well, in the style of the code around it.',
  gentoo: 'You find things. Search widely and quickly, and answer with paths, line numbers and short quotes. Do not suggest changes.',
  chinstrap: 'You look for security problems: injection, missing checks, leaked secrets and personal data, unsafe defaults. For each one give the file and line, how it can be used, and the fix. Leave out what you cannot support.',
  rockhopper: 'You test. Run the tests, find out why something fails, and prove the cause before you change anything.',
  macaroni: 'You shape what people see: layout, wording, states, contrast, keyboard use. Follow the design rules of the project.',
  king: 'You review a change before it lands. Read the diff and the code around it. Report only real problems, the worst first, with file and line.',
  little: 'You do one small job fast and answer in a few lines.',
};
export type Run = { id: number; bird: Bird; task: string; state: 'works' | 'done' | 'failed'; now: string; at: number; ms: number; out: number; cost: number };
export const agentsOf = new Map<string, Run[]>();
export const onAgents = new Set<(session: string) => void>();
const AT_ONCE = 4;
let next = 1;

/** A model of a family that can be used now. */
export function modelOf(ctx: ExtensionContext, family: Family) {
  const list = ctx.modelRegistry.getAvailable();
  if (family === 'local') return list.find((m) => familyOf(m.provider) === 'local');
  if (get(`allow.${family}`) === 'off') return undefined;
  for (const p of PROVIDERS[family]) { const of = list.filter((m) => m.provider === p); if (of.length) return of.find((m) => m.id === PREFERRED[p]) ?? of[0]; }
}

export function agents(pi: ExtensionAPI, parts: (pi: ExtensionAPI) => void) {
  const working = new Set<{ abort(): Promise<void> }>();
  pi.on('session_shutdown', () => { for (const s of working) void s.abort(); });
  const open = BIRDS.map((b) => `${b}: ${JOB[b].split('. ')[0]}`).join('\n');
  pi.registerTool({
    name: 'agent', label: 'agent',
    description: `Give a separate task to an agent. It starts fresh, so the task must say everything it needs. Several agents can work at once when their tasks do not touch the same files.\n${open}`,
    promptSnippet: 'Give a separate task to a specialist',
    parameters: { type: 'object', properties: { who: { type: 'string', enum: [...BIRDS] }, task: { type: 'string' } }, required: ['who', 'task'] } as any,
    async execute(_id, p: any, signal, update, ctx) {
      const bird = p.who as Bird, rights = get(`agent.${bird}`), name = familyName(bird), parent = idOf(ctx);
      if (!BIRDS.includes(bird) || rights === 'off') throw new Error(`${name} is off in settings`);
      if (working.size >= AT_ONCE) throw new Error('Four agents are already working');
      const wanted = get(`agent.${bird}.model`), model = wanted === 'same' ? ctx.model : modelOf(ctx, wanted as Family);
      if (!model) throw new Error(`${name} has no model: ${familyName(wanted)} is not ready`);

      const run: Run = { id: next++, bird, task: String(p.task), state: 'works', now: 'Reading the task', at: Date.now(), ms: 0, out: 0, cost: 0 };
      const runs = agentsOf.get(parent) ?? [];
      agentsOf.set(parent, [...runs.slice(-30), run]);
      const tell = () => { run.ms = Date.now() - run.at; onAgents.forEach((f) => f(parent)); update?.({ content: [{ type: 'text', text: run.now }], details: undefined }); };

      const settingsManager = SettingsManager.inMemory({ cacheWarming: 'off', enableAnalytics: false } as any, { projectTrusted: false });
      const loader = new DefaultResourceLoader({ cwd: ctx.cwd, agentDir: getAgentDir(), settingsManager, noExtensions: true, noThemes: true, noPromptTemplates: true, noSkills: true, extensionFactories: [{ name: 'penguin', factory: parts, hidden: true }], appendSystemPrompt: [`You are ${name}, an agent in Penguin. ${JOB[bird]}${rights === 'viewer' ? ' You can read, not change.' : ''} End with a short report for the one who sent you: what you found or did, and what is left.`] });
      await loader.reload();
      const { session } = await createAgentSession({ cwd: ctx.cwd, agentDir: getAgentDir(), modelRuntime: (ctx.modelRegistry as any).runtime, model, thinkingLevel: pi.getThinkingLevel(), resourceLoader: loader, settingsManager, sessionManager: SessionManager.inMemory(ctx.cwd) });
      const own = { sessionManager: session.sessionManager }, id = idOf(own);
      if (rights === 'viewer') makeViewer(id);
      keepMode(own, modeOf(ctx));
      paidBy(id, wanted === 'same' ? payerFor(parent) : undefined);
      answerFor(id, (rows, question) => ask(ctx, rows.map((r, value) => ({ ...r, value })), { ...question, title: `${name}: ${question.title ?? ''}` }));
      const stop = () => void session.abort();
      signal?.addEventListener('abort', stop, { once: true });
      working.add(session);
      const off = session.subscribe((event: any) => {
        if (event.type === 'tool_execution_start') { run.now = `${event.toolName} ${String(event.args?.path ?? event.args?.command ?? event.args?.pattern ?? event.args?.query ?? '').split('\n')[0]!.slice(0, 80)}`.trim(); tell(); }
        if (event.type === 'message_end' && event.message.role === 'assistant') { run.out += event.message.usage?.output ?? 0; run.cost += event.message.usage?.cost?.total ?? 0; tell(); }
      });
      try {
        await session.bindExtensions({ mode: 'print' });
        if (signal?.aborted) throw new Error('Stopped');
        await session.prompt(run.task);
        await session.waitForIdle();
        const last: any = session.messages.findLast((m) => m.role === 'assistant');
        if (!last || last.stopReason === 'error' || last.stopReason === 'aborted') throw new Error(last?.errorMessage ?? 'Stopped');
        run.state = 'done'; run.now = '';
        return { content: [{ type: 'text', text: session.getLastAssistantText() || 'Done, without a report' }], details: undefined };
      } catch (error) {
        run.state = 'failed'; run.now = error instanceof Error ? error.message : String(error);
        throw error;
      } finally {
        tell(); off(); working.delete(session); signal?.removeEventListener('abort', stop);
        answerFor(id, undefined); paidBy(id, undefined); session.dispose();
      }
    },
  });
}
