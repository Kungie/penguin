// A stand-in for a cloud provider (OpenAI chat format). It keeps every request it gets.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export type Reply = string | { tool: string; args: object };

export async function fakeServer(reply: (body: any, n: number) => Reply, status = 200, headers: Record<string, string> = {}) {
  const seen: string[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      seen.push(`${req.url}\n${JSON.stringify(req.headers)}\n${raw}`);
      if (status !== 200) return void res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'You have reached your usage limit', type: 'insufficient_quota', code: 'insufficient_quota' } }));
      const answer = reply(JSON.parse(raw), seen.length);
      res.writeHead(200, { 'content-type': 'text/event-stream', ...headers });
      const send = (delta: object, finish: string | null = null) => res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'fake', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
      if (typeof answer === 'string') {
        // Small pieces, so that stand-ins arrive cut in half.
        for (const piece of answer.match(/[\s\S]{1,3}/g) ?? []) send({ content: piece });
        send({}, 'stop');
      } else {
        const args = JSON.stringify(answer.args);
        send({ tool_calls: [{ index: 0, id: `call_${seen.length}`, type: 'function', function: { name: answer.tool, arguments: '' } }] });
        for (const piece of args.match(/[\s\S]{1,4}/g) ?? []) send({ tool_calls: [{ index: 0, function: { arguments: piece } }] });
        send({}, 'tool_calls');
      }
      res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'fake', choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } })}\n\n`);
      res.end('data: [DONE]\n\n');
    });
  });
  // 0.0.0.0 reaches this machine but does not count as local, so Penguin treats it as a cloud.
  await new Promise<void>((ok) => server.listen(0, '0.0.0.0', ok));
  server.unref(); // a test that fails before close() must not keep the run open
  const { port } = server.address() as AddressInfo;
  return { seen, port, close: () => { server.closeAllConnections(); server.close(); } };
}

export const models = (port: number, host = '0.0.0.0') => JSON.stringify({
  providers: { fake: { baseUrl: `http://${host}:${port}/v1`, api: 'openai-completions', apiKey: 'test', models: [{ id: 'fake', name: 'Fake', contextWindow: 200000, maxTokens: 1000, input: ['text', 'image'], reasoning: false }] } },
});

/** A stand-in for Anthropic with the rule Claude Opus 5.6 has: thinking is only good after exactly what came before it.
 *  Thinking after a changed history gets a 400, unless the request asks for it to be dropped. */
export async function fakeClaude(reply: (body: any, n: number) => Reply, tokens: number) {
  const seen: any[] = [], statuses: number[] = [], sealed = new Map<string, { before: string; text: string }>();
  let dropped = 0;
  const plain = (v: unknown) => JSON.stringify(v, (k, x) => (k === 'cache_control' ? undefined : x));
  // Thinking itself is not compared, and neither are messages that only set the effort.
  const before = (body: any, upTo: number) => createHash('sha256').update(plain([body.system, body.tools, body.messages.slice(0, upTo)
    .map((m: any) => ({ role: m.role, content: typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content.filter((b: any) => b.type !== 'thinking') })).filter((m: any) => m.content.length)])).digest('hex');
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      const body = JSON.parse(raw), n = seen.push(body);
      const fail = (message: string) => { statuses.push(400); res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message } })); };
      if (body.thread?.type === 'continue') { seen.pop(); return fail('thread: not supported'); }
      for (const [i, m] of body.messages.entries()) for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b.type !== 'thinking') continue;
        const was = sealed.get(b.signature);
        if (!was || was.text !== b.thinking) return fail('thinking blocks cannot be modified');
        if (was.before === before(body, i)) continue;
        if (body.thinking?.block_binding?.prefix_mismatch_behavior !== 'drop_block') return fail('thinking block is bound to a different conversation');
        dropped++;
      }
      const answer = reply(body, n), text = `Turn ${n}`, signature = `sig-${n}`;
      sealed.set(signature, { before: before(body, body.messages.length), text });
      statuses.push(200);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send('message_start', { message: { id: `msg_${n}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: tokens, output_tokens: 1 } } });
      send('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
      send('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: text } });
      send('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature } });
      send('content_block_stop', { index: 0 });
      const tool = typeof answer === 'string' ? undefined : answer;
      send('content_block_start', { index: 1, content_block: tool ? { type: 'tool_use', id: `toolu_${n}`, name: tool.tool, input: {} } : { type: 'text', text: '' } });
      send('content_block_delta', { index: 1, delta: tool ? { type: 'input_json_delta', partial_json: JSON.stringify(tool.args) } : { type: 'text_delta', text: answer } });
      send('content_block_stop', { index: 1 });
      send('message_delta', { delta: { stop_reason: tool ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
      send('message_stop', {});
      res.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, '0.0.0.0', ok));
  server.unref(); // a test that fails before close() must not keep the run open
  const { port } = server.address() as AddressInfo;
  return { seen, statuses, dropped: () => dropped, port, close: () => { server.closeAllConnections(); server.close(); } };
}
