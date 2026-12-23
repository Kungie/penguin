// Commit, push and a branch of its own, on repositories made here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { later } from './windows.ts';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-git-'))); process.env.WADDLE_HOME = join(root, 'home', '.waddle'); mkdirSync(process.env.WADDLE_HOME, { recursive: true });
Object.assign(process.env, { GIT_AUTHOR_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_COMMITTER_NAME: 'Ada', GIT_COMMITTER_EMAIL: 'ada@example.com', GIT_CONFIG_GLOBAL: '/dev/null' });
after(() => rmSync(root, { recursive: true, force: true }));
const { bring, commit, fell, plant, push, trees } = await import('../src/app/git.ts');
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const repo = (name: string) => { const d = join(root, name); mkdirSync(join(d, 'app'), { recursive: true }); git(d, 'init', '-b', 'main'); writeFileSync(join(d, 'app', 'a.txt'), 'one\n'); return d; };

test('a commit takes everything, but asks first when a key is in it, and leaves your index alone', async () => {
  const d = repo('atlas');
  await assert.rejects(plant(d), /first commit/);
  assert.match((await commit(d, 'First', {})).done!, /^[0-9a-f]{7,}$/);
  writeFileSync(join(d, 'new.env'), 'API_KEY="sk-test-abcdefghijklmnop1234"\n'); writeFileSync(join(d, 'app', 'a.txt'), 'two\n');
  assert.deepEqual(await commit(d, 'Second', {}), { keys: 1 });
  assert.equal(git(d, 'rev-list', '--count', 'HEAD'), '1'); assert.equal(git(d, 'diff', '--cached', '--name-only'), '');
  await assert.rejects(commit(d, ' ', { sure: true }), /message/);
  await assert.rejects(commit(d, 'Second', { sure: true, push: true }), /Committed, not pushed.*nowhere/);
  assert.equal(git(d, 'log', '-1', '--format=%s'), 'Second');
  git(root, 'init', '--bare', 'remote.git'); git(d, 'remote', 'add', 'origin', join(root, 'remote.git'));
  await push(d); assert.equal(git(join(root, 'remote.git'), 'rev-parse', 'main'), git(d, 'rev-parse', 'HEAD'));
});

test('a branch of its own: nothing shows in the project until it is brought in, and nothing uncommitted is lost', { todo: later }, async () => {
  const d = repo('harbor'); await commit(d, 'First', {});
  const one = await plant(join(d, 'app')), two = await plant(one);
  assert.equal(one, join(root, 'home', '.trees', 'harbor', '1', 'app')); assert.deepEqual(trees()[two], { parent: join(d, 'app'), branch: 'waddle/2', root: join(root, 'home', '.trees', 'harbor', '2') });
  writeFileSync(join(one, 'a.txt'), 'mine\n'); writeFileSync(join(two, 'a.txt'), 'other\n');
  assert.equal(readFileSync(join(d, 'app', 'a.txt'), 'utf8'), 'one\n');
  await assert.rejects(bring(one), /Commit/); assert.equal(await fell(one), false); assert.ok(existsSync(one));
  await commit(one, 'Mine', {}); await commit(two, 'Other', {});
  assert.equal(await bring(one), 'main'); assert.equal(readFileSync(join(d, 'app', 'a.txt'), 'utf8'), 'mine\n');
  await assert.rejects(bring(two), /does not fit main/); assert.equal(git(d, 'status', '--porcelain'), '', 'a merge that does not fit leaves nothing behind');
  assert.equal(await fell(one), true); assert.equal(await fell(two), true); assert.ok(!existsSync(one) && !existsSync(two)); assert.deepEqual(trees(), {});
  assert.equal(git(d, 'branch', '--format=%(refname:short)'), 'main\nwaddle/2', 'commits that are nowhere else keep their branch');
});
