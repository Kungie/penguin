// The app's server, driven the way its window drives it, and two Penguins sharing a session.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fakeServer, models, type Reply } from './fake-server.ts';

const BIN = new URL('../bin/penguin-app.mjs', import.meta.url).pathname;
const IBAN = 'TR33 0006 1005 1978 6457 8413 26', EMAIL = 'alice.kaya@example.com';
const root = realpathSync(mkdtempSync(join(tmpdir(), 'penguin-test-')));
const children: ChildProcess[] = [];
after(() => { children.forEach((c) => c.kill('SIGKILL')); rmSync(root, { recursive: true, force: true }); });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function penguin(name: string, port: number, settings: object = {}, more?: any) {
  const home = join(root, name, 'home'), cwd = join(root, name, 'project');
  mkdirSync(join(home, 'agent'), { recursive: true }); mkdirSync(cwd, { recursive: true });
  const file = JSON.parse(models(port));
  if (more) Object.assign(file.providers, more);
  writeFileSync(join(home, 'agent', 'models.json'), JSON.stringify(file));
  writeFileSync(join(home, 'settings.json'), JSON.stringify({ name, ...settings }));
  const child = spawn(process.execPath, [BIN], { env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, PENGUIN_HOME: home }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.push(child);
  let err = ''; child.stderr!.on('data', (d) => { err += d; });
  const url = await new Promise<string>((ok, no) => { let out = ''; child.stdout!.on('data', (d) => { out += d; const m = /penguin (\S+)\n/.exec(out); if (m) ok(m[1]!); }); child.on('exit', () => no(new Error(err))); });
  const [origin, key] = url.split('/#') as [string, string];
  const call = async (what: string, body: object = {}) => { const r = await fetch(`${origin}/api/${what}`, { method: 'POST', headers: { 'x-penguin': key }, body: JSON.stringify(body) }); const v: any = await r.json(); if (!r.ok) throw new Error(v.error); return v; };
  const metas = new Map<string, any>(), items = new Map<string, Map<string, any>>(), notices: string[] = []; let visit: any;
  const stream = await fetch(`${origin}/api/events`, { headers: { 'x-penguin': key } });
  void (async () => { let rest = ''; const d = new TextDecoder(); try { for await (const part of stream.body as any) { rest += d.decode(part, { stream: true }); const lines = rest.split('\n'); rest = lines.pop()!; for (const l of lines) if (l) { const e = JSON.parse(l); if (e.type === 'meta') metas.set(e.room, e.meta); if (e.type === 'notice') notices.push(e.text); if (e.type === 'visit') visit = e.visit; if (e.type === 'items') { const m = e.all ? new Map() : items.get(e.room) ?? new Map(); for (const i of e.all ?? e.add ?? []) m.set(i.id, i); items.set(e.room, m); } } } } catch { /* closed */ } })();
  const until = async (what: string, ok: () => any) => { for (let i = 0; i < 200; i++) { const v = ok(); if (v) return v; await pause(50); } throw new Error(`${name}: waited for ${what}. ${notices.join(' | ')} ${err} ${JSON.stringify([...metas.values()].map((m) => ({ busy: m.busy, ask: m.ask, now: m.now })))}`); };
  const quiet = (id: string) => until('quiet', () => metas.get(id) && !metas.get(id).busy);
  const texts = (id: string) => [...(items.get(id)?.values() ?? [])];
  return { home, cwd, origin, key, call, metas, notices, until, quiet, texts, get visit() { return visit; } };
}
const last = (body: any) => body.messages.at(-1);
const all = (body: any) => JSON.stringify(body);

test('only the window with the key gets in', async () => {
  const p = await penguin('lock', 1);
  assert.equal((await fetch(`${p.origin}/`)).status, 200);
  assert.equal((await fetch(`${p.origin}/api/boot`, { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await fetch(`${p.origin}/api/boot`, { method: 'POST', body: '{}', headers: { 'x-penguin': p.key, origin: 'https://evil.example' } })).status, 403);
  const status = await new Promise((ok) => { const u = new URL(p.origin); request({ host: u.hostname, port: u.port, path: '/api/boot', method: 'POST', headers: { host: 'evil.example', 'x-penguin': p.key } }, (r) => ok(r.statusCode)).end('{}'); });
  assert.equal(status, 403, 'another name for this address is refused');
  for (const path of ['/..%2f..%2fpackage.json', '/../server.ts', '/%2e%2e/server.ts', '/server.ts']) assert.equal((await fetch(p.origin + path)).status, 404, path);
  await assert.rejects(p.call('constructor'), /./);
  await assert.rejects(p.call('new', { cwd: '/nowhere' }), /not there/);
  await assert.rejects(p.call('outside', { url: 'file:///etc/passwd' }), /web addresses/);
});

test('a draft is checked here, and the ledger counts only what was in it', async () => {
  const cloud = await fakeServer(() => 'ok'), p = await penguin('check', cloud.port);
  assert.deepEqual(await p.call('check', { text: `${EMAIL}, twice ${EMAIL}, and ${IBAN}` }), { EMAIL: 1, IBAN: 1 });
  assert.equal(cloud.seen.length, 0, 'a check sends nothing');
  const { meta } = await p.call('new', { cwd: p.cwd });
  await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' });
  await p.call('send', { room: meta.id, text: 'hello' }); await pause(100); await p.quiet(meta.id);
  const [entry] = await p.call('ledger');
  assert.ok(!('EMAIL' in entry.masked) && !('KEY' in entry.masked), 'the examples in the prompt are not personal data');
  cloud.close();
});

test('every file the window asks for is there', async () => {
  const p = await penguin('files', 1), seen = new Set<string>(), todo = ['/index.html', '/app.css'];
  for (let path = todo.pop(); path; path = todo.pop()) {
    if (seen.has(path)) continue; seen.add(path);
    const r = await fetch(p.origin + path); assert.equal(r.status, 200, path);
    if (!/\.(?:js|css|html)$/.test(path)) continue;
    const text = await r.text();
    for (const m of text.matchAll(/(?:from |import |url\(|src="|href="|src: )['"]?\.?\/?([\w/-]+\.(?:js|css|svg|woff2))/g)) todo.push(`/${m[1]}`);
    if (path === '/index.html') assert.ok(!/<script(?![^>]*src=)/.test(text), 'no script in the page itself');
  }
  assert.ok(seen.size > 12, [...seen].join());
});

test('a message, a question, a change, a rewind', async () => {
  const cloud = await fakeServer((b, n): Reply => (n === 1 ? { tool: 'steps', args: { steps: [{ text: 'Write it', state: 'now' }, { text: 'Check it', state: 'todo' }] } } : n === 2 ? { tool: 'write', args: { path: 'a.txt', content: `to ${all(b).match(/⟦EMAIL·\d+⟧/)![0]}\n` } } : 'Done.'));
  const p = await penguin('solo', cloud.port);
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  assert.equal(meta.mode, 'ask');
  await p.call('model', { room, provider: 'fake', id: 'fake' });
  await p.call('send', { room, text: `Write to ${EMAIL}` });
  const ask = await p.until('a question', () => p.metas.get(room)?.ask);
  assert.match(ask.title, /Write a\.txt/); assert.match(ask.body, /alice\.kaya/, 'you see the real value');
  assert.equal(p.metas.get(room).steps.length, 2);
  await p.call('answer', { room, id: ask.id, at: 0 });
  await p.quiet(room);
  assert.equal(readFileSync(join(p.cwd, 'a.txt'), 'utf8'), `to ${EMAIL}\n`);
  assert.ok(cloud.seen.every((r) => !r.includes(EMAIL)));
  assert.ok(p.metas.get(room).context.rings[0].tokens > 0);
  const [point] = await p.call('points', { room });
  assert.deepEqual(await p.call('since', { room, id: point.id }), ['a.txt']);
  assert.equal(await p.call('rewind', { room, id: point.id, files: true }), `Write to ${EMAIL}`);
  assert.ok(!existsSync(join(p.cwd, 'a.txt')));
  await p.until('an empty room', () => p.texts(room).length === 0);
  const use = await p.call('usage');
  assert.equal(use.models[0].answers, 3);
  assert.equal((await p.call('ledger')).length, 3);
  await assert.rejects(p.call('set', { key: 'may.edit', value: 'x' }), /not a value/);
  await p.call('saveNote', { room, title: 'core', text: 'Always use tabs' });
  await p.call('send', { room, text: 'hi' }); await pause(100); await p.quiet(room);
  assert.match(cloud.seen.at(-1)!, /Always use tabs/, 'core.md goes along');
  cloud.close();
});

test('agents work apart and with their own rights', async () => {
  const cloud = await fakeServer((b): Reply => {
    const text = all(b);
    if (text.includes('You are Gentoo')) return last(b).role === 'tool' ? `Found nothing. ${/viewer rights/.test(text) ? 'Not allowed to write.' : ''}` : { tool: 'write', args: { path: 'x.txt', content: 'x' } };
    return last(b).role === 'tool' ? 'The agent is back.' : { tool: 'agent', args: { who: 'gentoo', task: 'Find it' } };
  });
  const p = await penguin('flock', cloud.port, { 'may.edit': 'allow' });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'fake', id: 'fake' });
  await p.call('send', { room, text: 'go' });
  await pause(200); await p.quiet(room);
  const tool = p.texts(room).find((i) => i.tool === 'agent');
  assert.match(tool.out, /Not allowed to write/); assert.equal(tool.state, 'ok');
  assert.ok(!existsSync(join(p.cwd, 'x.txt')), 'a viewer changes nothing');
  assert.equal(p.metas.get(room).agents[0].state, 'done');
  cloud.close();
});

test('another model takes over at the limit, with everything that was said', async () => {
  const cloud = await fakeServer(() => 'Taking over.'), empty = await fakeServer(() => 'x', 429);
  const p = await penguin('relay', cloud.port, { relay: 'auto', 'relay.first': 'claude', 'relay.second': 'chatgpt' }, { anthropic: { baseUrl: `http://0.0.0.0:${empty.port}`, apiKey: 'x', models: [{ id: 'first', name: 'First', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] }, openai: { baseUrl: `http://0.0.0.0:${cloud.port}/v1`, apiKey: 'x', models: [{ id: 'second', name: 'Second', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] } });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'anthropic', id: 'first' });
  await p.call('send', { room, text: `Remember ${IBAN}` });
  await p.until('the relay', () => cloud.seen.length);
  assert.equal(p.metas.get(room).model.provider, 'openai');
  assert.ok(p.texts(room).some((i) => i.kind === 'note' && /takes over/.test(i.text)));
  assert.match(cloud.seen.at(-1)!, /Remember ⟦IBAN·1⟧/); assert.ok(!cloud.seen.at(-1)!.includes(IBAN));
  cloud.close(); empty.close();
});

test('two people, one session, each on their own account', async () => {
  const hers = await fakeServer(() => 'From the host account.'), his = await fakeServer((b): Reply => `From the guest account, for ${all(b).match(/⟦IBAN·h?\d+⟧/)?.[0]}.`);
  const a = await penguin('Ada', hers.port), b = await penguin('Bo', his.port);
  // Bo has an IBAN of his own, so that both have a ⟦IBAN·1⟧.
  const own = await b.call('new', { cwd: b.cwd });
  await b.call('model', { room: own.meta.id, provider: 'fake', id: 'fake' });
  const HIS = 'DE89 3704 0044 0532 0130 00';
  await b.call('send', { room: own.meta.id, text: `mine is ${HIS}` }); await pause(100); await b.quiet(own.meta.id);

  const { meta } = await a.call('new', { cwd: a.cwd }), room = meta.id;
  await a.call('model', { room, provider: 'fake', id: 'fake' });
  await a.call('send', { room, text: `Pay ${IBAN}` }); await pause(100); await a.quiet(room);
  const code = await a.call('invite', { room, role: 'viewer' });
  assert.ok(!code.includes('Ada'));
  const { id: visit } = await b.call('join', { code });
  await b.until('the room', () => b.texts(visit).length >= 2 && b.metas.get(visit));
  assert.match(b.texts(visit)[0].text, /Pay ⟦IBAN·1⟧/, 'a friend sees stand-ins');
  assert.ok(!JSON.stringify([b.texts(visit), b.metas.get(visit)]).includes('TR33'));
  await b.call('send', { room: visit, text: 'let me in' });
  await b.until('a no', () => b.notices.some((n) => /viewer/.test(n)));
  assert.equal(hers.seen.length, 1);

  const person = a.metas.get(room).people.find((x: any) => x.name === 'Bo');
  await a.call('role', { id: person.id, role: 'editor' });
  await b.until('the right', () => b.visit?.role === 'editor');
  const before = his.seen.length;
  await b.call('send', { room: visit, text: 'Which account?' });
  await b.until('an answer', () => b.texts(visit).some((i) => /From the guest account/.test(i.text ?? '')));
  assert.equal(hers.seen.length, 1, 'the host account was not used');
  assert.equal(his.seen.length, before + 1);
  assert.ok(!his.seen.at(-1)!.includes(IBAN) && !his.seen.at(-1)!.includes(HIS));
  assert.match(his.seen.at(-1)!, /From Bo:/);
  const answer = a.texts(room).find((i) => /guest account/.test(i.text ?? ''));
  assert.match(answer.text, new RegExp(IBAN), 'the host has the real value back, and not the value of the guest');
  assert.ok(!JSON.stringify(a.texts(room)).includes(HIS));

  await a.quiet(room);
  await a.call('send', { room, text: 'And now mine' }); await a.until('mine', () => a.texts(room).filter((i) => /host account/.test(i.text ?? '')).length === 2);
  assert.equal(hers.seen.length, 2);
  await a.call('revoke', { id: person.id });
  await b.until('the end', () => b.visit.here === false);
  await assert.rejects(b.call('send', { room: visit, text: 'x' }), /Not connected/);
  await b.call('leave', { room: visit });
  await assert.rejects(b.call('join', { code }), /reach|taken/);
  hers.close(); his.close();
});
