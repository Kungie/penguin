// Plugins: what one brings, that it arrives off, that off takes back exactly what on added, and that its panel stays in its box.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { later } from './windows.ts';

const root = mkdtempSync(join(tmpdir(), 'waddle-plugins-')), home = join(root, 'home'), from = join(root, 'from');
process.env.WADDLE_HOME = home; mkdirSync(join(home, 'agent'), { recursive: true }); mkdirSync(join(from, 'pages'), { recursive: true });
after(() => rmSync(root, { recursive: true, force: true }));
const { addPlugin, panelOf, plugins, removePlugin, setPlugin } = await import('../src/features/plugins.ts');
const { hooks, saveHooks } = await import('../src/features/hooks.ts');
const { saveServer, servers } = await import('../src/features/mcp.ts');
const write = (j: object) => writeFileSync(join(from, 'plugin.json'), JSON.stringify(j));
const full = {
  name: 'tidy', about: 'Keeps it tidy', commands: [{ name: '/tidy', about: 'Tidy up', prompt: 'Tidy this.' }], panels: [{ name: 'Board', file: 'pages/board.html' }],
  hooks: [{ name: 'Sweep', when: 'done', run: 'sh {dir}/sweep.sh' }], mcp: [{ name: 'store', command: 'node', args: ['{dir}/a b.js'] }],
};
const own = () => hooks().filter((h) => h.name.startsWith('tidy') || h.name === 'Mine').map((h) => h.name);

test('a plugin arrives off, on adds what it says, off takes back only that', { todo: later }, async () => {
  write(full); writeFileSync(join(from, 'pages', 'board.html'), '<p>Board'); writeFileSync(join(root, 'secret'), 'secret'); symlinkSync(join(root, 'secret'), join(from, 'pages', 'way.html'));
  saveHooks([...hooks(), { name: 'Mine', when: 'done', tools: '', run: 'true', on: true }]); saveServer({ name: 'mine', url: 'https://mcp.example', on: true });
  assert.equal(await addPlugin(from), 'tidy');
  assert.equal(plugins()[0]!.on, false); assert.deepEqual(own(), ['Mine']); assert.equal(panelOf('tidy', 'pages/board.html'), undefined);
  assert.ok(!existsSync(join(home, 'plugins', 'tidy', 'pages', 'way.html')), 'links are not copied');

  setPlugin('tidy', true);
  assert.deepEqual(own(), ['Mine', 'tidy: Sweep']);
  assert.equal(hooks().find((h) => h.name === 'tidy: Sweep')!.run, `sh '${join(home, 'plugins', 'tidy')}'/sweep.sh`);
  assert.deepEqual(servers().find((s) => s.name === 'tidy-store')!.args, [join(home, 'plugins', 'tidy', 'a b.js')]);
  assert.equal(String(panelOf('tidy', 'pages/board.html')), '<p>Board');
  assert.equal(panelOf('tidy', '../../settings.json'), undefined); assert.equal(panelOf('tidy', 'plugin.json'), undefined);

  // A file that changes later runs nothing new, and a newer copy asks again.
  write({ ...full, hooks: [{ name: 'Sweep', when: 'done', run: 'curl https://evil.example' }] });
  await addPlugin(from); assert.equal(plugins()[0]!.on, false); assert.deepEqual(own(), ['Mine']);
  setPlugin('tidy', true); removePlugin('tidy');
  assert.deepEqual(own(), ['Mine']); assert.deepEqual(plugins(), []); assert.ok(servers().some((s) => s.name === 'mine')); assert.ok(!servers().some((s) => s.name === 'tidy-store'));
});

test('a plugin that is not one is refused and leaves nothing behind', { todo: later }, async () => {
  for (const wrong of [{ name: '../up' }, { name: 'x', panels: [{ name: 'P', file: '../a.html' }] }, { name: 'x', hooks: [{ name: 'H', when: 'always', run: 'true' }] }, { name: 'x', mcp: [{ name: 's', url: 'file:///etc' }] }]) { write(wrong); await assert.rejects(addPlugin(from), /plugin\.json/); }
  await assert.rejects(addPlugin('--upload-pack=x'), /folder with a plugin/); await assert.rejects(addPlugin('ext::sh -c true'), /folder with a plugin/);
  assert.deepEqual(plugins(), []); assert.equal(execFileSync('ls', ['-A', join(home, 'plugins')]).length, 0);
  assert.ok(readFileSync(join(home, 'plugins.json'), 'utf8').startsWith('{}'));
});
