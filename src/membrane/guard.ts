// The only way out. Every model call in pi goes through ModelRuntime, so that is where the guard sits.
// pi's own `before_provider_request` hook is not enough: compaction skips it, and an error in it sends the original.
import { lazyStream, type AssistantMessage, type Message, type Model } from '@earendil-works/pi-ai';
import { ModelRuntime } from '@earendil-works/pi-coding-agent';
import { familyOf } from '../family.ts';
import { record } from '../ledger.ts';
import { watched } from '../limits.ts';
import { familyName, get } from '../settings.ts';
import { state } from '../state.ts';
import { tally, Vault } from './detect.ts';

type AnyModel = Model<any>;
type Options = { onPayload?: (payload: unknown, model: AnyModel) => unknown; signal?: AbortSignal } & Record<PropertyKey, unknown>;

export const vault = new Vault();

const INSTALLED = Symbol.for('waddle.guard'), SEEN = Symbol('waddle.guarded');
/** Fields a provider signs or encrypts, or uses as an address. Changing them breaks the request and they hold no text of ours. */
const OPAQUE = new Set(['signature', 'thoughtSignature', 'thought_signature', 'encrypted_content', 'encryptedContent', 'redacted_thinking', 'id', 'call_id', 'tool_use_id', 'tool_call_id', 'item_id', 'response_id', 'previous_response_id', 'prompt_cache_key', 'session_id', 'model', 'type', 'role', 'mimeType', 'media_type', 'mime_type']);

export function isLocal(model: AnyModel): boolean {
  let host: string;
  // `ssh:` leads to another machine, whatever that one is called.
  try { const url = new URL(model.baseUrl); if (!/^https?:$/.test(url.protocol)) return false; host = url.hostname; } catch { return false; }
  // Ollama can pass a request on to its own cloud. Those models are not local.
  return (host === 'localhost' || host === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(host)) && !/[:-]cloud$/i.test(model.id);
}

/** Copies a value with every string changed. Returns the same object if nothing changed. */
export function walk(value: unknown, change: (text: string) => string, opaque?: Set<string>): unknown {
  if (typeof value === 'string') return change(value);
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 1e9) { const s = String(value), c = change(s); return c === s ? value : c; }
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    let out: unknown[] | undefined;
    value.forEach((v, i) => { const c = walk(v, change, opaque); if (c !== v) (out ??= [...value])[i] = c; });
    return out ?? value;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    const key = change(k), c = opaque?.has(k) && typeof v === 'string' ? v : walk(v, change, opaque);
    if (key !== k || c !== v) changed = true;
    out[key] = c;
  }
  return changed ? out : value;
}

const mask = (text: string) => vault.mask(text);

/** Thinking is sealed for the account that made it. For another account it is left out. */
function unseal(message: any, account: string | undefined) {
  if (message.role !== 'assistant' || message.account === account) return message;
  const { responseId, ...rest } = message;
  return { ...rest, content: message.content.filter((b: any) => b.type !== 'thinking').map(({ textSignature, thoughtSignature, ...b }: any) => b) };
}

function maskMessage(message: Message): Message {
  if (message.role === 'system') {
    const { timestamp, role, ...rest } = message;
    return { role, timestamp, ...(walk(rest, mask, OPAQUE) as object) } as Message;
  }
  if (typeof message.content === 'string') return { ...message, content: mask(message.content) } as Message;
  const content = (message.content as any[]).flatMap((block) => {
    switch (block.type) {
      case 'text': return [{ ...block, text: mask(block.text) }];
      case 'image': return [{ type: 'text', text: '[Image withheld: it cannot be masked]' }];
      // Signed thinking cannot be edited, so thinking that holds a real value is left out.
      case 'thinking': return mask(block.thinking) === block.thinking ? [block] : [];
      case 'toolCall': return [{ ...block, arguments: walk(block.arguments, mask), ...(block.argumentsError && { argumentsError: mask(block.argumentsError) }) }];
      default: throw new Error(`Waddle does not know how to mask "${block.type}"`);
    }
  });
  const out: any = { ...message, content };
  if (out.errorMessage) out.errorMessage = mask(out.errorMessage);
  delete out.details;
  return out;
}

const cache = new WeakMap<object, { version: number; account: string | undefined; masked: Message }>();
function maskMessages(messages: readonly Message[], account?: string): Message[] {
  const once = () => messages.map((m) => {
    const hit = cache.get(m);
    if (hit?.version === vault.version && hit.account === account) return hit.masked;
    const masked = maskMessage(unseal(m, account));
    cache.set(m, { version: vault.version, account, masked });
    return masked;
  });
  // A value first seen late in the transcript may also stand earlier in it, so go again until nothing new turns up.
  let out: Message[], version: number;
  do { version = vault.version; out = once(); } while (vault.version !== version);
  return out;
}

const unmask = (text: string) => vault.unmask(text);

/** Puts the real values back in an answer, in place, so that the screen, the tools and the session have them. */
function restore(message: AssistantMessage) {
  for (const block of message.content) {
    if (block.type === 'text') block.text = unmask(block.text);
    else if (block.type === 'toolCall') block.arguments = walk(block.arguments, unmask) as typeof block.arguments;
  }
  if (message.errorMessage) message.errorMessage = unmask(message.errorMessage);
}

function restoring(source: any, account?: string) {
  const own = (message: any) => { restore(message); if (account) message.account = account; };
  return {
    async *[Symbol.asyncIterator]() {
      for await (const event of source) {
        const message = event.message ?? event.error ?? event.partial;
        if (message) own(message);
        if (event.type === 'text_end') event.content = unmask(event.content);
        if (event.type === 'toolcall_end') event.toolCall.arguments = walk(event.toolCall.arguments, unmask);
        yield event;
      }
    },
    async result() { const message = await source.result(); own(message); return message; },
  };
}

/** Someone else who sends a session's requests from their own machine, with their own account. */
export type Payer = { who: string; pay(context: any, options: Options): { stream: any; host: string; provider: string; model: string } };
const payers = new Map<string, Payer>();
export const paidBy = (session: string, payer: Payer | undefined) => { payer ? payers.set(session, payer) : payers.delete(session); };

export const payerFor = (session: string) => payers.get(session);

function refuse(model: AnyModel): string | undefined {
  const family = familyOf(model.provider);
  if (family && family !== 'local' && get(`allow.${family}`) === 'off') return `Not sent: ${familyName(family)} is set to get nothing. Change it in settings, under Models.`;
  if (state.level === 'Local' && !isLocal(model)) return 'Not sent: the level is Local and this model is not on this machine. Use /model or /mask.';
}

function guardStream(original: (model: AnyModel, context: any, options?: any) => any) {
  return function (this: unknown, model: AnyModel, context: any, options: Options = {}) {
    if (options[SEEN]) return original.call(this, model, context, options);
    if (isLocal(model)) return original.call(this, model, context, { ...options, [SEEN]: true, onPayload: async (payload: unknown, target: AnyModel) => {
      if (!isLocal(target)) throw new Error('Not sent: this local model points to another machine');
      return options.onPayload?.(payload, target);
    } });
    return lazyStream(model, async () => {
      const payer = typeof options.sessionId === 'string' ? payers.get(options.sessionId) : undefined;
      const why = payer && state.level !== 'Local' ? undefined : refuse(model);
      if (why) throw new Error(why);
      const family = familyOf(model.provider);
      const masking = state.level !== 'Cloud' || !!payer || (!!family && family !== 'local' && get(`allow.${family}`) === 'mask');
      const level = masking ? 'Mask' : 'Cloud';
      const safe = masking
        ? { ...context, ...(context.systemPrompt && { systemPrompt: mask(context.systemPrompt) }), ...(context.tools && { tools: walk(context.tools, mask, OPAQUE) }), messages: maskMessages(context.messages, payer?.who) }
        : { ...context, messages: context.messages.map((m: any) => unseal(m, undefined)) };
      const onPayload = async (payload: unknown, target: AnyModel) => {
        payload = (await options.onPayload?.(payload, target)) ?? payload;
        // Last look, at exactly what goes on the wire.
        if (masking) payload = walk(payload, mask, OPAQUE);
        const text = JSON.stringify(payload);
        if (state.level === 'Local') throw new Error(refuse(target) ?? 'Not sent');
        record({ at: Date.now(), provider: target.provider, model: target.id, host: hostOf(target), bytes: Buffer.byteLength(text), level, masked: masking ? tally(text) : {} });
        return payload;
      };
      if (payer) {
        const text = JSON.stringify(safe), paid = payer.pay(safe, options);
        record({ at: Date.now(), provider: paid.provider, model: paid.model, host: paid.host, bytes: Buffer.byteLength(text), level, masked: tally(text) });
        return restoring(paid.stream, payer.who);
      }
      const inner = original.call(this, model, safe, { ...options, ...watched(options, model.provider), onPayload, [SEEN]: true });
      return masking ? restoring(inner) : inner;
    }, undefined, options.signal);
  };
}

function hostOf(model: AnyModel) { try { return new URL(model.baseUrl).host; } catch { return model.provider; } }

function guardOther(name: string, original: (...args: any[]) => any) {
  return function (this: unknown, model: AnyModel, ...rest: any[]) {
    if (isLocal(model)) return original.call(this, model, ...rest);
    throw new Error(`Not sent: Waddle has no guard for ${name}`);
  };
}

/** Puts the guard in place. Throws if pi no longer looks the way the guard expects, so Waddle does not start without it. */
export function install() {
  const proto = ModelRuntime.prototype as any;
  if (proto[INSTALLED]) return;
  for (const name of ['stream', 'streamSimple', 'streamDeferred', 'fetchDeferred', 'generateImages', 'classify'])
    if (typeof proto[name] !== 'function') throw new Error(`Waddle cannot guard this version of pi: ModelRuntime.${name} is missing`);
  proto.stream = guardStream(proto.stream);
  proto.streamSimple = guardStream(proto.streamSimple);
  for (const name of ['streamDeferred', 'fetchDeferred', 'generateImages', 'classify']) proto[name] = guardOther(name, proto[name]);
  proto[INSTALLED] = true;
}
