import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('agents grow with work, slower and slower, up to level 50, and only numbers are kept', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'waddle-levels-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  process.env.WADDLE_HOME = home;
  const { earn, goodLevel, levelAt, levelOf, levels, onLevel, worth } = await import('../src/levels.ts');
  assert.equal(levelAt(0), 1); assert.equal(levelAt(31), 1); assert.equal(levelAt(32), 2); assert.equal(levelAt(1e9), 50);
  const ups: number[] = []; onLevel.add((_bird, up) => { if (up) ups.push(up); });
  assert.ok(worth(1e6) === 50 && worth(0) === 10 && worth(1e6, false) < worth(1e6));
  earn('gentoo', 20); assert.equal(levelOf('gentoo'), 1);
  earn('gentoo', 20); assert.equal(levelOf('gentoo'), 2); assert.deepEqual(ups, [2]);
  earn('gentoo', 1e9); assert.deepEqual(levels().gentoo, { level: 50, tasks: 3, at: 0, next: 0 });
  assert.equal(levelOf('little'), 1);
  assert.match(readFileSync(join(home, 'levels.json'), 'utf8'), /^\{("[a-z]+":\{"xp":\d+,"tasks":\d+\},?)+\}$/);
  for (const bad of [0, 51, 2.5, '7', null, undefined, NaN]) assert.equal(goodLevel(bad), 0);
});
