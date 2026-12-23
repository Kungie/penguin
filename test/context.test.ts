// What goes along with a request, and what is left out of it when a session gets long.
import './apart.ts';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fold, reach } from '../src/context/huddle.ts';
import { core, folder, index } from '../src/context/rookery.ts';
import { digest } from '../src/features/together.ts';
import { turnsOf } from '../src/share/host.ts';

const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-'))); after(() => rmSync(cwd, { recursive: true, force: true }));
const note = (name: string, text: string, age = 0) => { mkdirSync(folder(cwd), { recursive: true }); const f = join(folder(cwd), `${name}.md`); writeFileSync(f, text); const at = Date.now() / 1000 - age; utimesSync(f, at, at); };
const call = (id: string, name: string, path: string) => ({ role: 'assistant', content: [{ type: 'toolCall', id, name, arguments: { path } }] }), result = (id: string, name: string, text: string) => ({ role: 'toolResult', toolCallId: id, toolName: name, content: [{ type: 'text', text }] });

test('an old look at a file goes when a newer one follows, other long output keeps its start', () => {
  const long = 'x'.repeat(5000), m: any[] = [{ role: 'user', content: 'go' }, call('1', 'read', 'a.ts'), result('1', 'read', long), call('2', 'read', 'b.ts'), result('2', 'read', long), call('3', 'edit', 'a.ts'), result('3', 'edit', 'ok')], text = (i: number, until: number) => (fold(m, until)[i] as any).content[0].text as string;
  assert.match(text(2, 7), /older look/); assert.match(text(4, 7), /^x{400}\n\[… 4600 characters folded/); assert.equal(text(2, 1), long); assert.equal(text(6, 7), 'ok');
});

test('one long turn is folded as well, in steps, and never its newest results', () => {
  const many = (n: number) => [{ role: 'user' }, ...Array.from({ length: n }, () => [{ role: 'assistant' }, { role: 'toolResult' }]).flat()], left = (n: number) => { const m = many(n); return m.slice(reach(m, 0)).filter((x) => x.role === 'toolResult').length; };
  assert.equal(left(20), 20); assert.equal(left(35), 35); assert.equal(left(36), 24); assert.equal(left(47), 35); assert.equal(left(48), 24);
});

test('notes: a line each, what fits the task first, one old session, and it says when there is more', () => {
  note('Login limit', '---\ndate: x\n---\n\n# Login\n\nFive wrong PINs lock an account. More here.', 90_000); note('Colors', 'Only grey.', 10); for (let i = 0; i < 5; i++) note(`Session 2026-01-0${i + 1} 10.00`, 'Long ago', 1000 + i);
  const all = index(cwd, 'Change the LOGIN limit please').split('\n'); assert.equal(all[0], '- Login limit: Five wrong PINs lock an account'); assert.equal(all.filter((l) => /Session/.test(l)).length, 1); assert.match(all.at(-1)!, /^4 more/);
  assert.equal(index(cwd).split('\n')[0], '- Colors: Only grey'); for (let i = 0; i < 60; i++) note(`Note ${i}`, 'y'.repeat(200)); assert.ok(index(cwd).length < 1800);
  note('core', 'short'); assert.equal(core(cwd), 'short'); note('core', `${'line of rules\n'.repeat(600)}`); assert.match(core(cwd), /more characters are in core\.md/); assert.ok(core(cwd).length < 6200);
});

test('what others did is told in a few lines', () => {
  const items: any[] = Array.from({ length: 40 }, (_, i) => [{ id: `${i}`, kind: 'you', text: `Task ${i} ${'w'.repeat(400)}`, at: i }, { id: `t${i}`, kind: 'tool', tool: 'edit', on: `f${i}.ts`, state: 'ok' }, { id: `b${i}`, kind: 'tool', tool: 'edit', on: 'bad.ts', state: 'error' }, { id: `a${i}`, kind: 'text', text: 'Done. '.repeat(200) }]).flat();
  const turns = turnsOf(items, 'Ada'); assert.equal(turns.length, 40); assert.deepEqual(turns[3]!.files, ['f3.ts']);
  const text = digest(turns); assert.ok(text.length <= 2500); assert.match(text, /^Ada changed f0\.ts, f1\.ts, f2\.ts and 37 more\n/); assert.match(text, /Task 39/); assert.ok(!/Task 5 /.test(text));
});
