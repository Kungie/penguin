// The first name of the app was Penguin. What was made under it has to keep working.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { named } from '../src/home.ts';
import { decode, encode } from '../src/share/wire.ts';

test('a folder with the old name is kept, a new one gets the new name', () => {
  const at = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-home-')));
  try {
    assert.equal(named(at), join(at, '.waddle'));
    mkdirSync(join(at, '.penguin')); assert.equal(named(at), join(at, '.penguin'));
    mkdirSync(join(at, '.waddle')); assert.equal(named(at), join(at, '.waddle'));
  } finally { rmSync(at, { recursive: true }); }
});

test('an invite with the old word still opens', () => {
  const code = encode({ id: 'a'.repeat(16), key: Buffer.alloc(32, 7).toString('base64url'), port: 4711, hosts: ['127.0.0.1'] } as any);
  assert.match(code, /^waddle:/); assert.deepEqual(decode(code.replace('waddle:', 'penguin:')), decode(code));
});
