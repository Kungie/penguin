// The app's server, driven the way its window drives it, and two Waddles sharing a session.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import './apart.ts';
import { later } from './windows.ts';
import { fileURLToPath } from 'node:url';
import { decode, encode } from '../src/share/wire.ts';
import { readNews } from '../src/app/inbox.ts';
import { PREFERRED } from '../src/family.ts';
import { fakeClaude, fakeServer, models, type Reply } from './fake-server.ts';

const BIN = fileURLToPath(new URL('../bin/waddle-app.mjs', import.meta.url));
const IBAN = 'TR33 0006 1005 1978 6457 8413 26', EMAIL = 'alice.kaya@example.com';
const root = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-')));
const FIND = String(20000 + (process.pid % 20000));
const children: ChildProcess[] = [];
after(() => { children.forEach((c) => c.kill('SIGKILL')); rmSync(root, { recursive: true, force: true }); });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waddle(name: string, port: number, settings: object = {}, more?: any) {
  const home = join(root, name, 'home'), cwd = join(root, name, 'project');
  mkdirSync(join(home, 'agent'), { recursive: true }); mkdirSync(cwd, { recursive: true });
  const file = JSON.parse(models(port));
  if (more) Object.assign(file.providers, more);
  writeFileSync(join(home, 'agent', 'models.json'), JSON.stringify(file));
  writeFileSync(join(home, 'settings.json'), JSON.stringify({ name, ...settings }));
  const child = spawn(process.execPath, [BIN], { env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, WADDLE_HOME: home, WADDLE_FIND: FIND }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.push(child);
  let err = ''; child.stderr!.on('data', (d) => { err += d; });
  const url = await new Promise<string>((ok, no) => { let out = ''; child.stdout!.on('data', (d) => { out += d; const m = /waddle (\S+)\n/.exec(out); if (m) ok(m[1]!); }); child.on('exit', () => no(new Error(err))); });
  const [origin, key] = url.split('/#') as [string, string];
  const call = async (what: string, body: object = {}) => { const r = await fetch(`${origin}/api/${what}`, { method: 'POST', headers: { 'x-waddle': key }, body: JSON.stringify(body) }); const v: any = await r.json(); if (!r.ok) throw new Error(v.error); return v; };
  const metas = new Map<string, any>(), heard = new Map<string, number>(), items = new Map<string, Map<string, any>>(), notices: string[] = []; let visit: any;
  const texts = (id: string) => [...(items.get(id)?.values() ?? [])], said = (id: string) => texts(id).filter((i) => i.kind === 'you').length;
  const stream = await fetch(`${origin}/api/events`, { headers: { 'x-waddle': key } });
  void (async () => { let rest = ''; const d = new TextDecoder(); try { for await (const part of stream.body as any) { rest += d.decode(part, { stream: true }); const lines = rest.split('\n'); rest = lines.pop()!; for (const l of lines) if (l) { const e = JSON.parse(l); if (e.type === 'meta') { metas.set(e.room, e.meta); heard.set(e.room, said(e.room)); } if (e.type === 'notice') notices.push(e.text); if (e.type === 'visit') visit = e.visit; if (e.type === 'items') { const m = e.all ? new Map() : items.get(e.room) ?? new Map(); for (const i of e.all ?? e.add ?? []) m.set(i.id, i); items.set(e.room, m); } } } } catch { /* closed */ } })();
  const until = async (what: string, ok: () => any) => { for (let i = 0; i < 600; i++) { const v = ok(); if (v) return v; await pause(50); } throw new Error(`${name}: waited for ${what}. ${notices.join(' | ')} ${err} ${JSON.stringify([...metas.values()].map((m) => ({ busy: m.busy, ask: m.ask, now: m.now })))}`); };
  const quiet = (id: string) => until('quiet', () => metas.get(id) && !metas.get(id).busy);
  /** Sends, and waits for the end of the turn: a state from after your message that is not busy. A fixed pause is not enough on a slow machine. */
  const turn = async (room: string, text: string) => { const n = said(room); await call('send', { room, text }); await until('the end of the turn', () => heard.get(room)! > n && !metas.get(room).busy); };
  return { home, cwd, origin, key, call, metas, notices, until, quiet, turn, texts, get visit() { return visit; } };
}
const last = (body: any) => body.messages.at(-1);
const all = (body: any) => JSON.stringify(body);

test('a session without a folder: a place of its own, no project, gone when it is deleted', async () => {
  const cloud = await fakeServer(() => 'ok'), p = await waddle('loose', cloud.port);
  const { meta } = await p.call('new'), { loose, projects } = await p.call('boot');
  assert.ok(meta.cwd.startsWith(loose) && existsSync(meta.cwd)); assert.deepEqual(projects, []);
  await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' }); await p.turn(meta.id, 'Hello');
  assert.match(all(cloud.seen.at(-1)), /no_project/);
  assert.deepEqual(await p.call('project', { cwd: p.cwd, on: true }), [p.cwd]); assert.deepEqual(await p.call('project', { cwd: p.cwd, on: false }), []);
  if (process.platform === 'darwin') { await p.call('remove', { id: meta.id }); assert.ok(!existsSync(meta.cwd)); }
  cloud.close();
});

test('signs of pull requests: open first, asked once a minute, and nobody is asked at Local', { skip: process.platform === 'win32' && 'the stand-in for gh is a shell script' }, async () => {
  const bin = join(root, 'hub'), log = join(root, 'hub.log'), path = process.env.PATH; mkdirSync(bin, { recursive: true }); writeFileSync(log, '');
  const one = (number: number, state: string, more = {}) => ({ number, title: `Change ${number}`, state, headRefName: 'main', isDraft: false, isCrossRepository: false, additions: 5, deletions: 2, url: 'https://github.com/example/harbor', updatedAt: '2026-01-01T00:00:00Z', ...more });
  writeFileSync(join(bin, 'open.json'), JSON.stringify([one(3, 'OPEN', { statusCheckRollup: [{ conclusion: 'SUCCESS' }, { status: 'QUEUED' }, { state: 'PENDING' }] }), one(4, 'OPEN', { isDraft: true, isCrossRepository: true, statusCheckRollup: [{ conclusion: 'FAILURE' }] })]));
  writeFileSync(join(bin, 'closed.json'), JSON.stringify([one(2, 'MERGED'), one(1, 'CLOSED')]));
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$*" >> '${log}'\ncat '${bin}/'"$4.json"\n`, { mode: 0o755 });
  process.env.PATH = `${bin}:${path}`; const p = await waddle('signs', 1); process.env.PATH = path; const asked = () => readFileSync(log, 'utf8').split('\n').length - 1;
  const { level } = await p.call('boot'); await p.call('level', { level: 'Local' });
  assert.equal((await p.call('signs', { cwd: p.cwd, fresh: true })).list, null); assert.equal(asked(), 0, 'nobody is asked at Local');
  await p.call('level', { level: level === 'Local' ? 'Mask' : level }); const { list } = await p.call('signs', { cwd: p.cwd });
  assert.deepEqual(list.map((x: any) => [x.number, x.state, x.checks, x.ok, x.all, x.away]), [[3, 'open', 'running', 1, 3, false], [4, 'draft', 'failed', 0, 1, true], [2, 'merged', '', 0, 0, false], [1, 'closed', '', 0, 0, false]]);
  await p.call('signs', { cwd: p.cwd }); assert.equal(asked(), 2, 'once a minute'); await p.call('signs', { cwd: p.cwd, fresh: true }); assert.equal(asked(), 4);
});

test('projects stand in your order, and none gets lost', async () => {
  const p = await waddle('order', 1), [a, b, c] = ['a', 'b', 'c'].map((n) => { const d = join(root, 'order', n); mkdirSync(d); return realpathSync(d); }) as [string, string, string];
  for (const cwd of [c, b, a]) await p.call('project', { cwd, on: true });
  const now = async () => (await p.call('boot')).projects; assert.deepEqual(await now(), [a, b, c]);
  assert.deepEqual(await p.call('projectOrder', { projects: [c, a, b] }), [c, a, b]); assert.deepEqual(await now(), [c, a, b]);
  assert.deepEqual(await p.call('projectOrder', { projects: [b, b, '/nowhere'] }), [b, c, a], 'only what is there, once, and the rest stays');
});

test('an overview from before gets pull requests once', async () => {
  const home = join(root, 'older', 'home'); mkdirSync(home, { recursive: true }); writeFileSync(join(home, 'app.json'), JSON.stringify({ layout: { mine: ['steps', 'changes', 'local'], width: 340, left: true, near: 248, shut: [] } }));
  const p = await waddle('older', 1), mine = async () => (await p.call('boot')).layout.mine;
  assert.deepEqual(await mine(), ['steps', 'changes', 'pulls', 'local']); await p.call('layout', { mine: ['steps'] }); assert.deepEqual(await mine(), ['steps']);
  assert.equal(JSON.parse(readFileSync(join(home, 'app.json'), 'utf8')).pulls, true);
  // The window lays this over its own state, so another name in it would write over something there.
  assert.deepEqual(Object.keys((await p.call('boot')).layout).sort(), ['left', 'mine', 'near', 'shut', 'width']);
});

test('the window opens in your language and light; data is removed one kind at a time', async () => {
  const cloud = await fakeServer(() => 'ok'), p = await waddle('own', cloud.port, { language: 'tr', theme: 'light' }), page = async () => (await (await fetch(`${p.origin}/`)).text());
  assert.match(await page(), /<html lang="tr" data-theme="light">/); assert.equal((await fetch(`${p.origin}/lang/tr.json`)).status, 200);
  const { meta } = await p.call('new', { cwd: p.cwd }); await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' }); await p.turn(meta.id, `Write to ${EMAIL}`);
  const ledger = join(p.home, 'ledger', 'ledger.jsonl'), size = () => (existsSync(ledger) ? statSync(ledger).size : 0);
  assert.ok(size() > 0); await p.call('wipe', { what: 'usage' }); assert.equal(size(), 0);
  await assert.rejects(p.call('wipe', { what: 'everything' }), /Unknown/);
  if (process.platform === 'darwin') { assert.ok((await p.call('boot')).sessions.length); assert.deepEqual(await p.call('wipe', { what: 'sessions' }), []); }
  assert.match(await page(), /lang="tr"/); await p.call('wipe', { what: 'settings' }); assert.match(await page(), /<html lang="en" data-theme="dark">/);
  cloud.close();
});

test('a server that needs a sign-in: said once, and the browser finishes it', { todo: later, timeout: 60000 }, async (t) => {
  const web = createServer((req, res) => {
    const at = `http://127.0.0.1:${(web.address() as any).port}`, path = new URL(req.url!, at).pathname; let body = '';
    const json = (v: object, status = 200, more = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...more }); res.end(JSON.stringify(v)); };
    req.on('data', (d) => { body += d; }).on('end', () => {
      if (path.startsWith('/.well-known/oauth-protected-resource')) return json({ resource: `${at}/mcp`, authorization_servers: [at] });
      if (path.startsWith('/.well-known/')) return json({ issuer: at, authorization_endpoint: `${at}/authorize`, token_endpoint: `${at}/token`, registration_endpoint: `${at}/register`, response_types_supported: ['code'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'] });
      if (path === '/register') return json({ ...JSON.parse(body), client_id: 'waddle' }, 201);
      if (path === '/token') return json({ access_token: 'fake-pass', token_type: 'Bearer', expires_in: 3600 });
      if (req.method !== 'POST') return json({}, 405);
      if (req.headers.authorization !== 'Bearer fake-pass') return json({}, 401, { 'www-authenticate': `Bearer resource_metadata="${at}/.well-known/oauth-protected-resource/mcp"` });
      const m = JSON.parse(body); if (m.id === undefined) { res.writeHead(202); return res.end(); }
      json({ jsonrpc: '2.0', id: m.id, result: m.method === 'initialize' ? { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'ours', version: '1' } } : m.method === 'tools/list' ? { tools: [{ name: 'hello', description: 'Says hello', inputSchema: { type: 'object', properties: {} } }] } : m.method === 'tools/call' ? { content: [{ type: 'text', text: `Hello from ${EMAIL}` }] } : {} });
    });
  });
  await new Promise<void>((ok) => web.listen(0, '127.0.0.1', ok)); t.after(() => { web.close(); web.closeAllConnections(); });
  const next: Reply[] = [{ tool: 'tool_search', args: { query: 'hello' } }, { tool: 'mcp__ours__hello', args: {} }], cloud = await fakeServer(() => next.shift() ?? 'Done.');
  // Stands in for the browser: it writes down the address it was given.
  const bin = join(root, 'bin'), told = join(root, 'opened'), path = process.env.PATH; mkdirSync(bin, { recursive: true });
  for (const n of ['open', 'xdg-open']) writeFileSync(join(bin, n), `#!/bin/sh\necho "$1" > '${told}'\n`, { mode: 0o755 });
  process.env.PATH = `${bin}:${path}`; const p = await waddle('servers', cloud.port); process.env.PATH = path;
  await p.call('saveMcp', { name: 'ours', url: `http://127.0.0.1:${(web.address() as any).port}/mcp` });
  const { meta } = await p.call('new', { cwd: p.cwd }), ours = async () => (await p.call('mcp')).find((s: any) => s.name === 'ours');
  await p.until('the notice', () => p.notices.length); assert.deepEqual(p.notices, ['ours needs a sign-in']); assert.equal((await ours()).needs, 'signin');
  await p.call('new', { cwd: p.cwd }); await pause(500); assert.equal(p.notices.length, 1, 'said once, not in every session');
  const done = p.call('mcpFix', { name: 'ours', room: meta.id }); done.catch(() => {}); // awaited below, and quiet when the test stops before that
  const to = new URL(await p.until('the browser', () => existsSync(told) && readFileSync(told, 'utf8').trim())), back = new URL(to.searchParams.get('redirect_uri')!);
  back.search = String(new URLSearchParams({ code: 'yes', state: to.searchParams.get('state')! })); assert.equal((await fetch(back)).status, 200);
  await done; await pause(500); assert.equal((await ours()).needs, undefined);
  // The model finds its tool, asks before it uses it, and what comes back is masked like the rest.
  const room = meta.id; await p.call('model', { room, provider: 'fake', id: 'fake' }); await p.call('send', { room, text: 'Say hello' });
  const ask = await p.until('the question', () => p.metas.get(room)?.ask); assert.match(JSON.stringify(ask), /hello from ours/); await p.call('answer', { room, id: ask.id, at: 0 });
  await p.until('the answer', () => cloud.seen.length === 3); await p.quiet(room); assert.match(cloud.seen[2]!, /Hello from/); assert.ok(!cloud.seen[2]!.includes(EMAIL)); cloud.close();
});

test('only the window with the key gets in', async () => {
  const p = await waddle('lock', 1);
  assert.equal((await fetch(`${p.origin}/`)).status, 200);
  assert.equal((await fetch(`${p.origin}/api/boot`, { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await fetch(`${p.origin}/api/boot`, { method: 'POST', body: '{}', headers: { 'x-waddle': p.key, origin: 'https://evil.example' } })).status, 403);
  const status = await new Promise((ok) => { const u = new URL(p.origin); request({ host: u.hostname, port: u.port, path: '/api/boot', method: 'POST', headers: { host: 'evil.example', 'x-waddle': p.key } }, (r) => ok(r.statusCode)).end('{}'); });
  assert.equal(status, 403, 'another name for this address is refused');
  for (const path of ['/..%2f..%2fpackage.json', '/../server.ts', '/%2e%2e/server.ts', '/server.ts']) assert.equal((await fetch(p.origin + path)).status, 404, path);
  await assert.rejects(p.call('constructor'), /./);
  await assert.rejects(p.call('new', { cwd: '/nowhere' }), /not there/);
  await assert.rejects(p.call('outside', { url: 'file:///etc/passwd' }), /web addresses/);
});

test('a draft is checked here, and the ledger counts only what was in it', async () => {
  const cloud = await fakeServer(() => 'ok'), p = await waddle('check', cloud.port);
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
  const p = await waddle('files', 1), seen = new Set<string>(), todo = ['/index.html', '/app.css'];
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
  const p = await waddle('solo', cloud.port);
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

test('auto mode: a command stays in the folder, the network is a question, and an edit brings its errors, masked', { skip: process.platform !== 'darwin' && 'only macOS has the sandbox' }, async () => {
  const mail = (b: any) => all(b).match(/⟦EMAIL·\d+⟧/)![0], steps: ((b: any) => Reply)[] = [
    () => ({ tool: 'bash', args: { command: 'echo in > in.txt; echo out > ../out.txt' } }), () => ({ tool: 'bash', args: { command: 'echo online', reach: 'network' } }),
    (b) => ({ tool: 'write', args: { path: 'a.ts', content: `export const to: 'nobody' = '${mail(b)}';\n` } }), () => 'Done.'];
  const cloud = await fakeServer((b, n) => steps[n - 1]!(b)), p = await waddle('boxed', cloud.port), { meta: { id: room } } = await p.call('new', { cwd: p.cwd });
  mkdirSync(join(p.cwd, 'node_modules')); symlinkSync(fileURLToPath(new URL('../node_modules/typescript', import.meta.url)), join(p.cwd, 'node_modules/typescript'));
  await p.call('model', { room, provider: 'fake', id: 'fake' }); await p.call('mode', { room, mode: 'auto' }); await p.call('send', { room, text: `Write to ${EMAIL}` });
  const ask = await p.until('a question', () => p.metas.get(room)?.ask); assert.deepEqual([ask.title, ask.body], ['Run on the network', 'echo online']);
  assert.ok(existsSync(join(p.cwd, 'in.txt')) && !existsSync(join(p.cwd, '../out.txt')), 'the first one ran without a question, in the folder only');
  await p.call('answer', { room, id: ask.id, at: 0 }); await p.quiet(room);
  assert.match(cloud.seen[0]!, /Commands write only in the working folder/); assert.match(cloud.seen[1]!, /Operation not permitted[^]*reach \\"network\\" or \\"mac\\"/); assert.match(cloud.seen[2]!, /online/);
  assert.match(cloud.seen[3]!, /TypeScript finds 1 error after this edit:\\na\.ts:1:14 Type '\\"⟦EMAIL·\d+⟧\\"' is not assignable/); assert.ok(cloud.seen.every((r) => !r.includes(EMAIL)));
  const row = p.texts(room).find((i) => i.tool === 'write'); assert.deepEqual([row.state, row.faults], ['ok', 1]);
  cloud.close();
});

test('bypass mode: nothing is asked, private data stays masked, and a friend goes by auto', async (t) => {
  const mail = (b: any) => all(b).match(/⟦EMAIL·\d+⟧/)![0], steps: ((b: any) => Reply)[] = [
    (b) => ({ tool: 'bash', args: { command: `echo ${mail(b)} > ../out.txt`, reach: 'mac' } }), () => ({ tool: 'question', args: { questions: [{ question: 'Which one?', choices: [{ name: 'A' }, { name: 'B' }] }] } }), () => 'Done.'];
  const cloud = await fakeServer((b, n) => (steps[n - 1] ?? (() => 'Done.'))(b)), his = await fakeServer((b, n): Reply => (n === 1 ? { tool: 'fetch', args: { url: 'https://example.com/' } } : 'His.')); t.after(() => { cloud.close(); his.close(); });
  const p = await waddle('Free', cloud.port, { 'share.context': 'one', startMode: 'bypass' }), b = await waddle('Bo', his.port); mkdirSync(join(p.cwd, '.claude/skills/tidy'), { recursive: true }); writeFileSync(join(p.cwd, '.claude/skills/tidy/SKILL.md'), '---\nname: tidy\ndescription: Tidies up\n---\nx\n');
  const { meta: { id: room, mode } } = await p.call('new', { cwd: p.cwd }); assert.equal(mode, 'bypass', 'new sessions can start in it'); await p.call('model', { room, provider: 'fake', id: 'fake' });
  let asked = 0; const watch = setInterval(() => { if (p.metas.get(room)?.ask) asked++; }, 5); t.after(() => clearInterval(watch));
  await p.turn(room, `Write to ${EMAIL}`); assert.equal(asked, 0);
  assert.equal(readFileSync(join(p.cwd, '../out.txt'), 'utf8').trim(), EMAIL, 'it ran outside the folder, with the real value'); assert.match(cloud.seen[0]!, /Bypass mode is on/); assert.match(cloud.seen[0]!, /tidy/); assert.match(cloud.seen[2]!, /the user is not asked/); assert.ok(cloud.seen.every((r) => !r.includes(EMAIL)));
  assert.equal((await p.call('skills', { room })).on, false, 'nobody said yes for later'); await p.call('trust', { room, on: true });

  const own = await b.call('new', { cwd: b.cwd }); await b.call('model', { room: own.meta.id, provider: 'fake', id: 'fake' }); const { id: visit } = await b.call('join', { code: await p.call('invite', { room, role: 'editor' }) }); await b.until('the room', () => b.metas.get(visit));
  await b.call('send', { room: visit, text: 'Open the page' }); const ask = await p.until('a question for the host', () => p.metas.get(room)?.ask); assert.match(ask.title, /Open example\.com/);
  await p.call('answer', { room, id: ask.id, at: ask.rows.length - 1 });
});

test('a session gets a name, a pin, a copy and another project', async () => {
  const cloud = await fakeServer((b, n): Reply => (n === 1 ? { tool: 'write', args: { path: 'a.txt', content: 'x\n' } } : 'Done.')), p = await waddle('shelf', cloud.port);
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

test('an attached file is read without a question, its neighbour is not, and what it holds goes out masked', { todo: later }, async () => {
  const far = join(root, 'elsewhere'); mkdirSync(join(far, 'sub'), { recursive: true });
  const file = join(far, 'people.txt'), next = join(far, 'other.txt'); writeFileSync(file, `Write to ${EMAIL}\n`); writeFileSync(next, 'x\n'); writeFileSync(join(far, 'sub', 'a.md'), '# A\n');
  const two = await fakeServer((_b, n): Reply => (n === 1 ? { tool: 'read', args: { path: file } } : n === 2 ? { tool: 'read', args: { path: next } } : 'Done.')), p = await waddle('attach', two.port);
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

test("agents work apart and with the session's rights", async () => {
  const cloud = await fakeServer((b): Reply => {
    const text = all(b);
    if (text.includes('You are Gentoo')) return last(b).role === 'tool' ? 'Wrote it.' : { tool: 'write', args: { path: 'x.txt', content: 'x' } };
    return last(b).role === 'tool' ? 'The agent is back.' : { tool: 'agent', args: { who: 'gentoo', task: 'Find it' } };
  });
  const p = await waddle('flock', cloud.port, { 'may.edit': 'allow' });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'fake', id: 'fake' });
  await p.turn(room, 'go');
  const tool = p.texts(room).find((i) => i.tool === 'agent');
  assert.match(tool.out, /Wrote it/); assert.equal(tool.state, 'ok');
  assert.ok(existsSync(join(p.cwd, 'x.txt')), 'an agent may do what the session may');
  assert.equal(p.metas.get(room).agents[0].state, 'done');
  cloud.close();
});

test('agentic effort asks for agents, and each agent thinks as much as its setting says', async () => {
  const cloud = await fakeServer((b): Reply => (all(b).includes('You are Gentoo') ? 'Found.' : last(b).role === 'tool' || !all(b).includes('Agentic effort is on') ? 'Done.' : { tool: 'agent', args: { who: 'gentoo', task: `Ask ${EMAIL}` } }));
  const p = await waddle('agentic', cloud.port, { 'agent.gentoo.effort': 'low', 'agent.little': false }, { deep: { baseUrl: `http://0.0.0.0:${cloud.port}/v1`, apiKey: 'x', models: [{ id: 'deep', name: 'Deep', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: true }] } });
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
  const cloud = await fakeServer((_b, n): Reply => (tries[n - 1] ? { tool: 'show', args: tries[n - 1]! } : 'Done.')), p = await waddle('show', cloud.port);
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
  const p = await waddle('relay', cloud.port, { relay: 'auto', 'relay.first': 'claude', 'relay.second': 'chatgpt' }, { anthropic: { baseUrl: `http://0.0.0.0:${empty.port}`, apiKey: 'x', models: [{ id: 'first', name: 'First', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] }, openai: { baseUrl: `http://0.0.0.0:${cloud.port}/v1`, apiKey: 'x', models: [{ id: 'second', name: 'Second', api: 'openai-completions', contextWindow: 200000, maxTokens: 1000, input: ['text'], reasoning: false }] } });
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
  const p = await waddle('early', 1, { relay: 'auto', 'relay.at': '90', 'relay.order': 'anthropic,-openai-codex,openai,google-ai-ultra,google,-local' }, { anthropic: one(full.port, 'first'), openai: one(next.port, 'second') });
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

test('a scheduled task runs in a session of its own, behind the same guard', { todo: later }, async () => {
  const cloud = await fakeServer((b): Reply => (last(b).role === 'tool' ? 'Written.' : { tool: 'write', args: { path: 'late.txt', content: 'x' } }));
  const p = await waddle('later', cloud.port);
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
  const { nextOf } = await import('../src/app/schedule.ts'), { read } = await import('../src/limits.ts');
  const at = (...a: [number, number, number, number, number]) => +new Date(...a), of = (t: object, from: number) => nextOf({ every: 'day', at: '09:00', day: 1, date: '', ...t } as any, from);
  const friday = at(2027, 0, 1, 10, 30);
  assert.equal(of({}, friday), at(2027, 0, 2, 9, 0)); assert.equal(of({ every: 'weekdays' }, friday), at(2027, 0, 4, 9, 0));
  assert.equal(of({ every: 'week', day: 5 }, friday), at(2027, 0, 8, 9, 0)); assert.equal(of({ every: 'hour', at: '00:15' }, friday), at(2027, 0, 1, 11, 15));
  assert.equal(of({ every: 'once', date: '2027-01-01' }, friday), 0); assert.equal(of({ every: 'once', date: '2027-01-01', at: '11:00' }, friday), at(2027, 0, 1, 11, 0));
  assert.deepEqual(read({ 'X-Codex-Primary-Used-Percent': '40', 'x-codex-primary-window-minutes': '300', 'x-codex-primary-reset-after-seconds': '60' }, 0), [{ name: '5 hours', used: 0.4, reset: 60_000, long: true }]);
  assert.equal(read({ 'x-codex-primary-used-percent': '32', 'x-codex-primary-window-minutes': '43200' }, 0)[0]!.name, '30 days'); assert.equal(read({ 'x-codex-primary-used-percent': '32', 'x-codex-primary-window-minutes': '10080' }, 0)[0]!.name, '7 days');
  assert.deepEqual(read({ 'x-ratelimit-limit-tokens': '100', 'x-ratelimit-remaining-tokens': '25', 'x-ratelimit-reset-tokens': '1m30s' }, 0), [{ name: 'This minute', used: 0.75, reset: 90_000, long: false }]);
  assert.deepEqual(read({ 'content-type': 'text/plain' }), []);
});

test('two people, one session, each on their own account', async () => {
  const hers = await fakeServer(() => 'From the host account.'), his = await fakeServer((b): Reply => `From the guest account, for ${all(b).match(/⟦IBAN·h?\d+⟧/)?.[0]}.`);
  const a = await waddle('Ada', hers.port, { 'share.context': 'one' }), b = await waddle('Bo', his.port);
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
  await a.call('invite', { room, role: 'editor' }); await pause(400);
  assert.ok(!/waddle:|"code"/.test(JSON.stringify([b.metas.get(visit), b.visit])), 'nobody gets the invite of somebody else');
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
  // Her window hears of it on a line of its own, maybe a moment later.
  const answer: any = await a.until('the answer in her window', () => a.texts(room).find((i) => /guest account/.test(i.text ?? '')));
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

test('two people, a context each: they work at once, on their own account, and hear in short what the other did', async () => {
  const hers = await fakeServer((b, n): Reply => (n === 1 ? { tool: 'write', args: { path: 'limit.ts', content: 'export const tries = 5;\n' } } : `Five tries, tell ${EMAIL}.`));
  let step = 0; const his = await fakeServer((): Reply => [{ tool: 'write', args: { path: 'limit.ts', content: 'gone' } }, { tool: 'read', args: { path: 'limit.ts' } }, 'It says five.', 'Once more.'][step++] as Reply);
  const a = await waddle('Ada', hers.port, { 'may.edit': 'allow' }), b = await waddle('Bo', his.port); const own = await b.call('new', { cwd: b.cwd }); await b.call('model', { room: own.meta.id, provider: 'fake', id: 'fake' });
  const { meta } = await a.call('new', { cwd: a.cwd }), room = meta.id; await a.call('model', { room, provider: 'fake', id: 'fake' });
  const { id: visit } = await b.call('join', { code: await a.call('invite', { room, role: 'editor' }) }); await b.until('the room', () => b.metas.get(visit));
  await a.turn(room, `Limit the logins, ask ${EMAIL}`); await b.until('what the host did', () => b.texts(visit).some((i) => /Five tries/.test(i.text ?? '')));

  await b.call('send', { room: visit, text: 'What does the limit say?' }); await b.until('the answer', () => b.texts(visit).some((i) => /It says five/.test(i.text ?? '')));
  const first = his.seen[0]!, lane = (await a.until('their session', () => a.metas.get(room).people.find((p: any) => p.name === 'Bo')?.lane)) as string;
  // He got what was done, not the conversation, and nothing that is private.
  assert.match(first, /Ada changed limit\.ts/); assert.match(first, /Limit the logins/); assert.match(first, /in a session of their own/); assert.ok(!first.includes(EMAIL)); assert.ok(!/From Bo:/.test(first));
  assert.equal(JSON.parse(first.split('\n').slice(2).join('\n')).messages.filter((m: any) => m.role === 'assistant').length, 0); assert.equal(hers.seen.length, 2);
  // What she wrote is not written over unread.
  assert.equal(readFileSync(join(a.cwd, 'limit.ts'), 'utf8'), 'export const tries = 5;\n'); assert.match(his.seen[1]!, /Ada changed limit\.ts after you last read it/);
  assert.ok(b.texts(visit).some((i) => i.kind === 'note' && /context of your own/.test(i.text))); assert.ok(b.texts(visit).some((i) => /Limit the logins/.test(i.text ?? '')), 'what he saw before stays');
  assert.ok(!a.texts(room).some((i) => /It says five/.test(i.text ?? '')), 'her session holds only hers'); assert.ok((await a.call('boot')).rooms.some((r: any) => r.meta.id === lane && /^Bo: /.test(r.meta.title)));

  // She hears of his work the next time she writes, once.
  await a.turn(room, 'Go on'); assert.match(hers.seen[2]!, /Bo worked here/); assert.match(hers.seen[2]!, /What does the limit say/); await a.turn(room, 'And on'); assert.equal(all(hers.seen[3]).split('Bo worked here').length, 2);
  const person = a.metas.get(room).people.find((p: any) => p.name === 'Bo'); await a.call('revoke', { id: person.id }); await b.until('the end', () => b.visit.here === false);
  await a.quiet(lane); await a.turn(lane, 'Now it is mine'); assert.equal(hers.seen.length, 5, 'his session is hers to go on with, on her account'); hers.close(); his.close();
});

test('a web search goes to the provider that answers, by itself, through the guard', async () => {
  const claude = await fakeClaude((b, n): Reply => (n === 1 ? { tool: 'web_search', args: { query: `Is ${/⟦EMAIL·\d+⟧/.exec(all(b.messages))?.[0]} in a leak?` } } : /You search the web/.test(all(b.system)) ? 'Nothing found. Sources:\nhttps://example.com' : 'Done.'), 1000);
  const p = await waddle('finder', 1, {}, { anthropic: { baseUrl: `http://0.0.0.0:${claude.port}`, apiKey: 'test' } });
  const { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id; await p.call('model', { room, provider: 'anthropic', id: PREFERRED.anthropic });
  await p.call('send', { room, text: `Look for ${EMAIL}` });
  // Private data in a search is a question first, also when the model wrote only its stand-in.
  const ask = await p.until('the question', () => p.metas.get(room)?.ask); assert.match(ask.title, /private data/); assert.equal(claude.seen.length, 1); await p.call('answer', { room, id: ask.id, at: 0 });
  await p.until('the answer', () => p.texts(room).some((i) => i.text === 'Done.')); await p.quiet(room);
  const search = claude.seen[1], text = all(search); assert.deepEqual(search.tools.map((t: any) => t.type), ['web_search_20250305']); assert.match(text, /in a leak/); assert.match(text, /⟦EMAIL·\d+⟧/);
  assert.ok(!all(claude.seen).includes(EMAIL)); assert.ok(!/Look for/.test(text), 'the conversation stays out of it'); assert.match(all(claude.seen[2].messages), /https:\/\/example\.com/);
  assert.equal(readFileSync(join(p.home, 'ledger', 'ledger.jsonl'), 'utf8').trim().split('\n').length, 3, 'each request is in the ledger');
  await p.call('level', { level: 'Local' }); claude.close();
});

test('skills of a project are used after a yes, once for the project', async () => {
  const cloud = await fakeServer(() => 'ok'), p = await waddle('skilled', cloud.port), put = (at: string, name: string, about: string) => { mkdirSync(join(p.cwd, at, name), { recursive: true }); writeFileSync(join(p.cwd, at, name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${about}\n---\nSecret steps\n`); };
  put('.claude/skills', 'release-notes', 'Writes the notes of a release'); put('.agents/skills', 'release-notes', 'Writes the notes of a release'); put('.agents/skills', 'long-one', 'x'.repeat(900));
  const open = async () => { const { meta } = await p.call('new', { cwd: p.cwd }); await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' }); return meta.id as string; }, room = await open();
  await p.call('send', { room, text: 'Hello' }); const ask = await p.until('the question', () => p.metas.get(room)?.ask); assert.match(ask.title, /brings 2 skills/); assert.match(ask.body, /release-notes: Writes the notes/); assert.equal(cloud.seen.length, 0);
  await p.call('answer', { room, id: ask.id, at: 0 }); await p.until('the answer', () => p.texts(room).some((i) => i.text === 'ok')); await p.quiet(room);
  assert.match(cloud.seen[0]!, /release-notes/); assert.match(cloud.seen[0]!, /SKILL\.md/); assert.ok(!/Secret steps/.test(cloud.seen[0]!)); assert.ok(!cloud.seen[0]!.includes('x'.repeat(300)));
  const other = await open(); await p.turn(other, 'Again'); assert.match(cloud.seen.at(-1)!, /release-notes/, 'not asked a second time'); assert.equal((await p.call('skills', { room })).on, true);
  await p.call('trust', { room, on: false }); const third = await open(); await p.turn(third, 'Without'); assert.ok(!/release-notes/.test(cloud.seen.at(-1)!)); cloud.close();
});

test('an invite code: a friend calls, the call waits in the inbox, and joining it opens one chat for both', { todo: later, timeout: 90000 }, async (t) => {
  const hers = await fakeServer((b) => `Got ${/⟦IBAN·1⟧/.test(all(b)) ? '⟦IBAN·1⟧' : 'it'}`), his = await fakeServer(() => 'his');
  t.after(() => { for (const s of [hers, his]) s.close(); });
  const a = await waddle('Caller', hers.port, { 'share.context': 'one' }), b = await waddle('Called', his.port), { meta } = await a.call('new', { cwd: a.cwd }), room = meta.id;
  await a.call('model', { room, provider: 'fake', id: 'fake' }); await a.turn(room, `Mail ${EMAIL}`);
  await assert.rejects(a.call('befriend', { code: await a.call('invite', { room, role: 'viewer' }) }), /not a friend/);
  const { code } = await b.call('myCode'), file = join(b.home, 'me.json');
  assert.match(code, /^waddle-me:/); assert.equal(statSync(file).mode & 0o777, 0o600);
  await assert.rejects(b.call('befriend', { code }), /your own code/); await assert.rejects(b.call('join', { code }));
  // The address in the code is old: the friend answers on the network.
  const old = `waddle-me:${encode({ ...decode(code.slice('waddle-me:'.length)), hosts: ['127.0.0.2'] }).replace(/^waddle:/, '')}`;
  const { friends } = await a.call('befriend', { code: old }), id = friends[0].id, key = JSON.parse(readFileSync(file, 'utf8')).me.key;
  assert.equal(friends[0].name, 'Called'); assert.ok(!JSON.stringify([await a.call('boot'), await b.call('ledger')]).includes(key), 'a friend\'s key stays out of the window');

  assert.equal(statSync(join(a.home, 'me.json')).mode & 0o777, 0o600);
  await a.call('callIn', { room, id, role: 'editor' });
  await b.until('the call', () => b.notices.some((n) => /Caller calls you/.test(n)));
  const [c] = (await b.call('inbox', { read: true })).calls;
  assert.equal(c.from.name, 'Caller'); assert.match(c.title, /⟦EMAIL·1⟧/, 'the title is masked'); assert.ok(!JSON.stringify(c).includes('waddle:'), 'the invite stays with the server');
  assert.equal((await b.call('boot')).rooms?.some((r: any) => r.id === room) ?? false, false, 'nothing opens by itself');

  const { id: visit } = await b.call('accept', { id: c.id });
  await b.until('the room', () => b.metas.get(visit) && b.texts(visit).length >= 2);
  assert.ok(!JSON.stringify(b.texts(visit)).includes(EMAIL)); assert.deepEqual((await b.call('inbox', { read: true })).calls, []);
  await b.call('send', { room: visit, text: `Pay ${IBAN}` });
  await a.until('his message', () => a.texts(room).some((i) => i.kind === 'you' && /Pay/.test(i.text))); await a.quiet(room);
  assert.ok(!hers.seen.some((x: any) => /TR33|alice/.test(all(x))) && !his.seen.some((x: any) => /TR33|alice/.test(all(x))));

  // Declined is gone, a new code ends the old one, and nobody is reached at Local.
  await a.call('callIn', { room, id, role: 'viewer' }); const [d] = (await b.call('inbox', { read: true })).calls;
  await b.call('decline', { id: d.id }); assert.deepEqual((await b.call('inbox', { read: true })).calls, []); await assert.rejects(b.call('accept', { id: d.id }));
  await b.call('myCode'); await assert.rejects(a.call('callIn', { room, id, role: 'viewer' }), /Could not reach/);
  assert.equal((await b.call('myCode', { on: false })).code, '');
});

test('a version that is not in the inbox yet is asked for before the hour is over', async () => {
  const { Inbox } = await import('../src/app/inbox.ts'), { state } = await import('../src/state.ts'), level = state.level; let asked = 0, tags = ['v0.3.2'];
  const hub = createServer((_q, r) => { asked++; r.end(JSON.stringify(tags.map((tag_name, i) => ({ tag_name, published_at: `2026-12-2${3 - i}T10:00:00Z`, body: 'New' })))); });
  await new Promise<void>((ok) => hub.listen(0, '127.0.0.1', ok)); const now = Date.now;
  try {
    state.level = 'Mask'; const box = new Inbox(() => {}, `http://127.0.0.1:${(hub.address() as any).port}/`), ids = () => box.list().news.map((n: any) => n.id); let at = now() + 7200_000; Date.now = () => at;
    await box.look('0.3.2'); assert.deepEqual([asked, ids()], [1, ['v0.3.2']]);
    tags = ['v0.4.0', 'v0.3.2']; at += 360_000; await box.look('0.3.2'); assert.equal(asked, 1, 'nothing is missing, so once an hour');
    await box.look('0.4.0'); assert.deepEqual([asked, ids(), box.list().new], [2, ['v0.4.0', 'v0.3.2'], 1]);
    await box.look('9.9.9'); assert.equal(asked, 2, 'not at every look'); state.level = 'Local'; at += 7200_000; await box.look('9.9.9'); assert.equal(asked, 2, 'never at Local');
  } finally { Date.now = now; state.level = level; hub.close(); hub.closeAllConnections(); }
});

test('this file keeps away from your own data', async () => {
  const { HOME } = await import('../src/state.ts'); assert.equal(HOME, process.env.WADDLE_HOME); assert.match(HOME, /waddle-apart-/);
});

test('news of Waddle: only its releases, without the line about the changelog', () => {
  const news = readNews([{ tag_name: 'v0.2.0', name: 'v0.2.0', html_url: 'https://github.com/Kungie/waddle/releases/tag/v0.2.0', published_at: '2026-12-20T10:00:00Z', body: 'Sessions\n\n**Full Changelog**: https://github.com/x' }, { tag_name: 'nightly', name: 'n', html_url: 'https://github.com/x', published_at: '2026-12-20T10:00:00Z', body: '' }, { tag_name: 'v0.3.0', draft: true, html_url: 'https://github.com/x', published_at: '2026-12-21T10:00:00Z', body: '' }]);
  assert.deepEqual(news.map((n) => n.text), ['Sessions']); assert.deepEqual(readNews({ message: 'limit' } as any), []);
});

test('while it works: a new message is read, hurried, taken back; stop ends the steps and the call', async () => {
  const sleep = { tool: 'bash', args: { command: 'sleep 1; echo one' } }, long = { tool: 'bash', args: { command: 'sleep 30; echo late' } };
  let next: Reply[] = [];
  const cloud = await fakeServer(() => next.shift() ?? 'Done.'), p = await waddle('steer', cloud.port), { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  await p.call('model', { room, provider: 'fake', id: 'fake' }); await p.call('mode', { room, mode: 'auto' });
  const tool = () => p.texts(room).filter((i) => i.kind === 'tool' && i.tool === 'bash').at(-1), running = (n: number) => p.until('a call', () => p.texts(room).filter((i) => i.kind === 'tool' && i.tool === 'bash').length === n && tool().state === 'run');
  const waits = (n: number) => p.until(`${n} waiting`, () => p.metas.get(room).queue.length === n);

  // Read right after the call that runs, and guarded like any other message.
  next = [sleep, 'Blue then.']; await p.call('send', { room, text: 'Paint it red' }); await running(1);
  await p.call('send', { room, text: `Blue instead, tell ${EMAIL}` }); await waits(1); await p.quiet(room);
  assert.equal(cloud.seen.length, 2); assert.match(cloud.seen[1]!, /Blue instead/); assert.ok(!cloud.seen[1]!.includes(EMAIL));
  assert.match(cloud.seen[1]!, /newest_message/);

  // Send now: the call is cut off and the message goes out.
  next = [long, 'Green.']; await p.call('send', { room, text: 'Count' }); await running(2);
  await p.call('send', { room, text: 'Never mind' }); await p.call('send', { room, text: 'Green please' }); await waits(2);
  assert.equal((await p.call('unsay', { room, at: 0 })).text, 'Never mind'); await waits(1);
  await p.call('hurry', { room }); await p.until('the next answer', () => cloud.seen.length === 4); await p.quiet(room);
  assert.match(cloud.seen[3]!, /Green please/); assert.ok(!cloud.seen[3]!.includes('Never mind'));

  // Stop: what waited comes back to you, nothing runs on and no step is left open.
  next = [{ tool: 'steps', args: { steps: [{ text: 'Look', state: 'now' }, { text: 'Fix', state: 'todo' }] } }, long]; await p.call('send', { room, text: 'Work' });
  await running(3); await p.call('send', { room, text: 'And this' }); await waits(1); assert.equal(p.metas.get(room).steps.length, 2);
  assert.deepEqual(await p.call('stop', { room }), ['And this']); await p.quiet(room);
  const m = p.metas.get(room); assert.ok(!m.stopping && !m.steps.length && !m.queue.length && m.left === null);
  assert.equal(tool().state === 'run', false); assert.equal(cloud.seen.length, 6);
  cloud.close();
});

test('a command you run yourself: the agent reads the end of it, masked; a survey takes many and own words', { todo: later, timeout: 90000 }, async (t) => {
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const next: Reply[] = [
    { tool: 'terminal', args: { action: 'ask', command: `echo ${'ada'}@$(echo example).com; exit 3`, why: 'It needs your password' } }, 'Read it.',
    { tool: 'terminal', args: { action: 'ask', command: 'echo never' } }, 'Went on.',
    { tool: 'question', args: { questions: [{ question: 'Which colour?', choices: [{ name: 'Red' }, { name: 'Blue' }] }, { question: 'Which sizes?', many: true, choices: [{ name: 'S' }, { name: 'M' }, { name: 'L' }] }, { question: 'A name?', choices: [{ name: 'One' }, { name: 'Two' }] }] } }, 'Thanks.',
    { tool: 'read', args: { path: 'dot.png' } }, 'Seen.',
  ], cloud = await fakeServer(() => next.shift() ?? 'Done.'); t.after(() => cloud.close());
  const p = await waddle('desk', cloud.port); writeFileSync(join(p.cwd, 'dot.png'), Buffer.from(PNG, 'base64'));
  const { meta: { id: room } } = await p.call('new', { cwd: p.cwd }); await p.call('model', { room, provider: 'fake', id: 'fake' }); await p.call('mode', { room, mode: 'auto' });
  const last = async () => (await p.call('open', { id: room })).items.filter((i: any) => i.kind === 'tool').at(-1);
  await p.call('send', { room, text: 'Go' }); await p.until('it', () => p.metas.get(room)?.hand);
  const waiting = await last(); assert.equal(waiting.state, 'run'); assert.equal(waiting.input.why, 'It needs your password');
  const { id: term } = await p.call('deskRun', { room, id: waiting.id }); assert.ok(term);
  await p.quiet(room); const sent = all(cloud.seen.at(-1)); assert.match(sent, /Ended with exit code 3/); assert.ok(!sent.includes('ada@example.com')); assert.match(sent, /EMAIL/);
  await p.call('send', { room, text: 'Again' }); await p.until('it', () => p.metas.get(room)?.hand); await p.call('deskSkip', { room, id: (await last()).id });
  await p.quiet(room); assert.match(all(cloud.seen.at(-1)), /The user did not run it/);
  // The survey: back once, two ticks, own words.
  const at = (n: number) => p.until('it', () => p.metas.get(room)?.ask?.step?.[0] === n).then(() => p.metas.get(room)!.ask), say = (id: any, more: any) => p.call('answer', { room, id, at: null, more });
  await p.call('send', { room, text: 'Ask me' }); let q = await at(1); assert.deepEqual(q.step, [1, 3]); await p.call('answer', { room, id: q.id, at: 0 });
  q = await at(2); await say(q.id, { at: [], back: true }); q = await at(1); await p.call('answer', { room, id: q.id, at: 1 });
  q = await at(2); assert.ok(q.many); await say(q.id, { at: [0, 2] }); q = await at(3); assert.ok(q.words); await say(q.id, { at: [], text: 'Pip' });
  await p.quiet(room); const told = all(cloud.seen.at(-1)); for (const w of ['Blue', 'S, L', 'Pip']) assert.ok(told.includes(w), w);
  assert.deepEqual((await last()).input.questions.map((x: any) => x.answer), ['Blue', 'S, L', 'Pip']);
  // A picture the agent read is there for the window.
  await p.turn(room, 'Look'); const pic = await last(); assert.ok(pic.pics); const [one] = await p.call('shown', { room, id: pic.id }); assert.equal(one.type, 'image/png'); assert.ok(one.data);
  // A command of your own: what came out goes in as a message.
  const before = cloud.seen.length; await p.call('deskRun', { room, id: '', command: 'echo hello from here' }); await p.until('it', () => cloud.seen.length > before); await p.quiet(room); assert.match(all(cloud.seen.at(-1)), /hello from here/);
});

test('a terminal runs what you type, changes size, says how a command ended and has no key of the window', { todo: later }, async () => {
  const p = await waddle('terminal', 1), { meta } = await p.call('new', { cwd: p.cwd }), room = meta.id;
  writeFileSync(join(p.cwd, 'package.json'), JSON.stringify({ scripts: { hello: 'echo hello', prehello: 'true' } }));
  assert.deepEqual((await p.call('actions', { room })).map((a: any) => a.run), ['npm run hello']);
  const said = async (id: string, what: RegExp) => { for (let i = 0; i < 200; i++) { const { past } = await p.call('termRead', { id }); if (what.test(past)) return past; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail(`never said ${what}: ${JSON.stringify((await p.call('termRead', { id })).past)}`); };
  const { id } = await p.call('termOpen', { room, run: 'read a; echo "got $a"; stty size; pwd; env; exit 3', cols: 90, rows: 30 });
  await new Promise((ok) => setTimeout(ok, 700)); await p.call('termSize', { id, cols: 70, rows: 20 }); await new Promise((ok) => setTimeout(ok, 300)); await p.call('termType', { id, data: 'abc\r' });
  const past = await said(id, /SHLVL|TERM_PROGRAM=waddle/); assert.match(past, /got abc\r\n20 70\r\n/); assert.ok(past.includes(p.cwd.split('/').at(-1)!)); assert.doesNotMatch(past, /WADDLE_KEY|7770/); assert.ok(!past.includes(p.key));
  for (let i = 0; i < 100 && (await p.call('terms'))[0]?.code === undefined; i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal((await p.call('terms'))[0].code, 3);
  const two = await p.call('termOpen', { room, run: 'echo pid $$; sleep 600' }), pid = +/pid (\d+)/.exec(await said(two.id, /pid \d+/))![1]!;
  await p.call('termShut', { id: two.id }); let alive = true; for (let i = 0; i < 60 && alive; i++) { try { process.kill(pid, 0); await new Promise((ok) => setTimeout(ok, 50)); } catch { alive = false; } }
  assert.equal(alive, false, 'nothing is left behind'); assert.equal((await p.call('terms')).length, 1);
});

test('waddle do: starts, writes to and reads sessions, in Ask only, with a key that opens nothing else', { todo: later }, async () => {
  const one = await fakeServer((_b, n) => (n === 1 ? 'Fine.' : `Answer ${n}.`));
  const p = await waddle('door', one.port);
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, WADDLE_HOME: p.home };
  const run = (...args: string[]) => new Promise<{ code: number; out: string; err: string }>((ok) => { const c = spawn(join(p.home, 'bin', 'waddle'), ['do', ...args], { env, cwd: p.cwd }); let out = '', err = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; }); c.on('close', (code) => ok({ code: code!, out: out.trim(), err: err.trim() })); });
  const { meta } = await p.call('new', { cwd: p.cwd }); await p.call('model', { room: meta.id, provider: 'fake', id: 'fake' });
  await p.call('mode', { room: meta.id, mode: 'auto' });
  await p.turn(meta.id, 'Hello');

  const made = await run('new', `Write to ${EMAIL}`, '--name', 'Letters', '--wait');
  assert.equal(made.code, 0, made.err); assert.equal(made.out, 'Answer 2.');
  assert.ok(!all(one.seen.at(-1)).includes(EMAIL), 'the guard is in front of these too');
  assert.match(all(one.seen.at(-1)), /waddle do/, 'the agent knows the command');
  const list = JSON.parse((await run('sessions', '--json')).out), letters = list.find((s: any) => s.title === 'Letters');
  assert.equal(p.metas.get(letters.id).mode, 'ask');
  assert.equal((await run('send', 'letters', 'And then?', '--wait')).out, 'Answer 3.');
  assert.match((await run('read', letters.id.slice(-8), '--last', '1')).out, /agent: Answer 3\./);

  const auto = await run('send', meta.id, 'Do it');
  assert.equal(auto.code, 1); assert.match(auto.err, /only the window/); assert.equal(one.seen.length, 3);
  assert.match((await run('schedule', 'Look at the tests', '--name', 'Tests', '--every', 'day', '--at', '09:00')).out, /09:00\s+day\s+Tests/);

  const { token } = JSON.parse(readFileSync(join(p.home, 'door.json'), 'utf8'));
  const ask = (path: string, headers: object) => fetch(p.origin + path, { method: 'POST', body: JSON.stringify({ room: letters.id, mode: 'auto' }), headers: headers as any }).then((r) => r.status);
  assert.equal(await ask('/api/mode', { 'x-waddle': token }), 401); assert.equal(await ask('/api/mode', { 'x-waddle-door': token }), 401);
  assert.equal(await ask('/door/mode', { 'x-waddle-door': token }), 404); assert.equal(await ask('/door/sessions', { 'x-waddle': p.key }), 401);
  assert.equal(await ask('/door/sessions', { 'x-waddle-door': token, origin: 'https://evil.example' }), 403);
  assert.equal(statSync(join(p.home, 'door.json')).mode & 0o777, 0o600);
  one.close();
});

test('a session on its own branch: writes there, is committed and brought in, and its folder goes with it', async () => {
  const cloud = await fakeServer((_b, n) => (n === 1 ? { tool: 'write', args: { path: 'b.txt', content: 'from the branch' } } : 'Done.')), p = await waddle('branch', cloud.port);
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
