// Sessions on another machine, over a real SSH server that only this test can reach. "There" is a second home on this computer.
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import './apart.ts';
import { argsFor, goodHost, known, why } from '../src/far/ssh.ts';
import { splitFar } from '../src/far/machine.ts';
import { fakeServer, models } from './fake-server.ts';

const SSHD = '/usr/sbin/sshd', skip = !existsSync(SSHD) && 'no SSH server here', EMAIL = 'alice.kaya@example.com';
const root = realpathSync(mkdtempSync('/tmp/wf-')), children: ChildProcess[] = [], pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const there = join(root, 'there'), place = join(there, '.waddle-there'), pid = () => { try { return JSON.parse(readFileSync(join(place, 'there.json'), 'utf8')).pid as number; } catch { return 0; } };
const lives = (p: number) => { try { process.kill(p, 0); return true; } catch { return false; } };
after(async () => { const p = pid(); children.forEach((c) => c.kill('SIGKILL')); if (p) try { process.kill(p, 'SIGKILL'); } catch { /* gone */ } await pause(200); rmSync(root, { recursive: true, force: true, maxRetries: 5 }); });
const free = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as any; s.close(() => ok(port)); }); });

async function sshd() {
  const at = (n: string) => join(root, n), port = await free(); mkdirSync(there);
  for (const k of ['host', 'mine', 'other']) execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', at(k)]);
  writeFileSync(at('keys'), readFileSync(at('mine.pub')));
  // "There" has its own home, and nothing of this test's environment.
  writeFileSync(at('force'), `#!/bin/sh\nexport HOME='${there}' SHELL=/bin/sh PATH='${process.env.PATH}' WADDLE_IDLE=4000\nunset WADDLE_HOME\ncd "$HOME"\nexec /bin/sh -c "$SSH_ORIGINAL_COMMAND"\n`, { mode: 0o755 });
  writeFileSync(at('sshd'), [`ListenAddress 127.0.0.1`, `Port ${port}`, `HostKey ${at('host')}`, `AuthorizedKeysFile ${at('keys')}`, `PidFile none`, 'UsePAM no', 'PasswordAuthentication no', 'KbdInteractiveAuthentication no', 'StrictModes no', `ForceCommand ${at('force')}`, ''].join('\n'));
  const child = spawn(SSHD, ['-D', '-e', '-f', at('sshd')], { stdio: ['ignore', 'ignore', 'pipe'] }); children.push(child);
  await new Promise<void>((ok, no) => { let s = ''; child.stderr!.on('data', (d) => { s += d; if (/listening/.test(s)) ok(); }); child.on('exit', () => no(new Error(s))); });
  writeFileSync(at('hosts'), `[127.0.0.1]:${port} ${readFileSync(at('host.pub'), 'utf8')}`); writeFileSync(at('none'), '');
  const one = (name: string, key: string, hosts: string) => `Host ${name}\n  HostName 127.0.0.1\n  Port ${port}\n  IdentityFile ${at(key)}\n  IdentitiesOnly yes\n  UserKnownHostsFile ${at(hosts)}\n  GlobalKnownHostsFile /dev/null\n`;
  writeFileSync(at('config'), one('box', 'mine', 'hosts') + one('stranger', 'mine', 'none') + one('locked', 'other', 'hosts') + 'Host *\n  IdentityAgent none\n');
  return at('config');
}

async function app(config: string) {
  const home = join(root, 'here'); mkdirSync(join(home, 'agent'), { recursive: true });
  const child = spawn(process.execPath, [fileURLToPath(new URL('../bin/waddle-app.mjs', import.meta.url))], { env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, WADDLE_HOME: home, WADDLE_SSH: config }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.push(child); let err = ''; child.stderr!.on('data', (d) => { err += d; });
  const url = await new Promise<string>((ok, no) => { let s = ''; child.stdout!.on('data', (d) => { s += d; const m = /waddle (\S+)\n/.exec(s); if (m) ok(m[1]!); }); child.on('exit', () => no(new Error(err))); }), [origin, key] = url.split('/#') as [string, string];
  const call = async (what: string, body: object = {}) => { const r = await fetch(`${origin}/api/${what}`, { method: 'POST', headers: { 'x-waddle': key }, body: JSON.stringify(body) }), v: any = await r.json(); if (!r.ok) throw new Error(v.error); return v; };
  const events: any[] = [], metas = new Map<string, any>(), items = new Map<string, any>(); let machines: any[] = [];
  void (async () => { let rest = ''; const d = new TextDecoder(); try { for await (const part of (await fetch(`${origin}/api/events`, { headers: { 'x-waddle': key } })).body as any) { rest += d.decode(part, { stream: true }); const lines = rest.split('\n'); rest = lines.pop()!; for (const l of lines) if (l) { const e = JSON.parse(l); events.push(e); if (e.type === 'machines') machines = e.machines; if (e.type === 'meta') metas.set(e.room, e.meta); if (e.type === 'items') for (const i of [...(e.all ?? []), ...(e.add ?? [])]) items.set(i.id, i); if (e.type === 'far') for (const r of e.rooms) { metas.set(r.meta.id, r.meta); for (const i of r.items) items.set(i.id, i); } } } } catch { /* it ended */ } })();
  const until = async (what: string, ok: () => any, tries = 500) => { for (let i = 0; i < tries; i++) { const v = await ok(); if (v) return v; await pause(50); } throw new Error(`waited for ${what}. ${JSON.stringify(machines.map((m) => [m.host, m.state, m.step, m.text]))} ${err}`); };
  return { home, call, events, metas, items, until, state: (h: string) => machines.find((m) => m.host === h), end: async () => { child.kill(); await new Promise((ok) => child.once('exit', ok)); } };
}

test('a machine is a name, never an option for ssh, and patterns are no machines', () => {
  for (const good of ['box', 'ada@box', 'ada@10.0.0.4:2222', 'a.b-c_d']) assert.ok(goodHost(good), good);
  for (const bad of ['-oProxyCommand=touch x', 'ada@-x', 'a b', 'box;ls', '$(ls)', '', 'box\n', 'ada@box/x', 'box:123456']) assert.ok(!goodHost(bad), bad);
  assert.throws(() => argsFor('-oProxyCommand=x')); assert.equal(argsFor('ada@box:22').at(-1), 'ssh://ada@box:22');
  const file = join(root, 'cfg'); writeFileSync(join(root, 'more'), 'Host deep\n'); writeFileSync(file, `Host one two\n  HostName x\nHost *\nHost web-* !no\nhost=three\nInclude ${join(root, 'more')}\n`);
  assert.deepEqual(known(file), ['one', 'two', 'three', 'deep']);
  assert.deepEqual(splitFar('ssh://ada@box:22/home/ada/a b'), { host: 'ada@box:22', path: '/home/ada/a b' }); assert.equal(splitFar('/home/ada'), null);
  assert.equal(why('box', 'Permission denied (publickey).').final, true); assert.equal(why('box', 'Connection timed out').final, false);
});

test('a session on another machine: set up over SSH, masked there, and it goes on when this side is gone', { skip, timeout: 170_000 }, async () => {
  let slow = false; const cloud = await fakeServer((body) => { const text = JSON.stringify(body.messages.at(-1)); return /take long/.test(text) ? { tool: 'bash', args: { command: 'sleep 5; echo finished > late.txt' } } : slow ? 'It is written.' : 'Hello from there'; });
  const config = await sshd(), project = join(there, 'harbor'); mkdirSync(join(place, 'data', 'agent'), { recursive: true }); mkdirSync(project); writeFileSync(join(project, 'readme.md'), 'far away');
  writeFileSync(join(place, 'data', 'agent', 'models.json'), models(cloud.port));
  let a = await app(config); assert.deepEqual((await a.call('machines')).known, ['box', 'stranger', 'locked']);

  // A key nobody checked and a key that is not taken: said once, and not tried again and again.
  for (const [host, says] of [['stranger', /check its key/], ['locked', /did not take your key/]] as const) { await a.call('machineAdd', { host }); await a.until(`${host} to be refused`, () => a.state(host)?.state === 'refused'); assert.match(a.state(host).text, says); await a.call('machineDrop', { host }); }

  await a.call('level', { level: 'Mask' }); await a.call('set', { key: 'may.edit', value: 'allow' });
  await a.call('machineAdd', { host: 'box' }); await a.until('the machine', () => a.state('box')?.state === 'here');
  assert.equal(statSync(place).mode & 0o77, 0); assert.equal(statSync(join(place, 'sock')).mode & 0o77, 0);
  const here = await a.call('here', { host: 'box' }); assert.equal(here.path, there); assert.deepEqual(here.dirs, ['harbor']);
  const cwd = `ssh://box${project}`; assert.deepEqual(await a.call('project', { cwd, on: true }), [cwd]);
  const { meta } = await a.call('new', { cwd }), room = meta.id; assert.equal(meta.host, 'box'); assert.equal(meta.cwd, cwd);
  await a.call('model', { room, provider: 'fake', id: 'fake' });

  // What leaves that machine went through the guard there.
  const mine = join(root, 'mine.txt'); writeFileSync(mine, 'from this side');
  await a.call('send', { room, text: `Write to ${EMAIL}`, files: [mine, `${cwd}/readme.md`] }); await a.until('the answer', () => [...a.items.values()].some((i) => /Hello from there/.test(i.text ?? '')) && !a.metas.get(room).busy);
  assert.equal(cloud.seen.length, 1); assert.ok(!cloud.seen[0]!.includes(EMAIL)); assert.match(cloud.seen[0]!, /⟦EMAIL·1⟧/);
  assert.match(cloud.seen[0]!, /\.waddle-there\/data\/attached/); assert.ok(!cloud.seen[0]!.includes(mine)); assert.ok(cloud.seen[0]!.includes(`${project}/readme.md`));

  // The panels show that machine, and what only works here says so.
  assert.deepEqual((await a.call('tree', { dir: cwd })).map((f: any) => f.path), [`${cwd}/.waddle`, `${cwd}/readme.md`].filter((f) => !f.endsWith('.waddle') || existsSync(join(project, '.waddle'))));
  assert.equal((await a.call('peek', { path: `${cwd}/readme.md` })).text, 'far away'); await assert.rejects(a.call('peek', { path: `ssh://box${place}/there.json` }).then((f: any) => { if (f) throw new Error('shown'); }));
  await assert.rejects(a.call('invite', { room, role: 'viewer' }), /on this Mac/); await assert.rejects(a.call('reveal', { path: `${cwd}/readme.md` }), /another machine/);
  assert.ok((await a.call('sessions')).some((s: any) => s.id === room && s.host === 'box')); assert.ok((await a.call('search', { q: 'write' })).some((s: any) => s.id === room));
  await a.call('termOpen', { room, run: 'pwd' }); const term = await a.until('the terminal', async () => (await a.call('terms')).find((t: any) => t.code === 0)); assert.ok((await a.call('termRead', { id: term.id })).past.includes(project));

  // Your level counts there from the moment you choose it.
  await a.call('level', { level: 'Local' }); await a.call('send', { room, text: 'Still there?' }); await a.until('the refusal', () => [...a.items.values()].some((i) => /level is Local/.test(JSON.stringify(i)))); assert.equal(cloud.seen.length, 1);
  await a.call('level', { level: 'Mask' });

  // This Mac goes to sleep: the work does not.
  await a.call('mode', { room, mode: 'auto' }); slow = true; await a.call('send', { room, text: 'This will take long' }); await a.until('the command', () => a.metas.get(room)?.busy && cloud.seen.length === 2);
  if (a.metas.get(room).ask) await a.call('answer', { room, id: a.metas.get(room).ask.id, at: 0 });
  await a.end(); const p = pid(); assert.ok(lives(p)); await a.until('the file', () => existsSync(join(project, 'late.txt'))); await a.until('the last answer', () => cloud.seen.length === 3);

  a = await app(config); await a.until('the machine again', () => a.state('box')?.state === 'here'); const b = await a.call('boot');
  assert.deepEqual(b.projects, [cwd]); assert.ok(b.sessions.some((s: any) => s.id === room)); const whole = await a.call('open', { id: room }); assert.ok(whole.items.some((i: any) => /It is written/.test(i.text ?? '')));

  // It ends when there is nothing left to do, and is started again when you come back.
  await a.end(); await a.until('the end over there', () => !lives(pid() || p) || !pid());
  a = await app(config); await a.until('a new start', () => a.state('box')?.state === 'here'); assert.notEqual(pid(), p);
  assert.deepEqual(await a.call('machineDrop', { host: 'box', all: true }), []); assert.ok(!existsSync(place)); assert.ok(existsSync(join(project, 'late.txt'))); assert.deepEqual((await a.call('boot')).projects, []);
  await a.end(); cloud.close();
});

test('the terminal of another machine: names with quotes stay names, and tmux keeps it running', { skip: process.platform === 'win32' }, async () => {
  const { command } = await import('../src/far/tui.ts'), { execFileSync } = await import('node:child_process'), { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } = await import('node:fs'), { join } = await import('node:path'), { tmpdir } = await import('node:os');
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-'))), odd = "it's $(touch hit) a"; mkdirSync(join(home, odd)); mkdirSync(join(home, 'bin'));
  writeFileSync(join(home, 'bin', 'node'), '#!/bin/sh\necho "$PWD|$WADDLE_ON|$WADDLE_HOME"\n', { mode: 0o755 });
  const go = (folder: string, path = '/usr/bin:/bin') => execFileSync('/bin/sh', ['-c', command('me@box', join(home, 'bin', 'node'), folder)], { env: { HOME: home, SHELL: '/bin/sh', PATH: path }, encoding: 'utf8' }).trim();
  // The build machine may have a real tmux.
  writeFileSync(join(home, '.profile'), 'PATH=/nowhere\n'); const plain = (s: string) => s.split('|');
  assert.deepEqual(plain(go(`~/${odd}`)), [join(home, odd), 'me@box', join(home, '.waddle-there/data')]); assert.equal(plain(go(join(home, odd)))[0], join(home, odd)); assert.equal(plain(go('~'))[0], home);
  // With tmux the same folder always gets the same session.
  writeFileSync(join(home, 'bin', 'tmux'), '#!/bin/sh\necho "$1 $2 $3 $4"; sh -c "$5"\n', { mode: 0o755 }); writeFileSync(join(home, '.profile'), `PATH=${join(home, 'bin')}:$PATH\n`);
  const [first, second] = go(`~/${odd}`).split('\n'); assert.match(first!, /^new-session -A -s waddle-[0-9a-f]{6}$/); assert.equal(second!.split('|')[0], join(home, odd)); rmSync(home, { recursive: true, force: true });
});
