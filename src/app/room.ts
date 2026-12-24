// A room is one open session: pi's session inside, and what the screens need to draw it.
import { join } from 'node:path';
import { createAgentSession, createMcpExtension, createToolSearchExtension, DefaultResourceLoader, SessionManager, SettingsManager, type AgentSession, type ExtensionContext, type ModelRuntime } from '@earendil-works/pi-coding-agent';
import { answerFor, type Choice } from '../ask.ts';
import { compactAt, forget, rings, type Ring } from '../context/huddle.ts';
import { PREFERRED, familyOf } from '../family.ts';
import { agentsOf } from '../features/agents.ts';
import { heard, loadConfig } from '../features/mcp.ts';
import { label } from '../features/models.ts';
import { setMode } from '../features/plan.ts';
import { ownRelay } from '../features/relay.ts';
import { Checkpoints } from '../features/rewind.ts';
import { onSteps, stepsOf } from '../features/steps.ts';
import { onReading } from '../local/speak.ts';
import { groupOf, signed, speaker, touches, touchesOf } from '../features/together.ts';
import waddle from '../index.ts';
import { isLocal } from '../membrane/guard.ts';
import { familyName, get } from '../settings.ts';
import { agentic, HOME, modeOf, type Mode } from '../state.ts';
import { left } from '../usage.ts';
import { allItems, blocks, entryItems, short, type Item } from './items.ts';

export const agentDir = join(HOME, 'agent');
export type Ask = { id: number; title: string; body: string; diff: boolean; rows: { name: string; note?: string; key?: string }[]; many?: boolean; words?: boolean; step?: [number, number] };
export type Meta = {
  id: string; title: string; cwd: string; mode: Mode; busy: boolean; failed: boolean; since: number; left: number | null; now: string; compacting: boolean; stopping: boolean;
  model: { id: string; provider: string; name: string; label: string; family: string; local: boolean } | null; effort: string; efforts: string[]; relay: string | null;
  steps: { text: string; state: string }[]; agents: unknown[]; touches: unknown[]; ask: Ask | null; /** A command that waits for you to run it. */ hand: boolean; queue: string[]; context: { used: number; size: number; percent: number; rings: Ring[] };
};
type Said = { who?: string; images?: { data: string; mimeType: string }[] };
export type Emit = (event: { type: 'meta'; room: string; meta: Meta } | { type: 'items'; room: string; add?: Item[]; live?: Item[]; all?: Item[] } | { type: 'notice'; room?: string; text: string; tone?: string; page?: string } | { type: 'servers' }) => void;

const VERB: Record<string, string> = { read: 'Reading', grep: 'Searching', find: 'Searching', ls: 'Looking around', edit: 'Editing', write: 'Writing', bash: 'Running', phone: 'Using the phone', task: 'Running', fetch: 'Opening', web_search: 'Searching the web for', agent: 'Working with', recall: 'Remembering', note: 'Taking a note', show: 'Explaining', computer: 'Using the screen', terminal: 'Using the terminal', browser: 'Using the browser', question: 'Asking you' };

/** A question shows all of what it asks for, or says how much it leaves out and shows the end as well. */
const whole = (s: string) => (s.length > 20_000 ? `${s.slice(0, 14_000)}\n\n… ${s.length - 20_000} more characters are not shown here …\n\n${s.slice(-6000)}` : s);

export class Room {
  readonly session: AgentSession;
  readonly cwd: string;
  items = new Map<string, Item>();
  live: Item[] = [];
  used = Date.now();
  hand: string | null = null;
  #emit: Emit;
  #busy = false; #since = 0; #left: number | null = null; #now = ''; #ask: { ask: Ask; done: (at?: number | Choice) => void }[] = [];
  #nextAsk = 1; #timer?: NodeJS.Timeout; #liveTimer?: NodeJS.Timeout; #clock?: NodeJS.Timeout; #off: () => void;
  #tools = new Map<string, string>(); #stopping = false;
  /** What was said while the agent works, as it was given. pi keeps the order, so the last ones are those that still wait. */
  #said: { text: string; options: Said }[] = [];
  #read = new Set<string>();

  static async open(at: { cwd: string; file?: string }, runtime: ModelRuntime, emit: Emit) {
    const settingsManager = SettingsManager.create(at.cwd, agentDir, { projectTrusted: false });
    // Your limit, as a share of whatever model answers. pi's own room for the answer stays.
    const usual = settingsManager.getCompactionSettings.bind(settingsManager);
    settingsManager.getCompactionSettings = (model) => compactAt(usual(model), (model as { contextWindow?: number } | undefined)?.contextWindow ?? 0);
    settingsManager.getCompactionEnabled = () => get('huddle.auto') !== 'off';
    // Only Waddle and pi's own MCP client run in this process.
    const loader = new DefaultResourceLoader({ cwd: at.cwd, agentDir, settingsManager, noExtensions: true, noThemes: true, extensionFactories: [{ name: 'waddle', factory: waddle, hidden: true }, { name: 'search', factory: createToolSearchExtension(), hidden: true }, { name: 'mcp', factory: createMcpExtension({ loadConfig }), hidden: true }] });
    await loader.reload();
    const sessionManager = at.file ? SessionManager.open(at.file) : SessionManager.create(at.cwd);
    const { session } = await createAgentSession({ cwd: at.cwd, agentDir, modelRuntime: runtime, resourceLoader: loader, settingsManager, sessionManager });
    const room = new Room(session, at.cwd, emit);
    await room.#bind(!at.file);
    return room;
  }

  private constructor(session: AgentSession, cwd: string, emit: Emit) {
    this.session = session; this.cwd = cwd; this.#emit = emit;
    this.#reread();
    const off = session.subscribe((e) => this.#on(e)), quiet = onReading((id, doing) => { if (id === this.id && this.#busy) { this.#now = doing ?? 'Thinking'; this.touch(); } });
    this.#off = () => { off(); quiet(); };
  }
  get id() { return this.session.sessionId; }
  /** pi's own command for its servers. A sign-in ends when the browser comes back. */
  server(does: 'login' | 'reconnect', name: string) { return this.session.prompt(`/mcp ${does} ${name}`); }
  get busy() { return this.#busy || this.session.isCompacting; }
  get ctx() { return { sessionManager: this.session.sessionManager, model: this.session.model }; }

  async #bind(fresh: boolean) {
    answerFor(this.id, (rows, q, signal) => new Promise((ok) => {
      const ask: Ask = { id: this.#nextAsk++, title: q.title ?? '', body: whole(q.body ?? ''), diff: !!q.diff, rows, ...(q.many && { many: true }), ...(q.words && { words: true }), ...(q.step && { step: q.step }) };
      const entry = { ask, done: (at?: number | Choice) => { this.#ask = this.#ask.filter((x) => x !== entry); ok(at); this.touch(); } };
      if (signal?.aborted) return ok(undefined);
      signal?.addEventListener('abort', () => entry.done(undefined), { once: true });
      this.#ask.push(entry); this.touch();
    }));
    const quiet = () => {};
    const ui: any = {
      select: async (title: string, options: string[]) => { const at = await new Promise<number | Choice | undefined>((ok) => { const entry = { ask: { id: this.#nextAsk++, title, body: '', diff: false, rows: options.map((name) => ({ name })) }, done: (n?: number | Choice) => { this.#ask = this.#ask.filter((x) => x !== entry); ok(n); this.touch(); } }; this.#ask.push(entry); this.touch(); }); return typeof at === 'number' ? options[at] : undefined; },
      confirm: async (title: string, body: string) => (await ui.select(`${title}\n${body}`, ['Yes', 'No'])) === 'Yes',
      // Nobody can type here, so a question for words is never answered. A sign-in waits for the browser instead.
      input: async (_title: string, _hint?: string, o?: { signal?: AbortSignal }) => { if (o?.signal && !o.signal.aborted) await new Promise<void>((ok) => o.signal!.addEventListener('abort', () => ok(), { once: true })); return undefined; }, editor: async () => undefined, custom: async () => undefined,
      notify: (text: string, tone?: string) => { const said = heard(text); if (said !== null) this.#emit({ type: 'notice', room: this.id, text: said ?? text, tone, ...(said && { page: 'extensions' }) }); this.#emit({ type: 'servers' }); },
      onTerminalInput: () => quiet, getEditorText: () => '', getEditorComponent: () => undefined, getAllThemes: () => [], getTheme: () => undefined, setTheme: () => ({ success: false }), getToolsExpanded: () => false,
      ...Object.fromEntries(['setStatus', 'setWorkingMessage', 'setWorkingVisible', 'setWorkingIndicator', 'setHiddenThinkingLabel', 'setWidget', 'setFooter', 'setHeader', 'setTitle', 'pasteToEditor', 'setEditorText', 'addAutocompleteProvider', 'setEditorComponent', 'setToolsExpanded'].map((k) => [k, quiet])), theme: {},
    };
    const refuse = async () => ({ cancelled: true });
    await this.session.bindExtensions({ uiContext: ui, mode: 'rpc', commandContextActions: { waitForIdle: () => this.session.waitForIdle(), navigateTree: async (id: string, o: any) => ({ cancelled: (await this.session.navigateTree(id, o)).cancelled }), newSession: refuse, fork: refuse, switchSession: refuse, reload: () => this.session.reload() } as any, onError: (e: any) => this.#emit({ type: 'notice', room: this.id, text: String(e.error), tone: 'error' }) });
    if (fresh) this.mode(get('startMode') as Mode);
  }

  #on(event: any) {
    switch (event.type) {
      case 'agent_start': this.#busy = true; if (!this.#since) this.#since = Date.now(); this.#now = 'Thinking'; this.#tick(); break;
      case 'agent_settled': this.#busy = this.#stopping = false; this.#said = []; this.#since = 0; this.#left = null; this.#now = ''; this.#sync(); this.#cutOff(); this.#tools.clear(); this.live = []; clearInterval(this.#clock); this.#clock = undefined; this.#emit({ type: 'items', room: this.id, live: [] }); break;
      case 'message_update': if (event.message.role === 'assistant') { this.live = blocks(event.message, 'live'); if (this.live.at(-1)?.kind === 'text') this.#now = 'Answering'; this.#later(); } return;
      case 'message_end': case 'entry_appended': setImmediate(() => this.#sync()); break;
      case 'tool_execution_start': if (event.toolName !== 'steps') { const on = String(event.args?.path ?? event.args?.command ?? event.args?.url ?? event.args?.pattern ?? (event.args?.who && familyName(event.args.who)) ?? '').split('\n')[0]!; this.#tools.set(event.toolCallId, `${VERB[event.toolName] ?? `Using ${event.toolName.replace(/^mcp__(.+?)__/, '$1 ')}`} ${on}`.trim()); this.#now = [...this.#tools.values()].at(-1)!; } break;
      case 'tool_execution_update': { const i = this.items.get(event.toolCallId); const text = event.partialResult?.content?.[0]?.text; if (i?.kind === 'tool' && text) { const next: Item = { ...i, out: text.slice(-3000) }; this.items.set(i.id, next); this.#emit({ type: 'items', room: this.id, add: [next] }); } return; }
      case 'tool_execution_end': this.#tools.delete(event.toolCallId); this.#now = [...this.#tools.values()].at(-1) ?? 'Thinking'; break;
      case 'auto_retry_start': this.#now = `Trying again, ${event.attempt} of ${event.maxAttempts}`; break;
      case 'compaction_start': this.#now = 'Compacting'; break;
      case 'compaction_end': setImmediate(() => this.#sync()); if (event.errorMessage && !event.aborted) this.#emit({ type: 'notice', room: this.id, text: event.errorMessage, tone: 'error' }); break;
    }
    this.touch();
  }
  /** Shows what pi has written to the session since the last time. pi writes just after it tells. */
  #sync() {
    const add: Item[] = [];
    for (const entry of this.session.sessionManager.getBranch() as any[]) {
      if (this.#read.has(entry.id)) continue;
      this.#read.add(entry.id);
      for (const i of entryItems(entry, (id) => this.items.get(id))) { this.items.set(i.id, i); add.push(i); }
      if (entry.type === 'message' && entry.message.role === 'assistant') this.live = [];
    }
    if (add.length) this.#emit({ type: 'items', room: this.id, add, live: this.live });
    this.touch();
  }
  /** A call that never got its result is over with the run. */
  #cutOff() {
    const add: Item[] = [];
    for (const [id, i] of this.items) if (i.kind === 'tool' && i.state === 'run') { const next: Item = { ...i, state: 'error', out: 'Stopped' }; this.items.set(id, next); add.push(next); }
    if (add.length) this.#emit({ type: 'items', room: this.id, add, live: [] });
  }
  /** The list of steps belongs to one task. It ends with a stop, and with the next thing you ask for. */
  #noSteps() {
    if (!stepsOf.get(this.id)?.length) return;
    stepsOf.set(this.id, []); this.session.sessionManager.appendCustomEntry('penguin.steps', []); onSteps.forEach((f) => f(this.id));
  }
  #reread() { const branch = this.session.sessionManager.getBranch() as any[]; this.#read = new Set(branch.map((e) => e.id)); this.items = allItems(branch); }
  #tick() {
    if (this.#clock) return;
    const count = async () => { const s = stepsOf.get(this.id) ?? []; this.#left = this.#since ? await left(Date.now() - this.#since, s.length ? { done: s.filter((x) => x.state === 'done').length, all: s.length } : undefined).catch(() => null) : null; this.touch(); };
    this.#clock = setInterval(count, 2000); this.#clock.unref(); void count();
  }
  #later() { this.#liveTimer ??= setTimeout(() => { this.#liveTimer = undefined; this.#emit({ type: 'items', room: this.id, live: this.live }); this.touch(); }, 40); }
  /** Sends the state soon, many changes at once. */
  touch() { this.#timer ??= setTimeout(() => { this.#timer = undefined; this.#emit({ type: 'meta', room: this.id, meta: this.meta() }); }, 30); }

  title() { const first = [...this.items.values()].find((i) => i.kind === 'you'); return this.session.sessionName ?? (first?.kind === 'you' ? short(first.text) : ''); }
  meta(): Meta {
    const m = this.session.model, known = m && (m.provider as string) !== 'unknown' ? m : undefined, use = this.session.getContextUsage();
    return {
      id: this.id, title: this.title(), cwd: this.cwd, mode: modeOf(this.ctx), busy: this.busy, failed: !this.busy && (this.session.messages.at(-1) as { stopReason?: string } | undefined)?.stopReason === 'error', compacting: this.session.isCompacting, stopping: this.#stopping, since: this.#since, left: this.#left, now: this.#now,
      model: known ? { id: known.id, provider: known.provider, name: known.name ?? known.id, label: label(known as any), family: familyOf(known.provider) ?? known.provider, local: isLocal(known) } : null,
      effort: agentic.has(this.id) ? 'agentic' : this.session.thinkingLevel, efforts: known ? [...this.session.getAvailableThinkingLevels(), 'agentic'] : [],
      relay: ownRelay(this.id) ?? null, steps: stepsOf.get(this.id) ?? [], agents: agentsOf.get(this.id) ?? [], touches: touchesOf(this.id), ask: this.#ask[0]?.ask ?? null, hand: this.hand !== null, queue: [...this.session.getSteeringMessages(), ...this.session.getFollowUpMessages()],
      context: { used: use?.tokens ?? 0, size: use?.contextWindow ?? known?.contextWindow ?? 0, percent: Math.round(use?.percent ?? 0), rings: rings(this.id, this.cwd, use?.tokens) },
    };
  }

  /** `who` is set as soon as somebody else is in the room. */
  async send(text: string, options: Said = {}) {
    this.used = Date.now();
    if (!this.session.model || (this.session.model.provider as string) === 'unknown') throw new Error('Choose a model first');
    // The speaker of a waiting message changes only when it is its turn, see share/host.ts.
    if (options.who && !this.session.isStreaming) speaker.set(this.id, options.who);
    const images = options.images?.map((i) => ({ type: 'image' as const, ...i })), waits = this.session.isStreaming;
    if (waits) this.#said.push({ text, options }); else this.#noSteps();
    await this.session.prompt(options.who ? signed(options.who, text) : text, { ...(images?.length && { images }), expandPromptTemplates: false, streamingBehavior: 'steer' } as any);
  }
  /** One row, or for a question of the agent also several, your own words, or a step back. */
  answer(id: number, at: number | null, more?: Choice) {
    const e = this.#ask.find((x) => x.ask.id === id); if (!e) return;
    if (more && e.ask.words) e.done({ at: more.at.filter((n) => e.ask.rows[n]), ...(more.text && { text: more.text }), ...(more.back && { back: true }) });
    else if (at === null || e.ask.rows[at]) e.done(at ?? undefined);
  }
  /** Ends the run at once. What still waited comes back, so that nothing you wrote is lost. */
  async stop() {
    const back = this.#waiting(); this.#said = [];
    if (this.busy) { this.#stopping = true; this.#now = 'Stopping'; this.#left = null; }
    this.session.clearQueue(); for (const a of [...this.#ask]) a.done(undefined); this.#noSteps(); this.touch();
    if (this.session.isCompacting) this.session.abortCompaction();
    await this.session.abort(); this.#stopping = false; this.#cutOff(); this.touch();
    return back.filter((w) => !w.options.who || w.options.who === get('name')).map((w) => w.text);
  }
  #waiting() { const n = this.session.getSteeringMessages().length; return n ? this.#said.slice(-n) : []; }
  /** A message that waits is sent at once: what the agent is in the middle of ends there. */
  async hurry() {
    const list = this.#waiting(); if (!list.length) return;
    this.#said = []; this.session.clearQueue(); for (const a of [...this.#ask]) a.done(undefined);
    this.#now = 'Reading your message'; this.touch(); await this.session.abort(); this.#cutOff();
    const images = list.flatMap((w) => w.options.images ?? []);
    await this.send(list.map((w) => w.text).join('\n\n'), { who: list[0]!.options.who, ...(images.length && { images }) });
  }
  /** Takes one waiting message back. The others keep their place. */
  async unsay(at: number) {
    const list = this.#waiting(), one = list[at]; if (!one) return '';
    this.#said = []; this.session.clearQueue();
    for (const w of list) if (w !== one) await this.send(w.text, w.options);
    this.touch(); return one.text;
  }
  mode(mode: Mode) { setMode(this.#api(), this.ctx, mode); this.touch(); }
  #api(): any { const s = this.session; return { getActiveTools: () => s.getActiveToolNames(), setActiveTools: (t: string[]) => s.setActiveToolsByName(t), getAllTools: () => s.getAllTools() }; }
  effort(level: string) {
    const all = level === 'agentic';
    if (!all && !(this.session.getAvailableThinkingLevels() as string[]).includes(level)) throw new Error('This model does not have that effort');
    if (all !== agentic.has(this.id)) { all ? agentic.add(this.id) : agentic.delete(this.id); this.session.sessionManager.appendCustomEntry('penguin.agentic', all); }
    // The model takes the most it has.
    this.session.setThinkingLevel((all ? 'max' : level) as any); this.touch();
  }
  async model(runtime: ModelRuntime, provider: string, id?: string) {
    const list = runtime.getAvailableSnapshot().filter((m) => m.provider === provider), model = id ? list.find((m) => m.id === id) : list.find((m) => m.id === PREFERRED[provider]) ?? list[0];
    if (!model) throw new Error('This model is not signed in');
    await this.session.setModel(model); this.touch();
  }

  /** The same model with what is known of it now, for instance another context. */
  async renew(runtime: ModelRuntime) {
    const m = this.session.model, now = m && runtime.getAvailableSnapshot().find((x) => x.provider === m.provider && x.id === m.id);
    if (now && !this.busy && now.contextWindow !== m.contextWindow) { await this.session.setModel(now); this.touch(); }
  }

  async points() {
    let tree: string | undefined; const out: { id: string; text: string; at: number; tree?: string }[] = [];
    for (const e of this.session.sessionManager.getBranch() as any[]) {
      if (e.type === 'custom' && e.customType === 'penguin.checkpoint') tree = e.data?.tree;
      const i = this.items.get(e.id);
      if (i?.kind === 'you') { out.unshift({ id: e.id, text: i.text.split('\n')[0]!.slice(0, 120), at: i.at, tree }); tree = undefined; }
    }
    return out;
  }
  async changedSince(id: string) { const p = (await this.points()).find((x) => x.id === id); if (!p?.tree) return []; return (await new Checkpoints(this.cwd).changed(p.tree)).files; }
  async rewind(id: string, files: boolean) {
    if (this.busy) throw new Error('Stop the agent first');
    const p = (await this.points()).find((x) => x.id === id);
    if (!p) throw new Error('That checkpoint is gone');
    if (files && p.tree) { const c = new Checkpoints(this.cwd); await c.restore(p.tree, (await c.changed(p.tree)).now); }
    const r = await this.session.navigateTree(id, { summarize: false });
    this.#reread(); this.live = [];
    this.#emit({ type: 'items', room: this.id, all: [...this.items.values()], live: [] }); this.touch();
    return r.editorText ?? '';
  }

  async close() {
    clearTimeout(this.#timer); clearTimeout(this.#liveTimer); clearInterval(this.#clock);
    if (this.busy) await this.stop();
    this.#off(); answerFor(this.id, undefined); forget(this.id); agentsOf.delete(this.id); touches.delete(this.id); groupOf.delete(this.id); speaker.delete(this.id); stepsOf.delete(this.id);
    await this.session.extensionRunner.emit({ type: 'session_shutdown', reason: 'quit' } as any).catch(() => {});
    this.session.dispose();
  }
}
export type Ctx = ExtensionContext;
