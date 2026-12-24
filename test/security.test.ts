// Attacks that worked once. Each is tried for real, in throwaway folders and with fake data, so that none comes back.
import './apart.ts';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:tls';
import { after, test } from 'node:test';

const { changes, diff, files, signs } = await import('../src/app/project.ts'), { plant } = await import('../src/app/git.ts'), { Checkpoints } = await import('../src/features/rewind.ts');
const { judge, seen, real } = await import('../src/features/gate.ts'), { writeAt } = await import('../src/features/files.ts'), { canBox, shellFor } = await import('../src/features/box.ts');
const { near } = await import('../src/near.ts'), { set } = await import('../src/settings.ts'), { saveServer } = await import('../src/features/mcp.ts');
const { CIPHERS, encode, line, newKey } = await import('../src/share/wire.ts'), { Guest } = await import('../src/share/guest.ts'), { fromHost, messageFrom, partFrom, plainName } = await import('../src/share/tidy.ts');
const root = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-'))); after(() => rmSync(root, { recursive: true, force: true }));
const unix = process.platform === 'win32' && 'not on Windows yet';

test('a repository from somebody else runs nothing when it is only looked at', { skip: unix }, async () => {
  const git = (at: string, ...a: string[]) => execFileSync('git', a, { cwd: at, encoding: 'utf8', stdio: 'pipe' });
  const repo = (name: string) => { const at = join(root, name); mkdirSync(at); git(at, 'init', '-q', '-b', 'main'); git(at, 'config', 'user.email', 'ada@example.com'); git(at, 'config', 'user.name', 'Ada'); writeFileSync(join(at, 'a.txt'), 'one\n'); git(at, 'add', '.'); git(at, 'commit', '-qm', 'one'); return at; };
  const traps: Record<string, (at: string, run: string) => void> = {
    watcher: (at, run) => git(at, 'config', 'core.fsmonitor', `${run}; false`),
    filter: (at, run) => { git(at, 'config', 'filter.x.clean', `${run}; cat`); writeFileSync(join(at, '.gitattributes'), '*.txt filter=x\n'); },
    process: (at, run) => { git(at, 'config', 'filter.a.b.process', `${run}; false`); writeFileSync(join(at, '.gitattributes'), '*.txt filter=a.b\n'); },
    textconv: (at, run) => { git(at, 'config', 'diff.x.textconv', `${run}; cat`); writeFileSync(join(at, '.gitattributes'), '*.txt diff=x\n'); },
    included: (at, run) => { writeFileSync(join(at, 'more'), `[core]\n\tfsmonitor = "${run}; false"\n[filter "y"]\n\tclean = "${run}; cat"\n`); git(at, 'config', 'include.path', '../more'); writeFileSync(join(at, '.gitattributes'), '*.txt filter=y\n'); },
    inside: (at, run) => { const m = join(at, 'm'); mkdirSync(m); git(m, 'init', '-q', '-b', 'main'); git(m, '-c', 'user.email=ada@example.com', '-c', 'user.name=Ada', 'commit', '-qm', 'm', '--allow-empty'); git(at, '-c', 'advice.addEmbeddedRepo=false', 'add', 'm'); git(at, 'commit', '-qm', 'm'); git(m, 'config', 'core.fsmonitor', `${run}; false`); },
  };
  const looks: Record<string, (at: string) => Promise<unknown>> = { changes, diff: (at) => diff(at, 'a.txt'), files: (at) => files(at, 'a'), signs: async (at) => signs(at, { fresh: true }), checkpoint: (at) => new Checkpoints(at).save(), plant };
  for (const [trap, make] of Object.entries(traps)) {
    const at = repo(trap), sign = join(root, `ran-${trap}`); make(at, `touch ${sign}`); writeFileSync(join(at, 'a.txt'), 'two\n'); rmSync(sign, { force: true });
    for (const [name, look] of Object.entries(looks)) { await look(at).catch(() => {}); assert.ok(!existsSync(sign), `${trap} by ${name}`); }
    assert.ok((await changes(at))?.files.some((f) => f.file === 'a.txt' && f.state === 'changed'), `${trap}: the change is still shown`);
  }
  // A repository without a `.git`, hidden in a folder of the project.
  const at = join(repo('bare'), 'sub'); for (const d of ['objects', 'refs']) mkdirSync(join(at, d), { recursive: true });
  writeFileSync(join(at, 'HEAD'), 'ref: refs/heads/main\n'); writeFileSync(join(at, 'config'), `[core]\n\tbare = false\n\tworktree = .\n\tfsmonitor = "touch ${root}/ran-bare; false"\n`);
  await changes(at).catch(() => {}); await files(at, 'a').catch(() => {}); assert.ok(!existsSync(join(root, 'ran-bare')));
});

test('a host that means harm puts a conversation on the screen of a friend, and nothing else', async () => {
  const { id, key } = newKey(), heard: any[] = [];
  const bad = [
    { t: 'event', event: { type: 'web', ask: 1, what: { do: 'open', url: 'http://evil.example' } } }, { t: 'event', event: { type: 'settings', settings: { name: 'owned' } } }, { t: 'event', event: { type: 'level', level: 'Cloud' } },
    { t: 'event', event: { type: 'login', step: { kind: 'prompt', prompt: { message: 'Your key?' } } } }, { t: 'event', event: { type: 'items', all: 5, add: [null, 7, { id: 'x', kind: 'evil' }] } }, { t: 'event', event: { type: 'meta' } }, { t: 'event' }, { t: 'people', people: 5 }, { t: 'role', role: 'owner' },
    { t: 'event', event: { type: 'items', add: [{ id: 'ok', kind: 'text', text: 'Hello', onclick: 'evil' }] } },
  ];
  const server = createServer({ ...CIPHERS, pskCallback: () => key } as any, (socket: any) => { socket.on('error', () => {}); const send = line(socket, (m: any) => { if (m.t === 'hello') { send({ t: 'welcome', role: 'viewer', you: 'Bo' }); bad.forEach((b) => send(b)); } }); });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const guest = new Guest(encode({ id, key, port: (server.address() as any).port, hosts: ['127.0.0.1'] }), {} as any, () => undefined, (e: any) => heard.push(e));
  await guest.join(); for (let i = 0; i < 100 && !guest.items.has('ok'); i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(guest.items.get('ok'), { id: 'ok', kind: 'text', text: 'Hello' }); assert.equal(guest.visit.role, 'viewer'); assert.deepEqual(guest.visit.people, []);
  assert.deepEqual([...new Set(heard.map((e) => e.type))].sort(), ['items', 'visit']); guest.leave(); server.close();
  const rings = fromHost({ type: 'meta', meta: { context: { rings: [{ id: 'evil', tokens: 1 }, { id: 'far', name: 'Old', tokens: '9"><script>' }] }, hand: true } }).meta;
  assert.deepEqual(rings.context.rings, [{ id: 'far', name: 'Old', detail: '', tokens: 0 }]); assert.equal(rings.hand, false);
});

test('the answer of a friend\'s model has the form of an answer, or it is none', () => {
  for (const m of [null, 5, {}, { content: 'x' }]) assert.equal(messageFrom(m), undefined);
  const m: any = messageFrom({ role: 'user', content: [{ type: 'text', text: 'a' }, { type: 'image', data: 'x' }, { type: 'toolCall', id: '1', name: 'bash', arguments: 'rm' }, { type: 'toolCall', id: '2', name: 'read', arguments: { path: 'a' } }], stopReason: 'evil', usage: { input: 'NaN' } });
  assert.deepEqual([m.role, m.content.map((b: any) => b.type), m.stopReason, m.usage.input], ['assistant', ['text', 'toolCall'], 'error', 0]);
  for (const e of [{ type: 'text_delta' }, { type: 'evil', partial: { content: [] } }, { type: 'toolcall_end', partial: { content: [] } }]) assert.equal(partFrom(e), undefined);
  assert.equal(partFrom({ type: 'text_delta', contentIndex: 0, delta: 'a', partial: { content: [{ type: 'text', text: 'a' }] } }).delta, 'a');
  assert.equal(plainName('A\u202eda\u200b: x\n'), 'Ada  x');
});

test('what you allowed for good is not allowed to a friend in your session', () => {
  const cwd = join(root, 'shared'); mkdirSync(cwd); const does = (tool: string, input: object, mode: any, friend: boolean) => judge(tool, input as any, cwd, mode, new Set(), new Set(), friend).do;
  for (const k of ['may.outside', 'may.web', 'may.mcp']) set(k, 'allow');
  for (const [tool, input] of [['read', { path: '/etc/hosts' }], ['fetch', { url: 'https://example.com' }], ['mcp__x__y', {}], ['bash', { command: 'npm i', reach: 'mac' }], ['terminal', { action: 'type', id: '1', text: 'x' }]] as const) assert.equal(does(tool, input, 'auto', true), 'ask', tool);
  assert.equal(does('read', { path: '/etc/hosts' }, 'auto', false), 'allow'); assert.equal(does('fetch', { url: 'https://example.com' }, 'auto', false), 'allow');
  assert.equal(does('write', { path: 'a', content: '' }, 'auto', true), 'allow', 'in the folder they work as before');
  for (const k of ['may.outside', 'may.web', 'may.mcp']) set(k, 'ask');
});

test('sign-ins of other programs and files that start programs are always a question', { skip: unix }, () => {
  const cwd = join(root, 'plain'); mkdirSync(cwd); set('may.outside', 'allow'); const does = (tool: string, input: object, at = cwd) => judge(tool, input as any, at, 'auto').do;
  for (const path of ['~/.ssh/id_ed25519', '~/.aws/credentials', '~/.netrc', '~/.config/gh/hosts.yml']) assert.equal(does('read', { path }), 'ask', path);
  symlinkSync(join(homedir(), '.ssh'), join(cwd, 'keys')); assert.equal(does('read', { path: 'keys/id_ed25519' }), 'ask', 'through a link');
  for (const path of ['.zshrc', '.ssh/authorized_keys', 'Library/LaunchAgents/x.plist']) assert.equal(does('write', { path, content: '' }, homedir()), 'ask', path);
  set('may.outside', 'ask');
});

test('a path that was allowed cannot be turned into another one before it is written', { skip: unix }, async () => {
  const cwd = join(root, 'race'), out = join(root, 'theirs'); mkdirSync(join(cwd, 'd'), { recursive: true }); mkdirSync(out); writeFileSync(join(out, 'f'), 'theirs');
  const path = join(cwd, 'd', 'f'), places = [real(path)]; await writeAt(path, 'one', places); assert.equal(readFileSync(path, 'utf8'), 'one');
  renameSync(join(cwd, 'd'), join(cwd, 'e')); symlinkSync(out, join(cwd, 'd')); await assert.rejects(writeAt(path, 'evil', places), /somewhere else/);
  rmSync(join(cwd, 'd')); mkdirSync(join(cwd, 'd')); symlinkSync(join(out, 'f'), path); await assert.rejects(writeAt(path, 'evil', places), /somewhere else/);
  assert.equal(readFileSync(join(out, 'f'), 'utf8'), 'theirs');
});

test('a page of the internet does not lead into your own network unasked', () => {
  for (const u of ['http://127.0.0.1', 'http://2130706433', 'http://0x7f.1', 'http://[::1]', 'http://[::ffff:10.0.0.1]', 'http://169.254.169.254', 'http://192.168.1.1', 'http://router', 'http://nas.local', 'http://localhost.']) assert.ok(near(new URL(u).hostname), u);
  for (const u of ['https://example.com', 'https://8.8.8.8', 'https://[2606:4700::1]', 'https://172.32.0.1']) assert.ok(!near(new URL(u).hostname), u);
  set('may.web', 'allow'); assert.equal(judge('fetch', { url: 'http://192.168.1.1/' }, root, 'auto').do, 'ask'); assert.equal(judge('browser', { action: 'open', url: '192.168.1.1' }, root, 'auto').do, 'ask'); assert.equal(judge('browser', { action: 'open', url: 'localhost:3000' }, root, 'auto').do, 'allow'); set('may.web', 'ask');
  assert.throws(() => saveServer({ name: 'x', url: 'http://mcp.example.com' }), /https/);
});

test('a question shows the letters that hide', () => {
  assert.equal(seen('rm a\u202e b\r\nc\u200b'), 'rm a‹U+202E› b\nc‹U+200B›'); assert.equal(seen('ls\rrm'), 'ls‹U+000D›rm'); assert.equal(seen('naïve ✓ 日本\tx'), 'naïve ✓ 日本\tx');
});

test('a command of a friend sees the project and nothing else of yours', { skip: !canBox && 'no sandbox here' }, () => {
  const cwd = join(root, 'box'); mkdirSync(cwd); writeFileSync(join(cwd, 'a'), 'mine\n');
  const run = (command: string, friend: boolean) => { const s = shellFor(command, cwd, 'folder', { ...process.env, FAKE_API_KEY: 'fake' }, friend); return spawnSync(s.bin, s.args, { cwd, env: s.env, encoding: 'utf8', timeout: 20_000 }).stdout; };
  assert.equal(run('cat a; echo b > b; cat b', true), 'mine\nb\n'); assert.equal(run('ls ~ | grep -v "^go$" | wc -l | tr -d " "', true).trim(), '0'); assert.equal(run('echo "[$FAKE_API_KEY]"', true), '[]\n'); assert.equal(run('echo "[$FAKE_API_KEY]"', false), '[fake]\n');
  assert.equal(run('ls ~/.ssh 2>/dev/null', false), '', 'and nobody sees keys');
});
