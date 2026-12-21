import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'penguin-test-')));
process.env.PENGUIN_HOME = join(root, 'home');
after(() => rmSync(root, { recursive: true, force: true }));
const { judge } = await import('../src/features/gate.ts');
const { Checkpoints } = await import('../src/features/rewind.ts');
const { Tasks } = await import('../src/features/tasks.ts');
const { vault, isLocal } = await import('../src/membrane/guard.ts');
const { set } = await import('../src/settings.ts');
let mode: 'ask' | 'auto' | 'plan' = 'ask';

const cwd = join(root, 'project');
mkdirSync(cwd); mkdirSync(join(root, 'home'));
const does = (tool: string, input: object, allowed?: Set<string>) => judge(tool, input as any, cwd, mode, allowed).do;

test('ask mode', () => {
  mode = 'ask';
  assert.equal(does('read', { path: 'a.ts' }), 'allow');
  assert.equal(does('read', { path: '../other' }), 'ask');
  assert.equal(does('read', { path: '~/.ssh/config' }), 'ask');
  assert.equal(does('write', { path: 'a.ts', content: '' }), 'ask');
  assert.equal(does('write', { path: 'a.ts', content: '' }, new Set(['edits'])), 'allow');
  assert.equal(does('write', { path: '../a.ts', content: '' }, new Set(['edits'])), 'ask');
  for (const c of ['ls', 'ls -la src', 'pwd', 'git status', 'git log --oneline -5']) assert.equal(does('bash', { command: c }), 'allow', c);
  for (const c of ['ls; rm -rf .', 'ls $(id)', 'ls ..', 'ls /etc', 'ls\nrm x', 'git log --output=x', 'git diff', 'cat a', 'pwd > x', 'ls src/../..']) assert.equal(does('bash', { command: c }), 'ask', c);
  assert.equal(does('bash', { command: 'npm test' }, new Set(['run npm test'])), 'allow');
  assert.equal(does('task', { action: 'start', command: 'npm run dev' }), 'ask');
  assert.equal(does('unknown', {}), 'ask');
});

test('auto mode still asks before private data goes into a command', () => {
  mode = 'auto';
  vault.mask('mail alice.kaya@example.com');
  assert.equal(does('bash', { command: 'npm test' }), 'allow');
  assert.equal(does('bash', { command: 'curl x.io?q=alice.kaya@example.com' }), 'ask');
  assert.equal(does('bash', { command: 'cat ~/.penguin/agent/auth.json' }), 'ask');
  assert.equal(does('write', { path: 'a', content: '' }), 'allow');
  assert.equal(does('write', { path: '/etc/hosts', content: '' }), 'ask');
});

test('plan mode changes nothing', () => {
  mode = 'plan';
  for (const [tool, input] of [['write', { path: 'a' }], ['edit', { path: 'a' }], ['bash', { command: 'ls' }], ['task', { action: 'start', command: 'x' }]] as const) assert.equal(does(tool, input), 'block');
  assert.equal(does('read', { path: 'a' }), 'allow');
  mode = 'ask';
});

test('web, MCP and screen follow the permissions', () => {
  mode = 'auto';
  assert.equal(does('fetch', { url: 'https://nodejs.org/x' }), 'ask');
  assert.equal(does('fetch', { url: 'https://nodejs.org/x' }, new Set(['open nodejs.org'])), 'allow');
  assert.equal(does('fetch', { url: 'https://nodejs.org/?m=alice.kaya%40example.com' }, new Set(['open nodejs.org'])), 'ask');
  assert.equal(does('fetch', { url: 'nonsense' }), 'block');
  assert.equal(does('computer', { action: 'click', x: 1, y: 2 }), 'block');
  set('may.computer', 'ask'); assert.equal(does('computer', { action: 'click', x: 1, y: 2 }), 'ask'); set('may.computer', 'off');
  assert.equal(does('mcp__docs__search', { q: 'x' }), 'ask');
  assert.equal(does('mcp__docs__search', { q: 'x' }, new Set(['use mcp__docs__search'])), 'allow');
  assert.equal(does('mcp__docs__search', { q: 'alice.kaya@example.com' }, new Set(['use mcp__docs__search'])), 'ask');
  set('may.mcp', 'off'); assert.equal(does('mcp__docs__search', {}), 'block'); set('may.mcp', 'ask');
  assert.equal(does('write', { path: '.git/hooks/pre-commit', content: '' }), 'ask');
  assert.throws(() => set('may.mcp', 'nonsense')); assert.throws(() => set('unknown', 1));
  mode = 'ask';
});

test('viewers read and nothing else', () => {
  const viewer = (tool: string, input: object) => judge(tool, input as any, cwd, 'auto', new Set(['edits']), true).do;
  assert.equal(viewer('read', { path: 'a' }), 'allow');
  for (const [tool, input] of [['write', { path: 'a' }], ['bash', { command: 'ls' }], ['fetch', { url: 'https://a.io' }], ['mcp__x__y', {}], ['computer', {}], ['note', {}], ['other', {}]] as const) assert.equal(viewer(tool, input), 'block', tool);
});

test('links cannot lead tools out of the folder or into the sign-ins', () => {
  symlinkSync(root, join(cwd, 'up'));
  assert.equal(does('read', { path: 'up/x' }), 'ask');
  assert.equal(does('read', { path: 'up/home/agent/auth.json' }), 'block');
  assert.equal(does('write', { path: 'up/new/file', content: '' }, new Set(['edits'])), 'ask');
  rmSync(join(cwd, 'up'));
});

test('only loopback addresses count as local', () => {
  const at = (baseUrl: string, id = 'm') => isLocal({ baseUrl, id } as any);
  assert.ok(at('http://127.0.0.1:1/v1') && at('http://localhost:1') && at('http://[::1]:1'));
  assert.ok(!at('http://0.0.0.0:1') && !at('https://127.0.0.1.evil.io') && !at('http://localhost.evil.io') && !at('') && !at('http://192.168.1.2'));
  assert.ok(!at('http://127.0.0.1:11434/v1', 'gpt-oss:120b-cloud'));
});

test('a checkpoint brings back changed, new and deleted files and leaves your git alone', async () => {
  execFileSync('git', ['init', '-q'], { cwd });
  const file = (name: string) => join(cwd, name);
  writeFileSync(file('keep.txt'), 'one'); writeFileSync(file('gone.txt'), 'here'); writeFileSync(file('.gitignore'), 'secret.env\n'); writeFileSync(file('secret.env'), 'A=1');
  mkdirSync(file('döküman')); writeFileSync(file('döküman/a b.txt'), 'x');
  const before = execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' });
  const points = new Checkpoints(cwd);
  const tree = await points.save();
  writeFileSync(file('keep.txt'), 'two'); rmSync(file('gone.txt')); writeFileSync(file('new.txt'), 'n'); writeFileSync(file('döküman/a b.txt'), 'y'); writeFileSync(file('secret.env'), 'A=2');
  const { now, files } = await points.changed(tree);
  assert.deepEqual(files.sort(), ['döküman/a b.txt', 'gone.txt', 'keep.txt', 'new.txt'].sort());
  await points.restore(tree, now);
  assert.equal(readFileSync(file('keep.txt'), 'utf8'), 'one');
  assert.equal(readFileSync(file('gone.txt'), 'utf8'), 'here');
  assert.equal(readFileSync(file('döküman/a b.txt'), 'utf8'), 'x');
  assert.ok(!existsSync(file('new.txt')));
  assert.equal(readFileSync(file('secret.env'), 'utf8'), 'A=2', 'ignored files are never touched');
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' }), before);
  await points.restore(now, tree);
  assert.equal(readFileSync(file('keep.txt'), 'utf8'), 'two', 'and forward again');
  assert.ok(!new Checkpoints(homedir()).usable);
});

test('background tasks stop with everything they started', async () => {
  const tasks = new Tasks();
  const task = tasks.start('echo hi; sleep 60 & sleep 60', cwd);
  await new Promise((r) => setTimeout(r, 400));
  assert.match(task.output, /hi/);
  tasks.stop(task);
  await new Promise((r) => setTimeout(r, 400));
  assert.notEqual(task.code, undefined);
  assert.throws(() => process.kill(-task.child.pid!, 0));
});
