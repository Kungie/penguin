// Agents: penguins with one job each. An agent works in a session of its own, sees only its task, and reports back.
import { createAgentSession, DefaultResourceLoader, getAgentDir, SessionManager, SettingsManager, type ExtensionAPI, type ExtensionContext } from '@earendil-works/pi-coding-agent';
import { answerFor, ask } from '../ask.ts';
import { familyOf, PREFERRED, PROVIDERS, type Family } from '../family.ts';
import { payerFor, paidBy } from '../membrane/guard.ts';
import { BIRDS, familyName, get, type Bird } from '../settings.ts';
import { agentic, idOf, keepMode } from '../state.ts';
import { rightsOf } from './rights.ts';
import { speaker } from './together.ts';
import { CRAFT, CURRENT, JOB } from './jobs.ts';
import { earn, shown, worth } from '../levels.ts';

export type Run = { id: number; bird: Bird; level: number; task: string; state: 'works' | 'done' | 'failed'; now: string; at: number; ms: number; out: number; cost: number };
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
  // Agentic effort belongs to the session, so it is kept in it.
  const load = (ctx: ExtensionContext) => {
    const last: any = ctx.sessionManager.getBranch().findLast((e: any) => e.type === 'custom' && e.customType === 'penguin.agentic');
    last?.data ? agentic.add(idOf(ctx)) : agentic.delete(idOf(ctx));
  };
  pi.on('session_start', (_event, ctx) => load(ctx));
  pi.on('session_tree', (_event, ctx) => load(ctx));
  pi.on('model_select', (_event, ctx) => { if (agentic.has(idOf(ctx))) pi.setThinkingLevel('max'); });
  pi.on('before_agent_start', (event, ctx) => {
    if (!agentic.has(idOf(ctx))) return;
    const ready = BIRDS.filter((b) => get<boolean>(`agent.${b}`));
    if (ready.length) (event.systemPromptOptions.sections ??= {}).agentic = `Agentic effort is on. For anything larger than a small change you lead and the agents work: ${ready.join(', ')}. Split the task into parts that do not touch the same files, start the independent ones together, up to four at once, and give each everything it needs. Read what comes back with your own eyes and check it against the code before you build on it. Have finished work tested and reviewed by an agent that did not write it. Do small things yourself.`;
  });
  // The penguin you wear learns from the chat itself.
  let wrote = 0;
  pi.on('agent_start', () => { wrote = 0; });
  pi.on('message_end', (event) => { const m: any = event.message; if (m.role === 'assistant' && m.stopReason !== 'error' && m.stopReason !== 'aborted') wrote += m.usage?.output ?? 0; });
  pi.on('agent_settled', () => { if (wrote) earn(get('bird'), worth(wrote, false)); wrote = 0; });
  const open = BIRDS.map((b) => `${b}: ${JOB[b]}`).join('\n');
  pi.registerTool({
    name: 'agent', label: 'agent',
    description: `Give a separate task to an agent. It starts fresh, so say everything it needs. Several can work at once on different files.\n${open}`,
    promptSnippet: 'Give a separate task to a specialist',
    parameters: { type: 'object', properties: { who: { type: 'string', enum: [...BIRDS] }, task: { type: 'string' } }, required: ['who', 'task'] } as any,
    async execute(_id, p: any, signal, update, ctx) {
      const bird = p.who as Bird, name = familyName(bird), parent = idOf(ctx);
      if (!BIRDS.includes(bird) || !get<boolean>(`agent.${bird}`)) throw new Error(`${name} is off in settings`);
      if (working.size >= AT_ONCE) throw new Error('Four agents are already working');
      const effort = get(`agent.${bird}.effort`), wanted = get(`agent.${bird}.model`), model = wanted === 'same' ? ctx.model : modelOf(ctx, wanted as Family);
      if (!model) throw new Error(`${name} has no model: ${familyName(wanted)} is not ready`);

      const run: Run = { id: next++, bird, level: shown(bird), task: String(p.task), state: 'works', now: 'Reading the task', at: Date.now(), ms: 0, out: 0, cost: 0 };
      const runs = agentsOf.get(parent) ?? [];
      agentsOf.set(parent, [...runs.slice(-30), run]);
      const tell = () => { run.ms = Date.now() - run.at; onAgents.forEach((f) => f(parent)); update?.({ content: [{ type: 'text', text: run.now }], details: undefined }); };

      const settingsManager = SettingsManager.inMemory({ cacheWarming: 'off', enableAnalytics: false } as any, { projectTrusted: false });
      const loader = new DefaultResourceLoader({ cwd: ctx.cwd, agentDir: getAgentDir(), settingsManager, noExtensions: true, noThemes: true, noPromptTemplates: true, noSkills: true, extensionFactories: [{ name: 'waddle', factory: parts, hidden: true }], appendSystemPrompt: [`You are ${name}, an agent in Waddle. ${CRAFT[bird]}${bird === 'little' ? '' : `\n${CURRENT}`}${bird === 'little' ? '' : '\nEnd with a short report for the one who sent you: what you found or did, how you checked it, and what is left.'}`] });
      await loader.reload();
      const { session } = await createAgentSession({ cwd: ctx.cwd, agentDir: getAgentDir(), modelRuntime: (ctx.modelRegistry as any).runtime, model, thinkingLevel: (effort === 'same' ? pi.getThinkingLevel() : effort) as any, resourceLoader: loader, settingsManager, sessionManager: SessionManager.inMemory(ctx.cwd) });
      const own = { sessionManager: session.sessionManager }, id = idOf(own);
      keepMode(own, rightsOf(ctx));
      // Whom the run is for counts for the agent as well.
      const who = speaker.get(parent); if (who) speaker.set(id, who);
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
        run.state = 'done'; run.now = ''; earn(bird, worth(run.out)); run.level = shown(bird);
        return { content: [{ type: 'text', text: session.getLastAssistantText() || 'Done, without a report' }], details: undefined };
      } catch (error) {
        run.state = 'failed'; run.now = error instanceof Error ? error.message : String(error);
        throw error;
      } finally {
        tell(); off(); working.delete(session); signal?.removeEventListener('abort', stop);
        answerFor(id, undefined); paidBy(id, undefined); speaker.delete(id); session.dispose();
      }
    },
  });
}
