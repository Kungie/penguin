// The app's server, driven the way its window drives it, and two Penguins sharing a session.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { connect } from 'node:tls';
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
  const metas = new Map<string, any>(), heard = new Map<string, number>(), items = new Map<string, Map<string, any>>(), notices: string[] = []; let visit: any;
  const texts = (id: string) => [...(items.get(id)?.values() ?? [])], said = (id: string) => texts(id).filter((i) => i.kind === 'you').length;
  const stream = await fetch(`${origin}/api/events`, { headers: { 'x-penguin': key } });
  void (async () => { let rest = ''; const d = new TextDecoder(); try { for await (const part of stream.body as any) { rest += d.decode(part, { stream: true }); const lines = rest.split('\n'); rest = lines.pop()!; for (const l of lines) if (l) { const e = JSON.parse(l); if (e.type === 'meta') { metas.set(e.room, e.meta); heard.set(e.room, said(e.room)); } if (e.type === 'notice') notices.push(e.text); if (e.type === 'visit') visit = e.visit; if (e.type === 'items') { const m = e.all ? new Map() : items.get(e.room) ?? new Map(); for (const i of e.all ?? e.add ?? []) m.set(i.id, i); items.set(e.room, m); } } } } catch { /* closed */ } })();
  const until = async (what: string, ok: () => any) => { for (let i = 0; i < 600; i++) { const v = ok(); if (v) return v; await pause(50); } throw new Error(`${name}: waited for ${what}. ${notices.join(' | ')} ${err} ${JSON.stringify([...metas.values()].map((m) => ({ busy: m.busy, ask: m.ask, now: m.now })))}`); };
  const quiet = (id: string) => until('quiet', () => metas.get(id) && !metas.get(id).busy);
  /** Sends, and waits for the end of the turn: a state from after your message that is not busy. A fixed pause is not enough on a slow machine. */
  const turn = async (room: string, text: string) => { const n = said(room); await call('send', { room, text }); await until('the end of the turn', () => heard.get(room)! > n && !metas.get(room).busy); };
  return { home, cwd, origin, key, call, metas, notices, until, quiet, turn, texts, get visit() { return visit; } };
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
  await p.turn(meta.id, 'hello');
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
  await p.turn(room, 'hi');
  assert.match(cloud.seen.at(-1)!, /Always use tabs/, 'core.md goes along');
  cloud.close();
});

test('a session gets a name, a pin, a copy and another project', async () => {
  const cloud = await fakeServer((b, n): Reply => (n === 1 ? { tool: 'write', args: { path: 'a.txt', content: 'x\n' } } : 'Done.')), p = await penguin('shelf', cloud.port);
  const { meta } = await p.call('new', { cwd: p.cwd }), id = meta.id, other = join(p.home, '..', 'other'); mkdirSync(other);
  await p.call('model', { room: id, provider: 'fake', id: 'fake' }); await p.call('mode', { room: id, mode: 'auto' });
  await p.turn(id, 'Write it');
  await p.call('rename', { room: id, name: 'First' });
  assert.deepEqual(await p.call('pin', { id, on: true }), [id]);
  const twin = await p.call('fork', { id });
  assert.notEqual(twin.meta.id, id); assert.equal(twin.meta.title, 'First copy'); assert.equal(twin.items.length, p.texts(id).length);
  await assert.rejects(p.call('move', { id, cwd: '/nowhere' }), /not there/);
  if (process.platform !== 'darwin') { cloud.close(); return; } // the Trash is the Mac's
  const list = await p.call('move', { id, cwd: other }), moved = list.filter((s: any) => s.id === id);
  assert.deepEqual(moved.map((s: any) => [s.title, s.cwd]), [['First', other]], 'once, in its new place');
  await p.call('rename', { room: id, name: 'Second' });
  assert.equal((await p.call('boot')).sessions.find((s: any) => s.id === id).title, 'Second', 'a closed one can be named too');
  const back = await p.call('open', { id });
  assert.equal(back.meta.cwd, other); assert.equal(back.items.length, twin.items.length);
  const [point] = await p.call('points', { room: id });
  assert.deepEqual(await p.call('since', { room: id, id: point.id }), [], 'its checkpoints were of the old folder');
  assert.deepEqual((await p.call('remove', { id })).filter((s: any) => s.id === id), []);
  assert.deepEqual((await p.call('boot')).pinned, []);
  cloud.close();
});

test('an attached file is read without a question, its neighbour is not, and what it holds goes out masked', async () => {
  const far = join(root, 'elsewhere'); mkdirSync(join(far, 'sub'), { recursive: true });
  const file = join(far, 'people.txt'), next = join(far, 'other.txt'); writeFileSync(file, `Write to ${EMAIL}\n`); writeFileSync(next, 'x\n'); writeFileSync(join(far, 'sub', 'a.md'), '# A\n');
  const two = await fakeServer((_b, n): Reply => (n === 1 ? { tool: 'read', args: { path: file } } : n === 2 ? { tool: 'read', args: { path: next } } : 'Done.')), p = await penguin('attach', two.port);
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id; await p.call('model', { room, provider: 'fake', id: 'fake' });
  await p.call('send', { room, text: 'Look at this', files: [file] });
  const ask = await p.until('a question', () => p.metas.get(room)?.ask);
  assert.match(ask.title + ask.body, /other\.txt/, 'only the one that was not attached is asked about');
  await p.call('answer', { room, id: ask.id, at: null }); await p.quiet(room);
  assert.match(two.seen.at(-1)!, /Write to ⟦EMAIL·\d+⟧/); assert.ok(two.seen.every((r) => !r.includes(EMAIL)));
  const you = p.texts(room).find((i) => i.kind === 'you'); assert.equal(you.text, 'Look at this'); assert.deepEqual(you.files, [file]);
  await assert.rejects(p.call('send', { room, text: 'x', files: [join(p.home, 'settings.json')] }), /sign-ins/);
  await assert.rejects(p.call('send', { room, text: 'x', files: [join(p.home, '..')] }), /sign-ins/);
  await assert.rejects(p.call('peek', { path: join(p.home, 'settings.json') }), /not shown/);
  assert.deepEqual((await p.call('tree', { dir: far })).map((f: any) => f.name), ['sub', 'other.txt', 'people.txt']);
  assert.equal((await p.call('peek', { path: join(far, 'sub', 'a.md') })).kind, 'markdown');
  const kept = await p.call('attach', { name: '../x y.txt', data: Buffer.from('hi').toString('base64') });
  assert.equal(readFileSync(kept, 'utf8'), 'hi'); assert.ok(kept.startsWith(join(p.home, 'attached')));
  two.close();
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
  await p.turn(room, 'go');
  const tool = p.texts(room).find((i) => i.tool === 'agent');
  assert.match(tool.out, /Not allowed to write/); assert.equal(tool.state, 'ok');
  assert.ok(!existsSync(join(p.cwd, 'x.txt')), 'a viewer changes nothing');
  assert.equal(p.metas.get(room).agents[0].state, 'done');
  cloud.close();
});

test('agentic effort asks for agents, and each agent thinks as much as its setting says', async () => {
  const cloud = await fakeServer((b): Reply => (all(b).includes('You are Gentoo') ? 'Found.' : last(b).role === 'tool' || !all(b).includes('Agentic effort is on') ? 'Done.' : { tool: 'agent', args: { who: 'gentoo', task: `Ask ${EMAIL}` } }));
  const p = await penguin('agentic', cloud.port, { 'agent.gentoo.effort': 'low', 'agent.little': 'off' }, { deep: { baseUrl: `http://0.0.0.0:${cloud.port}/v1`, apiKey: 'x', models: [{ id: 'deep', name: 'Deep', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: true }] } });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'deep', id: 'deep' });
  await p.call('effort', { room, effort: 'medium' });
  await p.turn(room, 'plain');
  assert.equal(cloud.seen.length, 1); assert.doesNotMatch(cloud.seen[0]!, /Agentic effort is on/);
  await p.call('effort', { room, effort: 'agentic' });
  await p.until('agentic', () => p.metas.get(room).effort === 'agentic');
  assert.equal(p.metas.get(room).efforts.at(-1), 'agentic');
  await p.turn(room, `go, ${EMAIL}`);
  const body = (s: string) => JSON.parse(s.slice(s.indexOf('\n{"', s.indexOf('\n') + 1) + 1)), [, lead, agent] = cloud.seen.map(body);
  assert.match(all(lead), /Agentic effort is on/); assert.doesNotMatch(all(lead), /the agents work: [^.]*little/, 'an agent that is off is not named');
  assert.equal(lead.reasoning_effort, 'high', 'the most this model has');
  assert.match(all(agent), /You are Gentoo/); assert.equal(agent.reasoning_effort, 'low');
  assert.ok(!cloud.seen.join().includes(EMAIL), 'the task of an agent is masked too');
  await p.call('effort', { room, effort: 'low' });
  await p.until('low', () => p.metas.get(room).effort === 'low');
  await p.turn(room, 'and now');
  assert.equal(body(cloud.seen.at(-1)!).reasoning_effort, 'low');
  cloud.close();
});

test('a key place comes with its reason and the lines of the file, and the code stays here', async () => {
  const place = { title: 'One owner', why: 'Two could write at once', path: 'a.ts', from: 2, to: 3 }, tries = [place, { ...place, path: 'a.css' }, { ...place, path: '../home/settings.json', from: 1 }, { ...place, to: 90 }];
  const cloud = await fakeServer((_b, n): Reply => (tries[n - 1] ? { tool: 'show', args: tries[n - 1]! } : 'Done.')), p = await penguin('show', cloud.port);
  writeFileSync(join(p.cwd, 'a.ts'), 'one\ntwo private lines\nthree\nfour\n'); writeFileSync(join(p.cwd, 'a.css'), 'a\nb\nc\n');
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'fake', id: 'fake' });
  await p.turn(room, 'go');
  const [good, ...bad] = p.texts(room).filter((i) => i.tool === 'show');
  assert.deepEqual(good.input, { title: 'One owner', why: 'Two could write at once', from: 2, code: 'two private lines\nthree' });
  assert.deepEqual(bad.map((i) => i.state), ['error', 'error', 'error']);
  assert.ok(!cloud.seen.join().includes('two private lines'), 'the model gets no copy of what it showed');
  cloud.close();
});

test('another model takes over at the limit, with everything that was said', async () => {
  const cloud = await fakeServer(() => 'Taking over.'), empty = await fakeServer(() => 'x', 429);
  const p = await penguin('relay', cloud.port, { relay: 'auto', 'relay.first': 'claude', 'relay.second': 'chatgpt' }, { anthropic: { baseUrl: `http://0.0.0.0:${empty.port}`, apiKey: 'x', models: [{ id: 'first', name: 'First', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] }, openai: { baseUrl: `http://0.0.0.0:${cloud.port}/v1`, apiKey: 'x', models: [{ id: 'second', name: 'Second', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] } });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'anthropic', id: 'first' });
  await p.call('send', { room, text: `Remember ${IBAN}` });
  await p.until('the relay', () => cloud.seen.length && p.metas.get(room).model.provider === 'openai');
  await p.until('the note', () => p.texts(room).some((i) => i.kind === 'note' && /takes over/.test(i.text)));
  assert.match(cloud.seen.at(-1)!, /Remember ⟦IBAN·1⟧/); assert.ok(!cloud.seen.at(-1)!.includes(IBAN));
  cloud.close(); empty.close();
});

test('before the limit: a full account hands over, unless the session says no', async () => {
  const soon = String(Math.floor(Date.now() / 1000) + 7200);
  const full = await fakeServer(() => 'Nearly out.', 200, { 'anthropic-ratelimit-unified-5h-utilization': '0.93', 'anthropic-ratelimit-unified-5h-reset': soon }), next = await fakeServer(() => 'Fresh.');
  const one = (port: number, id: string) => ({ baseUrl: `http://0.0.0.0:${port}/v1`, apiKey: 'x', models: [{ id, name: id, api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] });
  const p = await penguin('early', 1, { relay: 'auto', 'relay.at': '90', 'relay.order': 'anthropic,-openai-codex,openai,google-ai-ultra,google,-local' }, { anthropic: one(full.port, 'first'), openai: one(next.port, 'second') });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'anthropic', id: 'first' });
  await p.call('relay', { room, how: 'off' });
  await p.turn(room, 'one');
  assert.equal(p.metas.get(room).model.provider, 'anthropic', 'this session stays');
  const claude = (await p.call('limits')).find((l: any) => l.id === 'anthropic');
  assert.equal(claude.windows[0].name, '5 hours'); assert.equal(Math.round(claude.windows[0].used * 100), 93);
  await p.call('relay', { room, how: null });
  await p.call('send', { room, text: 'two' });
  await p.until('the change', () => p.metas.get(room).model.provider === 'openai');
  assert.equal(next.seen.length, 0, 'nothing is asked again');
  await p.call('send', { room, text: 'three' }); await p.until('the answer', () => next.seen.length === 1);
  await assert.rejects(p.call('set', { key: 'relay.order', value: 'anthropic' }), /not a value/);
  full.close(); next.close();
});

test('a scheduled task runs in a session of its own, behind the same guard', async () => {
  const cloud = await fakeServer((b): Reply => (last(b).role === 'tool' ? 'Written.' : { tool: 'write', args: { path: 'late.txt', content: 'x' } }));
  const p = await penguin('later', cloud.port);
  await p.call('model', { provider: 'fake', id: 'fake' });
  const task = { name: 'Report', prompt: `Write to ${EMAIL}`, cwd: p.cwd, every: 'day', at: '09:00', mode: 'ask', on: true, late: false };
  await assert.rejects(p.call('scheduleSave', { ...task, at: '25:00' }), /time/);
  await assert.rejects(p.call('scheduleSave', { ...task, cwd: '/nowhere' }), /not there/);
  const [saved] = await p.call('scheduleSave', task);
  assert.ok(saved.next > Date.now() && saved.next <= Date.now() + 25 * 3600e3);
  await p.call('scheduleRun', { id: saved.id });
  const ask = await p.until('a question', () => [...p.metas.values()].find((m) => m.ask));
  assert.equal(ask.title, 'Report'); assert.ok(!existsSync(join(p.cwd, 'late.txt')), 'ask mode waits for you');
  await p.call('answer', { room: ask.id, id: ask.ask.id, at: 0 });
  for (let i = 0; i < 600 && (await p.call('schedule'))[0].last.state === 'runs'; i++) await pause(50);
  const [{ last: end }] = await p.call('schedule');
  assert.equal(end.state, 'done'); assert.equal(end.session, ask.id);
  assert.ok(cloud.seen.length >= 2 && cloud.seen.every((r) => !r.includes(EMAIL)), 'personal data stays here');
  assert.deepEqual(await p.call('scheduleRemove', { id: saved.id }), []);
  assert.equal((await p.call('usage')).tokens.today, cloud.seen.length * 15, 'tokens are counted');
  cloud.close();
});

test('when a task is due, and what the headers of a provider say', async () => {
  process.env.PENGUIN_HOME = join(root, 'unit');
  const { nextOf } = await import('../src/app/schedule.ts'), { read } = await import('../src/limits.ts');
  const at = (...a: [number, number, number, number, number]) => +new Date(...a), of = (t: object, from: number) => nextOf({ every: 'day', at: '09:00', day: 1, date: '', ...t } as any, from);
  const friday = at(2027, 0, 1, 10, 30);
  assert.equal(of({}, friday), at(2027, 0, 2, 9, 0)); assert.equal(of({ every: 'weekdays' }, friday), at(2027, 0, 4, 9, 0));
  assert.equal(of({ every: 'week', day: 5 }, friday), at(2027, 0, 8, 9, 0)); assert.equal(of({ every: 'hour', at: '00:15' }, friday), at(2027, 0, 1, 11, 15));
  assert.equal(of({ every: 'once', date: '2027-01-01' }, friday), 0); assert.equal(of({ every: 'once', date: '2027-01-01', at: '11:00' }, friday), at(2027, 0, 1, 11, 0));
  assert.deepEqual(read({ 'X-Codex-Primary-Used-Percent': '40', 'x-codex-primary-window-minutes': '300', 'x-codex-primary-reset-after-seconds': '60' }, 0), [{ name: '5 hours', used: 0.4, reset: 60_000, long: true }]);
  assert.deepEqual(read({ 'x-ratelimit-limit-tokens': '100', 'x-ratelimit-remaining-tokens': '25', 'x-ratelimit-reset-tokens': '1m30s' }, 0), [{ name: 'This minute', used: 0.75, reset: 90_000, long: false }]);
  assert.deepEqual(read({ 'content-type': 'text/plain' }), []);
});

test('two people, one session, each on their own account', async () => {
  const hers = await fakeServer(() => 'From the host account.'), his = await fakeServer((b): Reply => `From the guest account, for ${all(b).match(/⟦IBAN·h?\d+⟧/)?.[0]}.`);
  const a = await penguin('Ada', hers.port), b = await penguin('Bo', his.port);
  // Bo has an IBAN of his own, so that both have a ⟦IBAN·1⟧.
  const own = await b.call('new', { cwd: b.cwd });
  await b.call('model', { room: own.meta.id, provider: 'fake', id: 'fake' });
  const HIS = 'DE89 3704 0044 0532 0130 00';
  await b.turn(own.meta.id, `mine is ${HIS}`);

  const { meta } = await a.call('new', { cwd: a.cwd }), room = meta.id;
  await a.call('model', { room, provider: 'fake', id: 'fake' });
  await a.turn(room, `Pay ${IBAN}`);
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

test('two Macs of one person: a code pairs them once, sessions open from afar, and nothing goes out raw', async (t) => {
  const say = (who: string): ((b: any) => Reply) => (b) => (/^write/.test(String(last(b).content?.[0]?.text ?? last(b).content)) ? { tool: 'write', args: { path: 'far.txt', content: 'far' } } : `From the ${who}: ${/⟦IBAN·1⟧/.test(all(b)) ? '⟦IBAN·1⟧' : 'nothing'}`);
  const hers = await fakeServer(say('desk')), his = await fakeServer(say('laptop'));
  t.after(() => { hers.close(); his.close(); });
  const a = await penguin('Desk', hers.port); let b = await penguin('Laptop', his.port);
  const { meta } = await a.call('new', { cwd: a.cwd }), room = meta.id;
  await a.call('model', { room, provider: 'fake', id: 'fake' });
  await a.turn(room, `Pay ${IBAN}`);

  const macs = async (p: typeof a) => (await p.call('devices')).macs, soon = async (what: string, ok: () => Promise<any>) => { for (let i = 0; i < 600; i++) { const v = await ok(); if (v) return v; await pause(50); } throw new Error(`waited for ${what}`); };
  await assert.rejects(b.call('devicePair', { code: await a.call('invite', { room: (await a.call('new', { cwd: a.cwd })).meta.id, role: 'viewer' }) }), /not a code/, 'an invite is no key to a Mac');
  const code = await a.call('deviceCode');
  await assert.rejects(b.call('join', { code }), /not an invite/);
  await assert.rejects(a.call('devicePair', { code }), /other Mac/);
  await b.call('devicePair', { code });
  await assert.rejects(b.call('devicePair', { code }), /reach|used/, 'a code works once');
  const far = await soon('the sessions', async () => (await macs(b)).find((m: any) => m.here && m.sessions.length)), back = await soon('the way back', async () => (await macs(a)).find((m: any) => m.here));
  assert.equal(far.id, back.id);
  assert.match(far.sessions[0].title, /Pay ⟦IBAN·1⟧/, 'titles are masked too');

  // The lasting key is on both disks for the owner only, is not the one in the code, and never goes to a window.
  const files = [a, b].map((p) => join(p.home, 'devices.json')), keys = files.map((f) => JSON.parse(readFileSync(f, 'utf8')).macs[0].key);
  assert.equal(keys[0], keys[1]); assert.ok(!Buffer.from(code.slice(12), 'base64url').toString().includes(keys[0]));
  for (const f of files) assert.equal(statSync(f).mode & 0o777, 0o600);
  for (const p of [a, b]) assert.ok(!JSON.stringify([await p.call('boot'), await p.call('devices'), await p.call('ledger')]).includes(keys[0]));

  // Without the key there is no line, and a stranger's name gets no proof.
  const { port } = JSON.parse(readFileSync(files[0]!, 'utf8'));
  const dial = (key: Buffer, first?: object) => new Promise<string>((ok) => { let got = ''; const s = connect({ host: '127.0.0.1', port, ciphers: 'ECDHE-PSK-CHACHA20-POLY1305', minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2', rejectUnauthorized: false, checkServerIdentity: () => undefined, pskCallback: () => ({ psk: key, identity: far.id }) } as any, () => { if (first) s.write(`${JSON.stringify(first)}\n`); }); s.on('data', (d) => { got += d; }); s.on('error', () => {}); s.on('close', () => ok(got)); });
  assert.equal(await dial(Buffer.alloc(32)), '');
  assert.equal(await dial(Buffer.from(keys[0], 'base64url'), { t: 'hello', id: far.id, proof: 'x'.repeat(43) }), '');
  assert.equal(await dial(Buffer.from(keys[0], 'base64url'), { t: 'open', n: 1, session: room }), '');

  const { id: visit } = await b.call('deviceOpen', { id: far.id, session: room });
  await b.until('the room', () => b.texts(visit).length >= 2 && b.metas.get(visit));
  assert.ok(!JSON.stringify([b.texts(visit), b.metas.get(visit)]).includes('TR33'));
  assert.equal((await b.call('deviceOpen', { id: far.id, session: room })).id, visit, 'the same session is open once');
  await b.call('send', { room: visit, text: 'Which account?' });
  await a.until('an answer', () => a.texts(room).filter((i) => /From the desk/.test(i.text ?? '')).length === 2);
  assert.equal(his.seen.length, 0, 'the session keeps the accounts of its own Mac');
  assert.ok(!hers.seen.join().includes(IBAN) && !/From (?:Desk|Laptop):/.test(hers.seen.at(-1)!), 'you are one person on both');

  // A change still waits for a yes on the Mac where it happens.
  await a.quiet(room); await b.call('send', { room: visit, text: 'write it' });
  await a.until('a question', () => a.metas.get(room).ask);
  await soon('the sign', async () => (await macs(b))[0].sessions.find((s: any) => s.now === 'asks'));
  await assert.rejects(b.call('answer', { room: visit, id: a.metas.get(room).ask.id, at: 0 }));
  assert.ok(!existsSync(join(a.cwd, 'far.txt')));
  await b.call('stop', { room: visit }); await a.quiet(room);

  // Local: this Mac is not there for the others, and does not call them.
  await a.call('level', { level: 'Local' });
  await soon('gone', async () => !(await macs(b))[0].here);
  await assert.rejects(a.call('deviceCode'), /Local/); await assert.rejects(b.call('deviceOpen', { id: far.id, session: room }), /not there/);
  await a.call('level', { level: 'Mask' });
  await soon('back again', async () => (await macs(b))[0].here && (await macs(a))[0].here);

  // After a restart the two find each other again.
  children.at(-1)!.kill('SIGKILL');
  await soon('one of them gone', async () => !(await macs(a))[0].here);
  b = await penguin('Laptop', his.port);
  await soon('found again', async () => (await macs(b))[0]?.here && (await macs(b))[0].sessions.length && (await macs(a))[0].here);

  await a.call('deviceRemove', { id: far.id });
  await soon('forgotten on both', async () => !(await macs(b)).length && !(await macs(a)).length);
  assert.equal(await dial(Buffer.from(keys[0], 'base64url'), { t: 'hello', id: far.id, proof: 'x' }).catch(() => ''), '');
  assert.ok(!hers.seen.join().includes(IBAN));
});

test('a terminal runs what you type, changes size, says how a command ended and has no key of the window', async () => {
  const p = await penguin('terminal', 1), { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  writeFileSync(join(p.cwd, 'package.json'), JSON.stringify({ scripts: { hello: 'echo hello', prehello: 'true' } }));
  assert.deepEqual((await p.call('actions', { room })).map((a: any) => a.run), ['npm run hello']);
  const said = async (id: string, what: RegExp) => { for (let i = 0; i < 200; i++) { const { past } = await p.call('termRead', { id }); if (what.test(past)) return past; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail(`never said ${what}: ${JSON.stringify((await p.call('termRead', { id })).past)}`); };
  const { id } = await p.call('termOpen', { room, run: 'read a; echo "got $a"; stty size; pwd; env; exit 3', cols: 90, rows: 30 });
  await new Promise((ok) => setTimeout(ok, 700)); await p.call('termSize', { id, cols: 70, rows: 20 }); await new Promise((ok) => setTimeout(ok, 300)); await p.call('termType', { id, data: 'abc\r' });
  const past = await said(id, /SHLVL|TERM_PROGRAM=penguin/); assert.match(past, /got abc\r\n20 70\r\n/); assert.ok(past.includes(p.cwd.split('/').at(-1)!)); assert.doesNotMatch(past, /PENGUIN_KEY|7770/); assert.ok(!past.includes(p.key));
  for (let i = 0; i < 100 && (await p.call('terms'))[0]?.code === undefined; i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal((await p.call('terms'))[0].code, 3);
  const two = await p.call('termOpen', { room, run: 'echo pid $$; sleep 600' }), pid = +/pid (\d+)/.exec(await said(two.id, /pid \d+/))![1]!;
  await p.call('termShut', { id: two.id }); let alive = true; for (let i = 0; i < 60 && alive; i++) { try { process.kill(pid, 0); await new Promise((ok) => setTimeout(ok, 50)); } catch { alive = false; } }
  assert.equal(alive, false, 'nothing is left behind'); assert.equal((await p.call('terms')).length, 1);
});

test('penguin do: starts, writes to and reads sessions, in Ask only, with a key that opens nothing else', async () => {
  const one = await fakeServer((_b, n) => (n === 1 ? 'Fine.' : `Answer ${n}.`));
  const p = await penguin('door', one.port);
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, PENGUIN_HOME: p.home };
  const run = (...args: string[]) => new Promise<{ code: number; out: string; err: string }>((ok) => { const c = spawn(join(p.home, 'bin', 'penguin'), ['do', ...args], { env, cwd: p.cwd }); let out = '', err = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; }); c.on('close', (code) => ok({ code: code!, out: out.trim(), err: err.trim() })); });
  const { meta } = await p.call('new', { cwd: p.cwd }); await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' });
  await p.call('mode', { room: meta.id, mode: 'auto' });
  await p.turn(meta.id, 'Hello');

  const made = await run('new', `Write to ${EMAIL}`, '--name', 'Letters', '--wait');
  assert.equal(made.code, 0, made.err); assert.equal(made.out, 'Answer 2.');
  assert.ok(!all(one.seen.at(-1)).includes(EMAIL), 'the guard is in front of these too');
  assert.match(all(one.seen.at(-1)), /penguin do/, 'the agent knows the command');
  const list = JSON.parse((await run('sessions', '--json')).out), letters = list.find((s: any) => s.title === 'Letters');
  assert.equal(p.metas.get(letters.id).mode, 'ask');
  assert.equal((await run('send', 'letters', 'And then?', '--wait')).out, 'Answer 3.');
  assert.match((await run('read', letters.id.slice(-8), '--last', '1')).out, /agent: Answer 3\./);

  const auto = await run('send', meta.id, 'Do it');
  assert.equal(auto.code, 1); assert.match(auto.err, /only the window/); assert.equal(one.seen.length, 3);
  assert.match((await run('schedule', 'Look at the tests', '--name', 'Tests', '--every', 'day', '--at', '09:00')).out, /09:00\s+day\s+Tests/);

  const { token } = JSON.parse(readFileSync(join(p.home, 'door.json'), 'utf8'));
  const ask = (path: string, headers: object) => fetch(p.origin + path, { method: 'POST', body: JSON.stringify({ room: letters.id, mode: 'auto' }), headers: headers as any }).then((r) => r.status);
  assert.equal(await ask('/api/mode', { 'x-penguin': token }), 401); assert.equal(await ask('/api/mode', { 'x-penguin-door': token }), 401);
  assert.equal(await ask('/door/mode', { 'x-penguin-door': token }), 404); assert.equal(await ask('/door/sessions', { 'x-penguin': p.key }), 401);
  assert.equal(await ask('/door/sessions', { 'x-penguin-door': token, origin: 'https://evil.example' }), 403);
  assert.equal(statSync(join(p.home, 'door.json')).mode & 0o777, 0o600);
  one.close();
});

test('a session on its own branch: writes there, is committed and brought in, and its folder goes with it', async () => {
  const cloud = await fakeServer((_b, n) => (n === 1 ? { tool: 'write', args: { path: 'b.txt', content: 'from the branch' } } : 'Done.')), p = await penguin('branch', cloud.port);
  const git = (...args: string[]) => new Promise<string>((ok, no) => { const c = spawn('git', args, { cwd: p.cwd }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.on('exit', (code) => (code ? no(new Error(args.join(' '))) : ok(out.trim()))); });
  await git('init', '-b', 'main'); await git('config', 'user.name', 'Ada'); await git('config', 'user.email', 'ada@example.com'); writeFileSync(join(p.cwd, 'a.txt'), 'a'); await git('add', '-A'); await git('commit', '-m', 'First');
  const { meta } = await p.call('branch', { cwd: p.cwd }); await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' }); await p.call('mode', { room: meta.id, mode: 'auto' });
  assert.equal((await p.call('boot')).trees[meta.cwd].parent, p.cwd);
  await p.turn(meta.id, 'Write it');
  assert.ok(existsSync(join(meta.cwd, 'b.txt')) && !existsSync(join(p.cwd, 'b.txt')));
  assert.ok((await p.call('commit', { room: meta.id, message: 'Add b' })).done); assert.equal(await p.call('bring', { room: meta.id }), 'main'); assert.ok(existsSync(join(p.cwd, 'b.txt')));
  if (process.platform !== 'darwin') { cloud.close(); return; } // the Trash is the Mac's
  await p.call('remove', { id: meta.id }); assert.ok(!existsSync(meta.cwd)); assert.equal(await git('branch', '--format=%(refname:short)'), 'main');
  cloud.close();
});
