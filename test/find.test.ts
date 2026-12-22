import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { lastProvider, look, piece, plain } from '../src/app/find.ts';

const dir = mkdtempSync(join(tmpdir(), 'find-'));
const say = (id: string, role: string, text: string, more = {}) => JSON.stringify({ type: 'message', id, parentId: null, timestamp: '', message: { role, content: [{ type: 'text', text }], timestamp: 1, ...more } });
const save = (name: string, lines: string[]) => { const file = join(dir, `${name}.jsonl`); writeFileSync(file, `${JSON.stringify({ type: 'session', id: name, cwd: '/x' })}\n${lines.join('\n')}\n`); return { id: name, title: name, cwd: '/x', at: 1, file }; };

const one = save('one', [say('a', 'user', 'IŞIK hızını ölçen kodu yaz'), say('b', 'assistant', 'The quick "harbor" crane\nmoves at noon', { provider: 'anthropic', model: 'm' }), say('c', 'toolResult', 'harbor secret output', { toolCallId: 't', toolName: 'read' })]);
const two = save('two', [say('d', 'user', 'harbor one'), say('e', 'user', 'harbor two'), say('f', 'user', 'harbor three'), say('g', 'assistant', 'ok', { provider: 'openai-codex', model: 'm' })]);

test('letters fold one to one, Turkish ones too', () => {
  assert.equal(plain('İIıi ŞÇĞÜÖ é'), 'iiii scguo e');
  for (const t of ['İstanbul ığüşöç', '👩‍💻 a', 'ﬁ']) assert.equal(plain(t).length, t.length);
});

test('a hit names the message and marks the words, in what was written and not in tool output', async () => {
  const [hit, ...rest] = await look('harbor NOON', [one]);
  assert.equal(rest.length, 0); assert.equal(hit!.item, 'b.0'); assert.equal(hit!.mine, false);
  assert.deepEqual(hit!.marks.map(([a, b]) => hit!.text.slice(a, b)), ['harbor', 'noon']);
  assert.equal((await look('isik hizini', [one]))[0]!.item, 'a');
  assert.equal((await look('"harbor"', [one])).length, 1);
  assert.deepEqual(await look('secret', [one]), []);
  assert.deepEqual(await look('a', [one]), []);
});

test('two per session, the latest first, and it stops when told to or when a file is gone', async () => {
  assert.deepEqual((await look('harbor', [two, { ...one, file: join(dir, 'gone') }, one])).map((h) => h.item), ['f', 'e', 'b.0']);
  assert.deepEqual(await look('harbor', [one], () => false), []);
});

test('a piece starts near the word', () => {
  const p = piece(`${'word '.repeat(100)}needle ${'tail '.repeat(100)}`, ['needle'])!;
  assert.ok(p.text.startsWith('… ') && p.text.length < 160); assert.equal(p.text.slice(...p.marks[0]!), 'needle');
});

test('the last provider comes from the end of the file', async () => {
  assert.equal(await lastProvider(one.file), 'anthropic'); assert.equal(await lastProvider(two.file), 'openai-codex'); assert.equal(await lastProvider('/nope'), undefined);
});
