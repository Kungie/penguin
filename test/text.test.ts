import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: the window's code is plain JavaScript.
import { blocks } from '../src/app/web/blocks.js';

const read = (text: string) => blocks(text.split('\n'));

test('an answer with code inside a numbered list stays one list', () => {
  const [list, ...rest] = read(['1. Take the car.', '2. I could not check that paper.', '3. Wide water shines.', '', 'The sun comes up.', 'Small fish turn.', '', '4. ```python', 'def merge(list):', '    out = []', '', '    return out', '```', '', 'Output: `[[1, 5]]`', '', '5. 17 × 23 = **391**'].join('\n'));
  assert.equal(rest.length, 0); assert.equal(list.items.length, 5);
  assert.deepEqual(list.items[2].kids.map((k: any) => k.type), ['text', 'text']);
  assert.deepEqual(list.items[3].kids[0], { type: 'code', lang: 'python', text: 'def merge(list):\n    out = []\n\n    return out' });
  assert.deepEqual(list.items[3].kids[1].lines, ['Output: `[[1, 5]]`']);
});
test('lists nest by their indent, with two, three or four spaces', () => {
  for (const pad of ['  ', '   ', '    ']) {
    const [list, ...rest] = read(`1. One\n${pad}- a\n${pad}  - deep\n${pad}- b\n2. Two`);
    assert.equal(rest.length, 0); assert.equal(list.items.length, 2);
    const inner = list.items[0].kids[1]; assert.equal(inner.items.length, 2); assert.equal(inner.items[0].kids[1].items.length, 1);
  }
  const [flat] = read('1. One\n- a\n- b\n2. Two'); assert.equal(flat.items.length, 2); assert.equal(flat.items[0].kids[1].items.length, 2);
});
test('code in an item loses the indent of the item only', () => {
  const [list] = read('- Run\n  ```sh\n  if x; then\n    y\n  fi\n  ```\n- Done');
  assert.equal(list.items[0].kids[1].text, 'if x; then\n  y\nfi'); assert.equal(list.items.length, 2);
});
test('what is no list ends it, and half an answer never breaks', () => {
  assert.deepEqual(read('1. a\n2. b\n\nAfter.\n\n1. c').map((b: any) => b.type), ['list', 'text', 'list']);
  assert.deepEqual(read('1. a\n\n## Next\n\n2. b').map((b: any) => b.type), ['list', 'head', 'list']);
  assert.deepEqual(read('Text\n| a | b |\n|---|--:|\n| 1 | 2 |').map((b: any) => b.type), ['text', 'table']);
  const long = '1. a\n   ```js\n   x\n   ```\n- [x] b\n> q\n\n| a |\n|--|\n~~~\nx';
  for (let n = 0; n <= long.length; n++) assert.ok(Array.isArray(read(long.slice(0, n))));
});
