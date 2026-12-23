// Models you run yourself: what arrives at the server, what is learned from it, and what small models get wrong.
import './apart.ts';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { leak, Sieve } from '../src/local/leak.ts';
import { bodyOf, keyOf, known, onReading, speak } from '../src/local/speak.ts';
import { add, away, discover, fits, goodServer, perToken, remove, servers } from '../src/local/find.ts';
import { isLocal } from '../src/membrane/guard.ts';
import { compactAt } from '../src/context/huddle.ts';
import { cut } from '../src/features/small.ts';

const TOOL = { name: 'read', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } };
const open: { close(): void }[] = []; after(() => { for (const s of open) s.close(); });
/** A server that gives the same lines each time and keeps what it was asked. */
async function fake(answer: (path: string, body: any) => { status?: number; lines: string[] } | undefined, host = '127.0.0.1') {
  const seen: { path: string; body: any }[] = [];
  const server = createServer(async (q: IncomingMessage, r) => { let raw = ''; for await (const d of q) raw += d; const body = raw ? JSON.parse(raw) : undefined; seen.push({ path: q.url!, body }); const a = answer(q.url!, body); if (!a) return void r.writeHead(404).end('{}'); r.writeHead(a.status ?? 200); for (const l of a.lines) r.write(`${l}\n`); r.end(); });
  await new Promise<void>((ok) => server.listen(0, host, ok)); server.unref(); open.push({ close: () => { server.closeAllConnections(); server.close(); } });
  return { seen, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}
const context = (text = 'What is in a.txt?', more: any[] = []) => ({ messages: [{ role: 'system', content: 'You help.', toolsAdded: [TOOL], timestamp: 1 }, { role: 'user', content: text, timestamp: 1 }, ...more] }) as any;
const model = (base: string, id = 'm') => ({ provider: 'local-1', id, api: 'waddle-local', baseUrl: base, reasoning: true, input: ['text', 'image'], contextWindow: 16384, maxTokens: 8000 }) as any;
const events = async (s: AsyncIterable<any>) => { const all = []; for await (const e of s) all.push(e); return all; };
const pass = { onPayload: async (p: unknown) => p, reasoning: 'medium' };

test('Ollama is told how much context to load, and never to cut the conversation without a word', async () => {
  const s = await fake((p) => p === '/api/chat' ? { lines: ['{"message":{"thinking":"Hm"}}', '{"message":{"content":"I look."}}', '{"message":{"tool_calls":[{"id":"c1","function":{"name":"read","arguments":{"path":"a.txt"}}}]}}', '{"message":{"content":""},"done":true,"done_reason":"stop","prompt_eval_count":100,"prompt_eval_cached_count":60,"eval_count":9}'] } : undefined), m = model(s.base);
  known.set(keyOf(m), { kind: 'ollama', base: s.base, window: 16384, think: 'switch' });
  const more = [{ role: 'assistant', provider: 'local-1', model: 'm', api: 'waddle-local', content: [{ type: 'thinking', thinking: 'Before', thinkingSignature: 'reasoning_content' }, { type: 'toolCall', id: 'c0', name: 'read', arguments: { path: 'b' } }], stopReason: 'toolUse', timestamp: 1, usage: {} }, { role: 'toolResult', toolCallId: 'c0', toolName: 'read', content: [{ type: 'text', text: 'bee' }], isError: false, timestamp: 1 }];
  const all = await events(speak(m, context('Look', more), pass)), last = all.at(-1), sent = s.seen.find((x) => x.path === '/api/chat')!.body;
  assert.equal(sent.options.num_ctx, 16384); assert.equal(sent.truncate, false); assert.equal(sent.shift, false); assert.equal(sent.think, true);
  assert.equal(sent.tools[0].function.name, 'read');
  assert.deepEqual(sent.messages.map((x: any) => x.role), ['system', 'user', 'assistant', 'tool']);
  assert.deepEqual(sent.messages[2].tool_calls[0].function, { name: 'read', arguments: { path: 'b' } }); assert.equal(sent.messages[2].thinking, 'Before'); assert.equal(sent.messages[3].tool_name, 'read');
  assert.equal(last.type, 'done'); assert.equal(last.reason, 'toolUse');
  assert.deepEqual(last.message.content.map((b: any) => b.type), ['thinking', 'text', 'toolCall']); assert.deepEqual(last.message.content[2].arguments, { path: 'a.txt' });
  assert.deepEqual([last.message.usage.input, last.message.usage.cacheRead, last.message.usage.output], [40, 60, 9]);
});

test('Thinking can be switched off, and a picture goes along', () => {
  const m = model('http://127.0.0.1:1'), c = context(); c.messages[1].content = [{ type: 'text', text: 'See' }, { type: 'image', mimeType: 'image/png', data: 'QUJD' }];
  const b: any = bodyOf(m, c, {}, { kind: 'ollama', base: '', window: 8192, think: 'switch' });
  assert.equal(b.think, false); assert.deepEqual(b.messages[1], { role: 'user', content: 'See', images: ['QUJD'] });
  const o: any = bodyOf(m, c, {}, { kind: 'openai', base: '', window: 8192, think: 'switch', progress: true });
  assert.deepEqual(o.chat_template_kwargs, { enable_thinking: false }); assert.equal(o.return_progress, true); assert.equal(o.messages[1].content[1].image_url.url, 'data:image/png;base64,QUJD');
});

test('Without the guard nothing is sent, and what the guard changes is what arrives', async () => {
  const s = await fake(() => ({ lines: ['{"message":{"content":"ok"},"done":true,"done_reason":"stop"}'] })), m = model(s.base); known.set(keyOf(m), { kind: 'ollama', base: s.base, window: 8192 });
  const [bad] = (await events(speak(m, context(), {}))).slice(-1); assert.equal(bad.type, 'error'); assert.match(bad.error.errorMessage, /guard/); assert.equal(s.seen.length, 0);
  const [no] = (await events(speak(m, context(), { onPayload: async () => { throw new Error('Not sent: no'); } }))).slice(-1); assert.equal(no.error.errorMessage, 'Not sent: no'); assert.equal(s.seen.filter((x) => x.path === '/api/chat').length, 0);
  const [other] = (await events(speak({ ...m, baseUrl: 'http://127.0.0.1:1' }, context(), pass))).slice(-1); assert.match(other.error.errorMessage, /somewhere else/); assert.equal(s.seen.filter((x) => x.path === '/api/chat').length, 0);
  await events(speak(m, context('secret'), { onPayload: async (p: any) => JSON.parse(JSON.stringify(p).replaceAll('secret', '⟦X·1⟧')) }));
  assert.equal(JSON.stringify(s.seen).includes('secret'), false); assert.ok(JSON.stringify(s.seen).includes('⟦X·1⟧'));
});

test('A server that speaks OpenAI: calls in pieces, thoughts, how far it has read', async () => {
  const d = (x: object, more = {}) => `data: ${JSON.stringify({ choices: [{ delta: x, ...more }] })}\n`;
  const s = await fake((p) => p === '/v1/chat/completions' ? { lines: [`data: ${JSON.stringify({ choices: [{ delta: {} }], prompt_progress: { total: 200, processed: 80, cache: 0 } })}\n`, d({ reasoning_content: 'Hm' }), d({ tool_calls: [{ index: 0, id: 'x', function: { name: 'read', arguments: '{"pa' } }] }), d({ tool_calls: [{ index: 0, function: { arguments: 'th":"a"}' } }] }), d({}, { finish_reason: 'tool_calls' }), `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 20 } } })}\n`, 'data: [DONE]\n'] } : undefined), m = model(s.base);
  known.set(keyOf(m), { kind: 'openai', base: s.base, window: 8192, progress: true });
  const news: (string | null)[] = [], off = onReading((id, x) => { if (id === 's1') news.push(x); }), last = (await events(speak(m, context(), { ...pass, sessionId: 's1' }))).at(-1); off();
  assert.deepEqual(last.message.content.at(-1).arguments, { path: 'a' }); assert.equal(last.reason, 'toolUse'); assert.equal(last.message.usage.cacheRead, 20);
  assert.deepEqual(news, ['Reading the conversation, 40%', null]);
});

test('What goes wrong is said in words, and what pi can mend it recognises', async () => {
  const of = async (lines: string[], status = 200) => { const s = await fake(() => ({ status, lines })), m = model(s.base); known.set(keyOf(m), { kind: 'ollama', base: s.base, window: 8192 }); return (await events(speak(m, context(), pass))).at(-1).error?.errorMessage; };
  const { isContextOverflow } = await import('@earendil-works/pi-ai');
  const long = await of(['{"error":"request (711 tokens) exceeds the available context size (512 tokens), try increasing it"}'], 400);
  assert.ok(isContextOverflow({ stopReason: 'error', errorMessage: long } as any));
  assert.match(await of(['{"message":{"content":"a"}}', '{"error":"XML syntax error on line 8: element <function> closed by </parameter>"}']), /^server error: /);
  assert.match(await of(['{"message":{"content":"half"}}']), /connection lost/);
  const m = model('http://127.0.0.1:9'); known.set(keyOf(m), { kind: 'ollama', base: 'http://127.0.0.1:9', window: 8192 });
  assert.equal((await events(speak(m, context(), pass))).at(-1).error.errorMessage, 'The server of this model does not run');
});

test('Through the guard: a server elsewhere gets stand-ins and its answer is put back, one here gets the words, and Local sends nothing away', async () => {
  const { ModelRuntime } = await import('@earendil-works/pi-coding-agent'), { install } = await import('../src/membrane/guard.ts'), { state } = await import('../src/state.ts'), { mkdtempSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  install(); const at = mkdtempSync(join(tmpdir(), 'local-')), runtime = await ModelRuntime.create({ authPath: join(at, 'auth.json'), modelsPath: join(at, 'models.json') });
  const s = await fake((p, b) => ({ '/v1/models': { lines: ['{"data":[{"id":"q:4b","owned_by":"library"}]}'] }, '/api/tags': { lines: ['{"models":[{"name":"q:4b","size":2500000000,"digest":"g"}]}'] }, '/api/ps': { lines: ['{"models":[]}'] }, '/api/show': { lines: ['{"capabilities":["completion","tools"],"details":{},"model_info":{}}'] },
    '/api/chat': { lines: [JSON.stringify({ message: { content: 'To ' } }), JSON.stringify({ message: { content: b?.messages?.at(-1)?.content }, done: true, done_reason: 'stop' })] } } as any)[p], '0.0.0.0');
  const port = Number(new URL(s.base).port), far = `http://0.0.0.0:${port}`, near = s.base, mail = 'ada@example.org', was = state.level;
  const say = async (provider: string) => { const m = runtime.getAvailableSnapshot().find((x) => x.provider === provider)!; assert.ok(m, provider); const from = s.seen.length, r = await runtime.streamSimple(m, { messages: [{ role: 'user', content: `Write to ${mail}`, timestamp: 1 }] } as any, { sessionId: 'x' }).result(); return { r: r as any, sent: JSON.stringify(s.seen.slice(from).filter((x) => x.path === '/api/chat')) }; };
  try {
    await add(runtime, far, () => {}); await add(runtime, near, () => {}); const away = `away-0.0.0.0-${port}`;
    state.level = 'Mask'; const one = await say(away); assert.ok(!one.sent.includes(mail)); assert.match(one.sent, /⟦EMAIL·/); assert.equal(one.r.content[0].text, `To Write to ${mail}`);
    const two = await say(`local-${port}`); assert.ok(two.sent.includes(mail));
    state.level = 'Local'; const three = await say(away); assert.equal(three.sent, '[]'); assert.match(three.r.errorMessage, /Not sent/); assert.ok((await say(`local-${port}`)).sent.includes(mail));
  } finally { state.level = was; remove(runtime, far, () => {}); remove(runtime, near, () => {}); }
});

test('A call written as text is a call; an example is not', () => {
  const n = ['read', 'bash'], one = (t: string) => leak(t, n)?.calls;
  assert.deepEqual(one('<tool_call>\n{"name":"read","arguments":{"path":"a"}}\n</tool_call>'), [{ name: 'read', args: { path: 'a' } }]);
  assert.deepEqual(one('<tool_call><function=read><parameter=path>\na b\n</parameter><parameter=limit>5</parameter></function></tool_call>'), [{ name: 'read', args: { path: 'a b', limit: 5 } }]);
  assert.deepEqual(one('```json\n{"name": "read", "parameters": {"path": "a"}}\n```'), [{ name: 'read', args: { path: 'a' } }]);
  assert.deepEqual(one('[TOOL_CALLS][{"name":"read","arguments":{"path":"a"}},{"name":"bash","arguments":{"command":"ls"}}]')?.length, 2);
  assert.equal(leak('I look.\n<function=bash>{"command":"ls"}</function>', n)?.before, 'I look.\n');
  for (const t of ['{"name":"Ada","age":3}', '{"name":"rm","arguments":{}}', 'Write `<tool_call>{"name":"read","arguments":{}}</tool_call>`', '```\n<tool_call>{"name":"read","arguments":{}}</tool_call>\n```', '<tool_call>{"name":"read","arguments":{}}</tool_call> does it', '{"name":"read","arguments":'] ) assert.equal(one(t), undefined, t);
});

test('Text streams on while a possible call is kept back', async () => {
  const run = (text: string, size: number) => { const got = { text: '', thinking: '' }; const s = new Sieve((t, d) => { got[t] += d; }); for (let i = 0; i < text.length; i += size) s.add(text.slice(i, i + size)); return { s, got }; };
  for (const size of [1, 3, 50]) {
    const a = run('<think>Hm, so</think>\n\nHere < is <b>text</b>', size); a.s.end(); assert.deepEqual(a.got, { text: 'Here < is <b>text</b>', thinking: 'Hm, so' });
    const b = run('I look.\n<tool_call>{"name":"read"', size); assert.equal(b.got.text, 'I look.\n');
    const c = run('{"a": 1} is JSON', size); c.s.end(); assert.equal(c.got.text, '{"a": 1} is JSON');
    const e = run('{"name":"read","arguments":{}}', size); assert.equal(e.got.text, '');
  }
  const s = await fake((p) => p === '/api/chat' ? { lines: ['{"message":{"content":"<tool_"}}', '{"message":{"content":"call>{\\"name\\":\\"read\\",\\"arguments\\":{\\"path\\":\\"a\\"}}</tool_call>"},"done":true,"done_reason":"stop"}'] } : undefined), m = model(s.base); known.set(keyOf(m), { kind: 'ollama', base: s.base, window: 8192 });
  const last = (await events(speak(m, context(), pass))).at(-1); assert.deepEqual(last.message.content.map((b: any) => [b.type, b.name]), [['toolCall', 'read']]); assert.equal(last.reason, 'toolUse');
});

test('The context fits the memory of the machine', () => {
  const info = { 'general.architecture': 'q', 'q.block_count': 36, 'q.attention.head_count_kv': 8, 'q.attention.head_count': 32, 'q.attention.key_length': 128, 'q.attention.value_length': 128 }, each = perToken(info, 0), GB = 2 ** 30;
  assert.equal(each, 36 * 8 * 256 * 2);
  assert.equal(fits({ size: 2.5 * GB, most: 262144, each, memory: { total: 8 * GB } }), 16384);
  assert.equal(fits({ size: 3.7 * GB, most: 262144, each, memory: { total: 16 * GB } }), 32768);
  assert.equal(fits({ size: 3.7 * GB, most: 262144, each, memory: { total: 128 * GB } }), 65536);
  assert.equal(fits({ size: 3.7 * GB, most: 262144, each, memory: { total: 128 * GB, card: 6 * GB } }), 8192);
  assert.equal(fits({ size: 0, most: 4096, each }), 4096);
});

test('A small context leaves room to work, and no result fills it', () => {
  for (const size of [8192, 16384, 32768]) { const c = compactAt({ enabled: true, reserveTokens: 16384, keepRecentTokens: 20000 }, size); assert.ok(size - c.reserveTokens >= size * 0.75, `${size}`); assert.ok(c.keepRecentTokens < size / 2); }
  assert.equal(compactAt({ enabled: true, reserveTokens: 16384, keepRecentTokens: 20000 }, 200_000).reserveTokens, 20_000);
  const file = Array.from({ length: 3000 }, (_, i) => `line ${i + 1}`).join('\n'), got = cut('read', { offset: 1 }, file, 8192), go = Number(/offset (\d+)/.exec(got)![1]);
  assert.ok(got.length < 6000); assert.equal(got.split('\n').at(-2), `line ${go - 1}`);
  assert.ok(cut('bash', {}, file, 8192).endsWith('line 3000')); assert.equal(cut('read', {}, 'short', 8192), 'short');
});

test('A server elsewhere is found and is not local; one here is', async () => {
  const s = await fake((p) => ({ '/v1/models': { lines: ['{"data":[{"id":"q:4b","owned_by":"library"}]}'] }, '/api/tags': { lines: ['{"models":[{"name":"q:4b","size":2500000000,"digest":"d"},{"name":"big:cloud","size":1}]}'] }, '/api/ps': { lines: ['{"models":[]}'] },
    '/api/show': { lines: ['{"capabilities":["completion","tools","thinking","vision"],"details":{},"model_info":{"general.architecture":"q","q.context_length":40000}}'] } } as any)[p]);
  const got = new Map<string, any>(), runtime = { registerProvider: (id: string, c: any) => { got.set(id, c); }, unregisterProvider: (id: string) => { got.delete(id); } } as any, port = Number(new URL(s.base).port);
  await add(runtime, s.base, () => {});
  const c = got.get(`local-${port}`); assert.deepEqual(c.models.map((m: any) => m.id), ['q:4b']); assert.deepEqual(c.models[0].input, ['text', 'image']); assert.equal(c.models[0].reasoning, true); assert.ok(c.models[0].contextWindow <= 40000 && c.models[0].contextWindow >= 8192);
  assert.equal(isLocal({ baseUrl: c.baseUrl, id: 'q:4b' } as any), true); assert.equal(away()[0]!.state, 'here'); assert.ok(servers().some((x) => x.port === port));
  remove(runtime, s.base, () => {}); assert.equal(got.has(`local-${port}`), false); assert.deepEqual(away(), []);
  for (const baseUrl of ['ssh://localhost/11434', 'ssh://127.0.0.1/11434', 'http://10.0.0.4:11434']) assert.equal(isLocal({ baseUrl, id: 'x' } as any), false, baseUrl);
  await assert.rejects(add(runtime, 'http://127.0.0.1:9', () => {}), /Nothing answers/); assert.deepEqual(away(), []);
  for (const bad of ['-oProxyCommand=x', 'http://u:p@h', 'file:///x', 'http://h/?k=1', 'a b']) assert.equal(goodServer(bad), false, bad);
  await discover(runtime);
});
