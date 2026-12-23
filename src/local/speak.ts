// Talks to a model you run yourself. Ollama is asked in its own language, because only there it can be told how much context
// to load: by default it loads little and cuts the start of the conversation off without a word. The others speak OpenAI's.
import type { AssistantMessage } from '@earendil-works/pi-ai';
import { convertMessages } from '@earendil-works/pi-ai/api/openai-completions';
import { AssistantMessageEventStream } from '@earendil-works/pi-ai/utils/event-stream';
import { parseToolCallArguments } from '@earendil-works/pi-ai/utils/json-parse';
import { resolveTranscriptTools } from '@earendil-works/pi-ai/utils/transcript';
import { Refused } from '../far/ssh.ts';
import { leak, Sieve } from './leak.ts';
import { ask, call, read } from './wire.ts';

/** What is known of a model besides what pi keeps. `think`: it can be switched, has levels, or always does. */
export type Known = { kind: 'ollama' | 'openai'; base: string; window: number; think?: 'switch' | 'levels' | 'always'; /** Makes it ready with this much context before the first request. */ load?: () => Promise<void>; /** It says how far it has read. */ progress?: boolean; /** It gets the short set of tools and rules. */ small?: boolean };
export const known = new Map<string, Known>();
export const keyOf = (m: { provider: string; id: string }) => `${m.provider}/${m.id}`;

type News = (session: string, doing: string | null) => void;
const listeners = new Set<News>();
/** Says when a model is loaded or reads, because on a small computer that takes minutes. Null: it answers. */
export const onReading = (f: News) => { listeners.add(f); return () => { listeners.delete(f); }; };

type Part = { text?: string; thinking?: string; calls?: { index: number; id?: string; name?: string; args?: string | object }[]; stop?: string; usage?: { all: number; cached: number; out: number }; read?: number };

const COMPAT = { supportsDeveloperRole: false, supportsStore: false, supportsStrictMode: false, requiresNonNullAssistantContent: true } as any;

export function bodyOf(model: any, context: any, options: any, k: Known) {
  const tools = resolveTranscriptTools(context.messages, 'none').requestTools.map((t: any) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const messages: any[] = convertMessages(model, context, COMPAT);
  const on = !!options.reasoning && options.reasoning !== 'off', most = Math.min(options.maxTokens ?? model.maxTokens, model.maxTokens);
  if (k.kind === 'openai') return {
    model: model.id, messages, ...(tools.length && { tools }), stream: true, stream_options: { include_usage: true }, max_tokens: most, ...(options.temperature !== undefined && { temperature: options.temperature }),
    ...(k.think === 'switch' && { chat_template_kwargs: { enable_thinking: on } }), ...(k.think === 'levels' && { reasoning_effort: on ? options.reasoning : 'low' }), ...(k.progress && { return_progress: true }),
  };
  const names = new Map<string, string>();
  return {
    model: model.id, ...(tools.length && { tools }), stream: true,
    // Rather an error than a conversation without its beginning: after the error it is compacted.
    truncate: false, shift: false,
    ...(k.think === 'switch' && { think: on }), ...(k.think === 'levels' && { think: on ? options.reasoning : 'low' }),
    options: { num_ctx: k.window, num_predict: most, ...(options.temperature !== undefined && { temperature: options.temperature }) },
    messages: messages.map((m) => {
      const parts = Array.isArray(m.content) ? m.content : [], images = parts.filter((p: any) => p.type === 'image_url').map((p: any) => p.image_url.url.replace(/^data:[^,]*,/, ''));
      for (const c of m.tool_calls ?? []) names.set(c.id, c.function.name);
      return {
        role: m.role, content: Array.isArray(m.content) ? parts.filter((p: any) => p.type === 'text').map((p: any) => p.text).join('\n') : m.content ?? '',
        ...(images.length && { images }), ...(m.reasoning_content && { thinking: m.reasoning_content }),
        ...(m.tool_calls && { tool_calls: m.tool_calls.map((c: any) => ({ id: c.id, function: { name: c.function.name, arguments: JSON.parse(c.function.arguments) } })) }),
        ...(m.role === 'tool' && { tool_name: names.get(m.tool_call_id), tool_call_id: m.tool_call_id }),
      };
    }),
  };
}

const said = (e: any) => String(typeof e === 'string' ? e : e?.message ?? JSON.stringify(e)).slice(0, 600);
/** A call that the model garbled is worth another try, and pi tries again what a server got wrong. */
const failed = (text: string) => new Error(/tool.?call|xml syntax|parse|unmarshal|invalid character/i.test(text) ? `server error: the model wrote a tool call nobody can read (${text})` : text);

async function* parts(res: AsyncIterable<any>, kind: Known['kind']): AsyncGenerator<Part> {
  let rest = '';
  const lines = async function* () { for await (const d of res) { rest += d; for (let at; (at = rest.indexOf('\n')) >= 0; rest = rest.slice(at + 1)) yield rest.slice(0, at).trim(); } if (rest.trim()) yield rest.trim(); };
  for await (let line of lines()) {
    if (kind === 'openai') { if (!line.startsWith('data:')) continue; line = line.slice(5).trim(); if (line === '[DONE]') return; }
    if (!line) continue;
    const j = JSON.parse(line); if (j.error) throw failed(said(j.error));
    if (kind === 'ollama') {
      const m = j.message ?? {};
      yield { text: m.content, thinking: m.thinking, calls: m.tool_calls?.map((c: any) => ({ index: -1, id: c.id, name: c.function?.name, args: c.function?.arguments ?? {} })),
        ...(j.done && { stop: j.done_reason ?? 'stop', usage: { all: j.prompt_eval_count ?? 0, cached: j.prompt_eval_cached_count ?? 0, out: j.eval_count ?? 0 } }) };
    } else {
      const c = j.choices?.[0], d = c?.delta ?? {}, p = j.prompt_progress, u = j.usage;
      yield { text: d.content, thinking: d.reasoning_content ?? d.reasoning, calls: d.tool_calls?.map((x: any) => ({ index: x.index ?? 0, id: x.id, name: x.function?.name, args: x.function?.arguments })), stop: c?.finish_reason ?? undefined,
        ...(u && { usage: { all: u.prompt_tokens ?? 0, cached: u.prompt_tokens_details?.cached_tokens ?? 0, out: u.completion_tokens ?? 0 } }), ...(p?.total && { read: Math.floor(100 * p.processed / p.total) }) };
    }
  }
}

export function speak(model: any, context: any, options: any = {}): AssistantMessageEventStream {
  const stream = new AssistantMessageEventStream(), session = String(options.sessionId ?? ''), k = known.get(keyOf(model));
  const out: AssistantMessage = { role: 'assistant', content: [], api: model.api, provider: model.provider, model: model.id, timestamp: Date.now(), stopReason: 'stop',
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } } };
  let told = '', first = false, watch: NodeJS.Timeout | undefined;
  const tell = (text: string | null) => { if ((text ?? '') === told) return; told = text ?? ''; if (session) for (const f of listeners) f(session, text); };
  const content = out.content as any[]; let open: any;
  const at = () => content.indexOf(open);
  const close = () => { if (!open) return; const contentIndex = at(); stream.push(open.type === 'text' ? { type: 'text_end', contentIndex, content: open.text, partial: out } : { type: 'thinking_end', contentIndex, content: open.thinking, partial: out }); open = undefined; };
  const write = (type: 'text' | 'thinking', delta: string) => {
    if (!delta) return;
    if (open?.type !== type) { if (!delta.trim()) return; close(); open = type === 'text' ? { type, text: '' } : { type, thinking: '', thinkingSignature: 'reasoning_content' }; content.push(open); stream.push({ type: `${type}_start`, contentIndex: at(), partial: out } as any); }
    open[type] += delta; stream.push({ type: `${type}_delta`, contentIndex: at(), delta, partial: out } as any);
  };
  const use = (id: string | undefined, name: string, args: object, argumentsError?: unknown) => {
    close(); const toolCall: any = { type: 'toolCall', id: id || `call_${Math.random().toString(36).slice(2, 11)}`, name, arguments: args, ...(argumentsError !== undefined && { argumentsError }) };
    content.push(toolCall); const contentIndex = content.length - 1;
    stream.push({ type: 'toolcall_start', contentIndex, partial: out }); stream.push({ type: 'toolcall_delta', contentIndex, delta: JSON.stringify(args), partial: out }); stream.push({ type: 'toolcall_end', contentIndex, toolCall, partial: out });
  };

  void (async () => {
    try {
      if (!k) throw new Error('This model is not there any more. Choose it again');
      // The guard judges a model by its address, so that has to be where this goes.
      if (model.baseUrl !== k.base) throw new Error('Not sent: this model points somewhere else');
      // Only the guard passes this on. Without it nothing is sent.
      if (typeof options.onPayload !== 'function') throw new Error('Not sent: the request did not come through the guard');
      const plain = bodyOf(model, context, options, k), body = JSON.stringify((await options.onPayload(plain, model)) ?? plain);
      options.signal?.throwIfAborted();
      const here = async () => (k.kind === 'ollama' ? !!(await ask(k.base, '/api/ps').catch(() => undefined))?.models?.some((m: any) => m.name === model.id && (m.runner === 'mlx' || m.context_length === k.window)) : true);
      const look = async (after: number) => { if (first) return; const up = await here(); if (first) return; tell(up ? 'Reading the conversation' : 'Loading the model'); if (!up) watch = setTimeout(look, after, after).unref(); };
      watch = setTimeout(look, 1500, 1500).unref();
      if (k.load) { tell('Loading the model'); await k.load(); tell('Reading the conversation'); }
      const res = await call(k.base, k.kind === 'ollama' ? '/api/chat' : '/v1/chat/completions', { method: 'POST', body, signal: options.signal });
      await options.onResponse?.({ status: res.statusCode ?? 0, headers: Object.fromEntries(Object.entries(res.headers).map(([a, b]) => [a, String(b)])) }, model);
      if (res.statusCode !== 200) { const text = await read(res, 20_000); let e: any = text; try { const j = JSON.parse(text); e = j.error ?? j.message ?? text; } catch { /* plain text */ } throw failed(said(e) || `The server answered ${res.statusCode}`); }
      stream.push({ type: 'start', partial: out });
      const sieve = new Sieve(write), names: string[] = resolveTranscriptTools(context.messages, 'none').requestTools.map((t: any) => t.name), calls = new Map<number, { id?: string; name: string; args: string }>();
      let stop: string | undefined, used = false;
      res.setEncoding('utf8');
      for await (const p of parts(res, k.kind)) {
        if (p.read !== undefined && !first) { clearTimeout(watch); tell(`Reading the conversation, ${p.read}%`); }
        if (!first && (p.text || p.thinking || p.calls?.length)) { first = true; clearTimeout(watch); tell(null); }
        if (p.thinking) write('thinking', p.thinking);
        if (p.text) sieve.add(p.text);
        for (const c of p.calls ?? []) {
          if (c.index < 0) { sieve.end(); use(c.id, c.name ?? '', c.args as object); used = true; continue; }
          const was = calls.get(c.index) ?? { name: '', args: '' }; calls.set(c.index, was); was.id ??= c.id; was.name += c.name ?? ''; was.args += typeof c.args === 'string' ? c.args : c.args ? JSON.stringify(c.args) : '';
        }
        if (p.stop) stop = p.stop;
        if (p.usage) { const u = out.usage; u.cacheRead = Math.min(p.usage.cached, p.usage.all); u.input = p.usage.all - u.cacheRead; u.output = p.usage.out; u.totalTokens = p.usage.all + p.usage.out; }
      }
      if (!stop) throw new Error('connection lost: the server stopped in the middle of the answer');
      // Small models write a call as text now and then. It is the same call, so it goes the same way, with the same questions.
      const wrote = used || calls.size ? undefined : leak(sieve.held, names);
      if (wrote) { sieve.drop(wrote.before); for (const c of wrote.calls) use(undefined, c.name, c.args); used = true; } else sieve.end();
      // Broken arguments go back to the model as an error of the tool, so that it can write them again.
      for (const c of calls.values()) { const { arguments: args, argumentsError } = parseToolCallArguments(c.args.trim() || '{}'); if (argumentsError && stop === 'length') break; use(c.id, c.name, args, argumentsError); used = true; }
      close();
      out.stopReason = stop === 'length' ? 'length' : used ? 'toolUse' : 'stop';
      tell(null); stream.push({ type: 'done', reason: out.stopReason as any, message: out });
    } catch (e: any) {
      close(); const stopped = !!options.signal?.aborted; out.stopReason = stopped ? 'aborted' : 'error';
      out.errorMessage = stopped ? 'Stopped' : e instanceof Refused ? e.message : e?.code === 'ECONNREFUSED' || e?.errors ? 'The server of this model does not run' : String(e?.message ?? e);
      tell(null); stream.push({ type: 'error', reason: out.stopReason, error: out });
    } finally { first = true; clearTimeout(watch); }
  })();
  return stream;
}
