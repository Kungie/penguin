// The Context page: which files it lists, and that it can reach no others.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { later } from './windows.ts';
import { papers, readPaper, removePaper, writePaper } from '../src/app/papers.ts';

test('the files that go along are listed, saved and guarded', { todo: later }, async (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-papers-'))), cwd = join(home, 'work', 'harbor'), agent = join(home, 'agent');
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(cwd, { recursive: true }); mkdirSync(agent); writeFileSync(join(home, 'work', 'CLAUDE.md'), 'Above\n'); writeFileSync(join(cwd, 'AGENTS.md'), 'Here\n'); writeFileSync(join(cwd, 'secret.txt'), 'x');
  const at = (path: string) => papers(cwd, agent).find((p) => p.path === path);
  assert.equal(at(join(home, 'work', 'CLAUDE.md'))?.group, 'Project');
  assert.equal(at(join(cwd, 'AGENTS.md'))?.there, true);

  const mine = join(agent, 'AGENTS.md');
  assert.equal(at(mine)?.there, false);
  assert.deepEqual(readPaper(cwd, agent, mine), { text: '', at: 0 });
  const saved = writePaper(cwd, agent, mine, 'Answer briefly', 0);
  assert.equal(readFileSync(mine, 'utf8'), 'Answer briefly\n');
  assert.equal(statSync(mine).mode & 0o777, 0o600);
  assert.throws(() => writePaper(cwd, agent, mine, '  ', saved), /empty/);
  utimesSync(mine, new Date(), new Date(Date.now() + 5000));
  assert.throws(() => writePaper(cwd, agent, mine, 'Mine wins', saved), /changed meanwhile/);

  for (const path of [join(cwd, 'secret.txt'), '/etc/hosts', join(cwd, '..', '..', 'agent', 'AGENTS.md').replace('/agent/', '/agent/./')]) {
    assert.throws(() => readPaper(cwd, agent, path), /not one of these/);
    assert.throws(() => writePaper(cwd, agent, path, 'x', 0), /not one of these/);
    await assert.rejects(removePaper(cwd, agent, path), /not one of these/);
  }
});
