// Runs the real program against a fake cloud and reads what arrives there.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PREFERRED } from '../src/family.ts';
import { COMMON_USERS } from '../src/membrane/detect.ts';
import { fakeClaude, fakeServer, models } from './fake-server.ts';

const BIN = fileURLToPath(new URL('../bin/waddle.mjs', import.meta.url));
const IBAN = 'TR33 0006 1005 1978 6457 8413 26', EMAIL = 'alice.kaya@example.com', TCKN = '10000000146', HOST = 'db-prod-2.internal', PASSWORD = 'kestrel-blue-42';
// A common name such as "runner" on a build machine is sent as it is.
const ME = userInfo().username;
const PRIVATE = [IBAN, IBAN.replaceAll(' ', ''), EMAIL, TCKN, HOST, PASSWORD, ...(ME.length >= 4 && !COMMON_USERS.has(ME.toLowerCase()) ? [ME] : [])];

const dirs: string[] = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function setup(port: number, options: { level?: string; host?: string } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-')));
  dirs.push(root);
  const home = join(root, 'home'), cwd = join(root, 'project');
  mkdirSync(join(home, 'agent'), { recursive: true }); mkdirSync(cwd);
  writeFileSync(join(home, 'agent', 'models.json'), models(port, options.host));
  if (options.level) writeFileSync(join(home, 'state.json'), JSON.stringify({ level: options.level }));
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, WADDLE_HOME: home };
  return { home, cwd, env };
}

function run(args: string[], { cwd, env }: { cwd: string; env: NodeJS.ProcessEnv }, input?: (send: (o: object) => void, line: any, end: () => void) => void, first?: object) {
  return new Promise<{ out: string; err: string; code: number | null }>((ok) => {
    const child = spawn(process.execPath, [BIN, '--provider', 'fake', '--model', 'fake', ...args], { cwd, env, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let out = '', err = '', rest = '';
    if (first) child.stdin!.write(JSON.stringify(first) + '\n');
    child.stdout!.on('data', (d) => {
      out += d; rest += d;
      const lines = rest.split('\n'); rest = lines.pop()!;
      if (input) for (const l of lines) if (l.startsWith('{')) input((o) => child.stdin!.write(JSON.stringify(o) + '\n'), JSON.parse(l), () => child.stdin!.end());
    });
    child.stderr!.on('data', (d) => { err += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 40_000);
    child.on('close', (code) => { clearTimeout(timer); ok({ out, err, code }); });
  });
}

const clean = (seen: string[]) => { for (const request of seen) for (const value of PRIVATE) assert.ok(!request.includes(value), `"${value}" reached the server:\n${request.slice(Math.max(0, request.indexOf(value) - 120), request.indexOf(value) + 80)}`); };

test('prompt, answer, tool input and tool output', async () => {
  const server = await fakeServer((body, n) => {
    if (n === 1) {
      const token = JSON.stringify(body).match(/⟦EMAIL·\d+⟧/)?.[0];
      return { tool: 'read', args: { path: `${token}.txt` } };
    }
    return `Paid to ${JSON.stringify(body).match(/⟦IBAN·\d+⟧/)?.[0]}.`;
  });
  const at = setup(server.port);
  writeFileSync(join(at.cwd, `${EMAIL}.txt`), `tckn ${TCKN}\nhost ${HOST}\npassword = "${PASSWORD}"\n`);
  const { out, err } = await run(['-p', `Pay ${IBAN} and write to ${EMAIL}`], at);
  server.close();
  assert.equal(server.seen.length, 2, err);
  clean(server.seen);
  assert.match(server.seen[1]!, /⟦TCKN·1⟧/, 'the file was read under its real name and masked');
  assert.match(server.seen[1]!, /⟦HOST·1⟧/);
  assert.match(server.seen[0]!, /private_data/, 'the model is told about stand-ins');
  assert.match(out, new RegExp(`Paid to ${IBAN}`), 'the answer shows the real value');
  const ledger = readFileSync(join(at.home, 'ledger', 'ledger.jsonl'), 'utf8');
  assert.equal(ledger.trim().split('\n').length, 2);
  assert.equal(JSON.parse(ledger.split('\n')[0]!).masked.IBAN, 1);
  for (const value of PRIVATE) assert.ok(!ledger.includes(value));
});

test('compact goes through the guard too, and leaves a masked note', async () => {
  const server = await fakeServer((body) => (/summar/i.test(JSON.stringify(body.messages.at(-1))) ? `## Goal\nPay ${JSON.stringify(body).match(/⟦IBAN·\d+⟧/)?.[0]}` : 'Fine. '.repeat(20)));
  const at = setup(server.port);
  writeFileSync(join(at.home, 'agent', 'settings.json'), JSON.stringify({ compaction: { keepRecentTokens: 1 } }));
  let turns = 0;
  const { out, err } = await run(['--mode', 'rpc'], at, (send, line, end) => {
    if (line.type === 'agent_settled') { if (++turns === 1) send({ type: 'prompt', message: `And tell ${EMAIL} about ${HOST}` }); else send({ type: 'compact' }); }
    if (line.type === 'response' && line.command === 'compact') end();
  }, { type: 'prompt', message: `Pay ${IBAN}, password = "${PASSWORD}"` });
  server.close();
  const compact = out.split('\n').filter((l) => l.includes('"command":"compact"')).join();
  assert.match(compact, /"success":true/, out.slice(-600) + err);
  assert.ok(server.seen.length >= 3, `${server.seen.length} requests`);
  clean(server.seen);
  const dir = join(at.cwd, '.waddle', 'rookery'), note = readFileSync(join(dir, readdirSync(dir)[0]!), 'utf8');
  assert.match(note, /⟦IBAN·1⟧/);
  for (const value of PRIVATE) assert.ok(!note.includes(value));
  assert.equal(readFileSync(join(at.cwd, '.waddle', '.gitignore'), 'utf8'), '*\n');
});

test('Local sends nothing to a model elsewhere', async () => {
  const server = await fakeServer(() => 'hello');
  const at = setup(server.port, { level: 'Local' });
  const { out, err } = await run(['-p', 'hi'], at);
  server.close();
  assert.equal(server.seen.length, 0);
  assert.match(out + err, /Not sent: the level is Local/);
  assert.ok(!existsSync(join(at.home, 'ledger')));
});

test('Local works with a model on this machine, unmasked and off the ledger', async () => {
  const server = await fakeServer(() => 'hello');
  const at = setup(server.port, { level: 'Local', host: '127.0.0.1' });
  const { out } = await run(['-p', `mail ${EMAIL}`], at);
  server.close();
  assert.match(out, /hello/);
  assert.ok(server.seen[0]!.includes(EMAIL));
  assert.ok(!existsSync(join(at.home, 'ledger')));
});

test('images are held back', async () => {
  const server = await fakeServer(() => 'ok');
  const at = setup(server.port);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  writeFileSync(join(at.cwd, 'a.png'), Buffer.from(png, 'base64'));
  await run(['-p', '@a.png', 'look'], at);
  server.close();
  assert.equal(server.seen.length, 1);
  assert.match(server.seen[0]!, /Image withheld/);
  assert.ok(!server.seen[0]!.includes('iVBOR'));
});

test('without a screen, changes are refused', async () => {
  const server = await fakeServer((_body, n) => (n === 1 ? { tool: 'bash', args: { command: 'touch made' } } : n === 2 ? { tool: 'read', args: { path: '../home/agent/models.json' } } : 'done'));
  const at = setup(server.port);
  await run(['-p', 'go'], at);
  server.close();
  assert.ok(!existsSync(join(at.cwd, 'made')));
  assert.match(server.seen[1]!, /needs a yes/);
  assert.match(server.seen[2]!, /closed to tools/);
});

test('Claude keeps its thinking in an ordinary talk', async () => {
  const server = await fakeClaude((_body, n) => (n === 1 ? { tool: 'read', args: { path: 'a.txt' } } : 'Fine.'), 1000);
  const at = setup(server.port);
  writeFileSync(join(at.home, 'agent', 'models.json'), JSON.stringify({ providers: { anthropic: { baseUrl: `http://0.0.0.0:${server.port}`, apiKey: 'test' } } }));
  writeFileSync(join(at.cwd, 'a.txt'), `mail ${EMAIL}\n`);
  let turn = 0;
  const { err } = await run(['--provider', 'anthropic', '--model', PREFERRED.anthropic!, '--mode', 'rpc'], at, (send, line, end) => {
    if (line.type === 'agent_settled') { if (++turn < 4) send({ type: 'prompt', message: `Pay ${IBAN}, part ${turn}` }); else end(); }
  }, { type: 'prompt', message: 'Read a.txt' });
  server.close();
  assert.deepEqual(server.statuses, [200, 200, 200, 200, 200], err);
  assert.equal(server.dropped(), 0);
  clean(server.seen.map((b) => JSON.stringify(b)));
});

test('Claude keeps answering after a value earlier in the talk gets its stand-in', async () => {
  const server = await fakeClaude(() => 'Fine.', 1000);
  const at = setup(server.port);
  writeFileSync(join(at.home, 'agent', 'models.json'), JSON.stringify({ providers: { anthropic: { baseUrl: `http://0.0.0.0:${server.port}`, apiKey: 'test' } } }));
  // The word is nothing special until the third turn says what it is.
  const turns = [`Look at ${PASSWORD}`, `Write to ${EMAIL}`, `password = "${PASSWORD}"`, 'And now?'];
  let turn = 0;
  const { err } = await run(['--provider', 'anthropic', '--model', PREFERRED.anthropic!, '--mode', 'rpc'], at, (send, line, end) => {
    if (line.type === 'agent_settled') { if (++turn < turns.length) send({ type: 'prompt', message: turns[turn]! }); else end(); }
  }, { type: 'prompt', message: turns[0]! });
  server.close();
  assert.deepEqual(server.statuses.filter((s) => s !== 200), [], err);
  assert.equal(server.seen.length, turns.length, err);
  assert.equal(server.seen[0].model, PREFERRED.anthropic);
  assert.ok(server.dropped() > 0, 'the history really changed');
  clean(server.seen.slice(2).map((b) => JSON.stringify(b)));
});

test('Claude keeps answering after old tool output is folded', async () => {
  const server = await fakeClaude((_body, n) => (n === 1 ? { tool: 'read', args: { path: 'long.txt' } } : 'Fine.'), 500_000);
  const at = setup(server.port);
  writeFileSync(join(at.home, 'agent', 'models.json'), JSON.stringify({ providers: { anthropic: { baseUrl: `http://0.0.0.0:${server.port}`, apiKey: 'test' } } }));
  writeFileSync(join(at.home, 'settings.json'), JSON.stringify({ 'huddle.near': 2 }));
  writeFileSync(join(at.cwd, 'long.txt'), 'line of text\n'.repeat(400));
  let turn = 0;
  const { err } = await run(['--provider', 'anthropic', '--model', PREFERRED.anthropic!, '--mode', 'rpc'], at, (send, line, end) => {
    if (line.type === 'agent_settled') { if (++turn < 9) send({ type: 'prompt', message: `Turn ${turn}` }); else end(); }
  }, { type: 'prompt', message: 'Read long.txt' });
  server.close();
  assert.deepEqual(server.statuses.filter((s) => s !== 200), [], err);
  assert.match(JSON.stringify(server.seen.at(-1)), /characters folded/, 'the output really was folded');
  assert.ok(server.dropped() > 0, 'the history really changed');
});
