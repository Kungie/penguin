// The sandbox, tried with real commands: what stays possible, and every way out that was found.
import './apart.ts';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const { canBox, gitOf, hint, inBox, profile, reachOf, shellFor } = await import('../src/features/box.ts');
const { judge } = await import('../src/features/gate.ts'), { set } = await import('../src/settings.ts'), { HOME } = await import('../src/state.ts');
const root = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-'))), cwd = join(root, "it's a (project)"), other = join(root, 'other');
mkdirSync(cwd); mkdirSync(other); mkdirSync(join(HOME, 'bin'), { recursive: true }); after(() => rmSync(root, { recursive: true, force: true }));
const run = (command: string, o: { at?: string; reach?: any } = {}) => { const at = o.at ?? cwd, s = shellFor(command, at, o.reach ?? 'folder'), r = spawnSync(s.bin, s.args, { cwd: at, env: s.env, encoding: 'utf8', timeout: 20_000 }); return { ok: r.status === 0, out: r.stdout + r.stderr }; };
const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', ...a], { cwd: at, encoding: 'utf8', stdio: 'pipe' });
const skip = (process.platform !== 'darwin' || !canBox) && 'only macOS has this sandbox';

test('the folder and temporary files can be written, nothing else', { skip }, () => {
  assert.deepEqual(run('echo a > a && mkdir -p d/e && mv a d/e/a && cat d/e/a && rm -r d'), { ok: true, out: 'a\n' });
  assert.ok(run('t=$(mktemp "$TMPDIR/x.XXXX") && echo a > $t && cat <<X >/dev/null\nhere\nX').ok);
  for (const c of ['mktemp', 'mktemp -d', 'mktemp -d -t my', 'mktemp -dt my', "sh -c 'mktemp -d'"]) assert.ok(run(`t=$(${c}) && case $t in "$TMPDIR"*) [ -e "$t" ];; *) false;; esac`).ok, c);
  writeFileSync(join(other, 'theirs'), 'theirs'); symlinkSync(other, join(cwd, 'link'));
  for (const c of [`echo x > ${other}/new`, 'echo x > link/new', `ln ${other}/theirs hard && echo x >> hard`, `mv ${other}/theirs .`, `rm ${other}/theirs`, `chmod 777 ${other}`, 'echo x > ~/.waddle-trial', 'echo x > /tmp/waddle-trial', `sh -c 'echo x > ${other}/new'`, `node -e 'fs.writeFileSync("${other}/new", "")'`]) assert.equal(run(c).ok, false, c);
  assert.equal(readFileSync(join(other, 'theirs'), 'utf8'), 'theirs'); assert.ok(!existsSync(join(other, 'new')) && !existsSync(join(homedir(), '.waddle-trial')) && !existsSync('/tmp/waddle-trial'));
});

test('no network but this machine, until it is allowed', { skip }, async () => {
  const s = createServer((_q, r) => r.end('here')); await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const child = shellFor(`curl -s http://127.0.0.1:${(s.address() as any).port}`, cwd, 'folder'), c = spawn(child.bin, child.args, { cwd, env: child.env }); let out = ''; c.stdout.on('data', (d) => { out += d; }); await new Promise((ok) => c.on('close', ok)); s.close(); s.closeAllConnections();
  assert.equal(out, 'here');
  // An address without a name is a way out of its own, and so are names themselves.
  for (const at of ['http://192.0.2.1', 'http://[2001:db8::1]']) assert.match(run(`curl -sS -m 5 '${at}'`).out, /after 0 ms|Couldn't connect|not permitted/, at);
  assert.match(run('curl -sS -m 5 https://example.com').out, /resolve host/);
  assert.match(run(`python3 -c 'import socket; socket.socket(socket.AF_INET, socket.SOCK_DGRAM).sendto(b"x", ("192.0.2.1", 53))'`).out, /not permitted/i);
  assert.match(profile(cwd, 'network', other), /remote ip "\*:\*"/); assert.doesNotMatch(profile(cwd, 'folder', other), /ip "\*|mDNSResponder|SecurityServer/);
});

test('git works, and nothing in it can be made to run later', { skip }, () => {
  const at = join(root, 'repo'); mkdirSync(join(at, 'sub'), { recursive: true }); git(at, 'init', '-q', '-b', 'main'); writeFileSync(join(at, 'f'), '1'); git(at, 'add', '-A'); git(at, 'commit', '-qm', 'one'); const config = readFileSync(join(at, '.git/config'), 'utf8');
  const me = 'git -c user.name=Ada -c user.email=ada@example.com';
  assert.ok(run(`echo 2 > f && ${me} commit -qam two && git switch -qc feature/hooks && git log --oneline`, { at }).ok, run('git status', { at }).out);
  assert.ok(run(`echo 3 > g && git add g && ${me} commit -qm three`, { at: join(at, 'sub') }).ok, 'from a folder further in');
  for (const c of ['echo x > .git/hooks/pre-commit', 'echo x >> .GIT/config', 'git config core.fsmonitor ./evil', 'echo ../evil > .git/commondir', 'mv .git g', 'mkdir -p n/.git', 'mkdir n; mv n .git/modules', 'mv .git/hooks h', 'ln .git/config c && echo x >> c', 'rm -r .git/hooks', 'mkdir .git/worktrees', 'git init -q new']) assert.equal(run(c, { at }).ok, false, c);
  assert.equal(readFileSync(join(at, '.git/config'), 'utf8'), config); assert.ok(!existsSync(join(at, '.git/commondir')));
  // A branch in a folder of its own commits into the main one. A file that only says so opens nothing.
  const tree = join(root, 'tree'); git(at, 'worktree', 'add', '-q', tree); assert.equal(gitOf(tree), join(at, '.git')); assert.ok(run(`echo 4 > h && git add h && ${me} commit -qm four`, { at: tree }).ok);
  assert.equal(run(`echo x > ${at}/.git/hooks/post-commit`, { at: tree }).ok, false); assert.equal(run(`echo x > $(git rev-parse --git-dir)/commondir`, { at: tree }).ok, false);
  const fake = join(root, 'fake'), aim = join(other, '.git', 'worktrees', 'x'); mkdirSync(fake); mkdirSync(aim, { recursive: true }); writeFileSync(join(fake, '.git'), `gitdir: ${aim}\n`); writeFileSync(join(aim, 'gitdir'), `${join(tree, '.git')}\n`);
  assert.equal(gitOf(fake), undefined); assert.equal(run(`echo x > ${other}/.git/x`, { at: fake }).ok, false);
});

test('nothing else acts for a command: apps, jobs, other programs, sign-ins', { skip }, () => {
  writeFileSync(join(HOME, 'settings-trial'), 'secret'); writeFileSync(join(HOME, 'door.json'), 'door'); writeFileSync(join(HOME, 'bin', 'waddle'), 'bin');
  assert.equal(run(`cat '${HOME}/settings-trial'`).ok, false); assert.equal(run(`ls '${HOME}'`).ok, false); assert.equal(run(`echo x > '${HOME}/door.json'`).ok, false);
  assert.equal(run(`cat '${HOME}/door.json' '${HOME}/bin/waddle'`).out, 'doorbin');
  const child = spawn('sleep', ['30']); assert.equal(run(`kill ${child.pid}`).ok, false); assert.equal(child.exitCode, null); child.kill();
  assert.ok(run('sleep 9 & kill $!').ok, 'its own may be stopped');
  assert.equal(run('launchctl submit -l dev.waddle.trial -- /usr/bin/true').ok, false); assert.equal(run('echo "* * * * * true" | crontab -').ok, false);
  assert.equal(run(`osascript -e 'tell application "Finder" to get name of home'`).ok, false); assert.equal(run('/usr/bin/sandbox-exec -p "(version 1)(allow default)" /usr/bin/true').ok, false);
});

test('a program Waddle starts by itself sees the project and nothing of yours', { skip }, () => {
  writeFileSync(join(cwd, 'mine'), 'mine'); const mine = join(homedir(), '.zsh_history'), look = (...a: string[]) => { const s = inBox(cwd, 'look', a[0]!, a.slice(1)), r = spawnSync(s.bin, s.args, { cwd, env: s.env, encoding: 'utf8' }); return r.status === 0 ? r.stdout : null; };
  assert.equal(look('/bin/cat', 'mine'), 'mine'); assert.equal(look('/usr/bin/touch', 'new'), null); assert.equal(look('/bin/ls', homedir()), null); if (existsSync(mine)) assert.equal(look('/usr/bin/head', '-c1', mine), null);
  assert.equal(look('/usr/bin/curl', '-s', '-m', '2', 'http://127.0.0.1:1'), null);
});

test('more than the folder is asked for, in auto mode too', { skip }, () => {
  const does = (input: object, mode: any, allowed?: Set<string>, tool = 'bash') => judge(tool, input, cwd, mode, allowed), run = { command: 'npm install' };
  assert.equal(does(run, 'auto').do, 'allow');
  for (const mode of ['ask', 'auto']) for (const reach of ['network', 'mac']) for (const tool of ['bash', 'task']) assert.equal(does({ ...run, reach, action: 'start' }, mode, new Set(['run npm install']), tool).do, 'ask');
  assert.match((does({ ...run, reach: 'network' }, 'auto') as any).title, /network/); assert.match((does({ ...run, reach: 'mac' }, 'auto') as any).title, /outside the sandbox/);
  assert.equal(does({ ...run, reach: 'network' }, 'auto', new Set(['network npm install'])).do, 'allow'); assert.equal(does({ ...run, reach: 'mac' }, 'auto', new Set(['network npm install'])).do, 'ask');
  assert.equal(reachOf({ reach: 'all' }), 'folder', 'an unknown word opens nothing');
  // Terminals are the user's and have no box.
  assert.equal(does({ action: 'open', command: 'ls' }, 'auto', undefined, 'terminal').do, 'ask'); assert.equal(does({ action: 'type', id: '1', text: 'ls' }, 'auto', undefined, 'terminal').do, 'ask'); assert.equal(does({ action: 'type', id: '1', text: 'ls' }, 'auto', new Set(['type 1']), 'terminal').do, 'allow');
  try {
    set('may.net', 'allow'); assert.equal(does({ ...run, reach: 'network' }, 'auto').do, 'allow'); assert.equal(does({ ...run, reach: 'network' }, 'ask').do, 'ask'); assert.equal(does({ ...run, reach: 'mac' }, 'auto').do, 'ask');
    set('may.net', 'off'); assert.equal(does({ ...run, reach: 'network' }, 'ask').do, 'block');
    set('may.run', 'allow'); assert.equal(does({ ...run, reach: 'mac' }, 'ask').do, 'ask');
    set('box', false); assert.equal(does({ ...run, reach: 'network' }, 'auto').do, 'allow'); assert.doesNotMatch(shellFor('true', cwd, 'folder').bin, /sandbox/);
  } finally { set('may.net', 'ask'); set('may.run', 'ask'); set('box', true); }
  assert.match(hint('x: Operation not permitted', 'folder'), /"network" or "mac"/); assert.equal(hint('1 test failed', 'folder'), ''); assert.equal(hint('EPERM', 'mac'), '');
});

test('on Linux, with bubblewrap: writes only in the folder, no network, no way to the sign-ins or to git hooks', { skip: (process.platform !== 'linux' || !canBox) && 'needs Linux with bubblewrap' }, () => {
  const at = join(root, 'linux'); mkdirSync(at); git(at, 'init', '-q', '-b', 'main'); writeFileSync(join(at, 'f'), '1'); git(at, 'add', '-A'); git(at, 'commit', '-qm', 'one'); writeFileSync(join(HOME, 'secret'), 'sign-in');
  assert.deepEqual(run('echo a > a && cat a && t=$(mktemp) && echo b > $t && cat $t', { at }), { ok: true, out: 'a\nb\n' }); assert.ok(run('git -c user.name=Ada -c user.email=ada@example.com commit -qam two --allow-empty', { at }).ok);
  for (const c of [`echo x > ${other}/linux`, 'echo x > ~/.waddle-trial', 'echo x > .git/hooks/post-commit', 'echo x >> .git/config', `cat ${HOME}/secret`]) assert.ok(!run(c, { at }).ok, c);
  run('echo x > /tmp/waddle-trial', { at }); for (const f of [join(other, 'linux'), join(homedir(), '.waddle-trial'), '/tmp/waddle-trial', join(at, '.git/hooks/post-commit')]) assert.ok(!existsSync(f), f);
  assert.match(run('curl -sS -m 5 http://192.0.2.1 2>&1; ls /sys/class/net 2>/dev/null; true', { at }).out, /unreachable|connect/i); assert.match(shellFor('true', at, 'network').args.join(' '), /^(?!.*--unshare-net)/);
});
