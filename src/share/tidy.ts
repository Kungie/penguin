// What comes from the other side of a shared session is written anew, field by field. A friend's Waddle can be a changed one:
// it gets no event through that it should not send, no field of another kind, and nothing that stops this one.
import type { AssistantMessage } from '@earendil-works/pi-ai';
import { goodLevel } from '../levels.ts';
import { MODES } from '../state.ts';

const words = (v: unknown, max = 200_000) => (typeof v === 'string' ? v.slice(0, max) : '');
const maybe = (v: any, ...keys: string[]) => Object.fromEntries(keys.filter((k) => typeof v[k] === 'string').map((k) => [k, words(v[k])]));
const number = (v: unknown, max = 1e15) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0);
const list = <T>(v: unknown, f: (x: any) => T | undefined, most = 1000): T[] => (Array.isArray(v) ? v : []).slice(0, most).flatMap((x) => { const y = x && typeof x === 'object' ? f(x) : undefined; return y === undefined ? [] : [y]; });
const texts = (v: unknown, most = 100) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').slice(0, most).map((x) => words(x));
/** Letters that are not seen, or that turn the direction of a line, let one name look like another. */
export const plainName = (v: unknown, max = 40) => words(v, 400).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u3164\u115f\u1160\uffa0]/gu, '').replace(/[\n:]/g, ' ').trim().slice(0, max);

const flat = (v: any) => Object.fromEntries(Object.entries(v).filter(([, x]) => ['string', 'number', 'boolean'].includes(typeof x)).slice(0, 40).map(([k, x]) => [k, typeof x === 'string' ? words(x) : x]));
function item(i: any) {
  const id = words(i.id, 200); if (!id) return;
  switch (i.kind) {
    case 'you': return { id, kind: 'you', text: words(i.text), at: number(i.at), images: number(i.images, 100), ...(typeof i.who === 'string' && { who: plainName(i.who) }), ...(Array.isArray(i.files) && { files: texts(i.files, 20) }) };
    case 'text': case 'thinking': return { id, kind: i.kind, text: words(i.text) };
    case 'note': return { id, kind: 'note', text: words(i.text), ...(i.tone === 'error' && { tone: 'error' }) };
    case 'tool': { const n = i.input && typeof i.input === 'object' ? i.input : {}; return { id, kind: 'tool', tool: words(i.tool, 200), on: words(i.on, 1000), state: ['run', 'ok', 'error'].includes(i.state) ? i.state : 'ok', out: words(i.out), input: { ...flat(n), ...(Array.isArray(n.edits) && { edits: list(n.edits, flat, 200) }), ...(Array.isArray(n.questions) && { questions: list(n.questions, flat, 10) }) }, ...(i.more === true && { more: true }), ...(i.part === true && { part: true }), ...(number(i.faults) && { faults: number(i.faults) }) }; }
  }
}
const RINGS = ['rules', 'notes', 'near', 'far'];
function meta(m: any) {
  const c = m.context && typeof m.context === 'object' ? m.context : {};
  return {
    title: words(m.title, 300), cwd: words(m.cwd, 2000), mode: MODES.includes(m.mode) ? m.mode : 'ask', busy: m.busy === true, failed: m.failed === true, compacting: m.compacting === true, stopping: m.stopping === true, hand: false,
    since: number(m.since), left: m.left === null ? null : number(m.left), now: words(m.now, 500), model: m.model && typeof m.model === 'object' ? { ...maybe(m.model, 'id', 'provider', 'name', 'label', 'family'), local: m.model.local === true } : null,
    effort: words(m.effort, 40), efforts: texts(m.efforts, 20), relay: typeof m.relay === 'string' ? words(m.relay, 40) : null, steps: list(m.steps, (s) => ({ text: words(s.text, 500), state: ['todo', 'now', 'done'].includes(s.state) ? s.state : 'todo' })),
    agents: list(m.agents, (a) => ({ ...flat(a), level: goodLevel(a.level), bird: words(a.bird, 20), now: words(a.now, 500), task: words(a.task) }), 40), touches: list(m.touches, (t) => ({ file: words(t.file, 2000), who: plainName(t.who), at: number(t.at), ...(typeof t.over === 'string' && { over: plainName(t.over) }) })),
    ask: m.ask && typeof m.ask === 'object' ? { title: words(m.ask.title, 500) } : null, queue: texts(m.queue), waits: list(m.waits, (w) => ({ who: plainName(w.who), text: words(w.text, 500) })),
    context: { used: number(c.used), size: number(c.size), percent: number(c.percent, 1000), rings: list(c.rings, (r) => (RINGS.includes(r.id) ? { id: r.id, name: words(r.name, 60), detail: words(r.detail, 200), tokens: number(r.tokens) } : undefined), 4) },
  };
}
/** What a host may put on a friend's screen: the conversation and how it stands. Undefined for anything else. */
export function fromHost(e: any): any {
  if (!e || typeof e !== 'object') return;
  if (e.type === 'items') return { type: 'items', ...(Array.isArray(e.all) && { all: list(e.all, item, 20_000) }), ...(Array.isArray(e.add) && { add: list(e.add, item) }), ...(Array.isArray(e.live) && { live: list(e.live, item) }) };
  if (e.type === 'meta' && e.meta && typeof e.meta === 'object') return { type: 'meta', meta: meta(e.meta) };
}
export const tone = (v: unknown) => (typeof v === 'string' && /^(?:cloud|mask|local|violet|rose)$/.test(v) ? v : 'ink');
export const peopleFrom = (v: unknown) => list(v, (p) => ({ id: words(p.id, 60), name: plainName(p.name), bird: words(p.bird, 20), tone: tone(p.tone), level: goodLevel(p.level), role: ['viewer', 'editor', 'host'].includes(p.role) ? p.role : 'viewer', here: p.here === true, typing: p.typing === true, pays: words(p.pays, 60), ...(typeof p.doing === 'string' && { doing: words(p.doing, 300) }) }), 40);

// The other way: the answer of a friend's model, which the host's session keeps and acts on.
const plain = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v);
const call = (b: any) => ({ type: 'toolCall' as const, id: words(b.id, 2000), name: words(b.name, 200), arguments: b.arguments, ...maybe(b, 'thoughtSignature', 'namespace', 'argumentsError') });
function block(b: any): any {
  if (b.type === 'text' && typeof b.text === 'string') return { type: 'text', text: b.text, ...maybe(b, 'textSignature') };
  if (b.type === 'thinking' && typeof b.thinking === 'string') return { type: 'thinking', thinking: b.thinking, ...maybe(b, 'thinkingSignature'), ...(b.redacted === true && { redacted: true }) };
  if (b.type === 'toolCall' && typeof b.id === 'string' && typeof b.name === 'string' && plain(b.arguments)) return call(b);
}
export function messageFrom(m: any): AssistantMessage | undefined {
  if (!plain(m) || !Array.isArray(m.content)) return;
  const u = plain(m.usage) ? m.usage : {}, c = plain(u.cost) ? u.cost : {}, n = (o: any, ...keys: string[]) => Object.fromEntries(keys.map((k) => [k, number(o[k], 1e9)]));
  return {
    role: 'assistant', content: list(m.content, block), api: words(m.api, 60), provider: words(m.provider, 60), model: words(m.model, 120), ...maybe(m, 'responseId', 'responseModel', 'errorMessage'),
    usage: { ...n(u, 'input', 'output', 'cacheRead', 'cacheWrite', 'totalTokens'), cost: n(c, 'input', 'output', 'cacheRead', 'cacheWrite', 'total') }, stopReason: ['stop', 'length', 'toolUse', 'error', 'aborted'].includes(m.stopReason) ? m.stopReason : 'error', timestamp: number(m.timestamp) || Date.now(),
  } as any;
}
const PARTS = /^(?:start|(?:text|thinking|toolcall)_(?:start|delta|end))$/;
export function partFrom(e: any): any {
  if (!plain(e)) return;
  if (e.type === 'done' || e.type === 'error') { const m = messageFrom(e.message ?? e.error); return m && (e.type === 'done' ? { type: 'done', reason: m.stopReason, message: m } : { type: 'error', reason: m.stopReason === 'aborted' ? 'aborted' : 'error', error: m }); }
  const partial = PARTS.test(e.type) && messageFrom(e.partial); if (!partial) return;
  if (e.type === 'toolcall_end' && !(plain(e.toolCall) && plain(e.toolCall.arguments))) return;
  return { type: e.type, contentIndex: number(e.contentIndex, 1e4), partial, ...maybe(e, 'delta', 'content'), ...(e.type === 'toolcall_end' && { toolCall: call(e.toolCall) }) };
}
