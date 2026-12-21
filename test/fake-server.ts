// A stand-in for a cloud provider (OpenAI chat format). It keeps every request it gets.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export type Reply = string | { tool: string; args: object };

export async function fakeServer(reply: (body: any, n: number) => Reply, status = 200) {
  const seen: string[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      seen.push(`${req.url}\n${JSON.stringify(req.headers)}\n${raw}`);
      if (status !== 200) return void res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'You have reached your usage limit', type: 'insufficient_quota', code: 'insufficient_quota' } }));
      const answer = reply(JSON.parse(raw), seen.length);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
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
  const { port } = server.address() as AddressInfo;
  return { seen, port, close: () => { server.closeAllConnections(); server.close(); } };
}

export const models = (port: number, host = '0.0.0.0') => JSON.stringify({
  providers: { fake: { baseUrl: `http://${host}:${port}/v1`, api: 'openai-completions', apiKey: 'test', models: [{ id: 'fake', name: 'Fake', contextWindow: 200000, maxTokens: 1000, input: ['text', 'image'], reasoning: false }] } },
});
