// Git as you use it: a commit, a push, a pull request, and a folder of its own for a session so that two agents do not write over each other.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { tally, Vault } from '../membrane/detect.ts';
import { HOME } from '../state.ts';
import { changes, run } from './project.ts';

const git = (cwd: string, args: string[], ms?: number, env?: object) => run('git', args, cwd, ms, { GIT_TERMINAL_PROMPT: '0', ...env }).then((s) => s.trim());
const topOf = (cwd: string) => git(cwd, ['rev-parse', '--show-toplevel']).catch(() => { throw new Error('This folder is not a git repository'); });

/** Keys in what a commit would add. Read from a copy of the index, so what you staged stays as it was. */
async function keysIn(top: string) {
  const dir = mkdtempSync(join(tmpdir(), 'penguin-index-')), index = join(dir, 'index');
  try {
    const real = await git(top, ['rev-parse', '--path-format=absolute', '--git-path', 'index']); if (existsSync(real)) copyFileSync(real, index);
    const env = { GIT_INDEX_FILE: index }; await git(top, ['add', '-A'], 60_000, env);
    const added = (await git(top, ['diff', '--cached', '--no-color', '--no-ext-diff', '--no-textconv', '-U0'], 60_000, env)).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1)).join('\n');
    return tally(new Vault().mask(added)).KEY ?? 0;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Everything that changed, in one commit. With a key in it nothing happens until you say you are sure. */
export async function commit(cwd: string, message: string, o: { push?: boolean; sure?: boolean }): Promise<{ keys?: number; done?: string }> {
  message = message.trim().slice(0, 10_000); if (!message) throw new Error('A commit needs a message');
  const top = await topOf(cwd);
  if (!o.sure) { const keys = await keysIn(top); if (keys) return { keys }; }
  await git(top, ['add', '-A'], 60_000); await git(top, ['commit', '-m', message], 180_000);
  if (o.push) await push(top).catch((e) => { throw new Error(`Committed, not pushed. ${e.message}`); });
  return { done: await git(top, ['rev-parse', '--short', 'HEAD']) };
}
/** Never by force. A branch that was not pushed before goes to `origin`, or to the only remote there is. */
export async function push(cwd: string) {
  if (await git(cwd, ['rev-parse', '--abbrev-ref', '@{u}']).catch(() => '')) return git(cwd, ['push'], 180_000);
  const remotes = (await git(cwd, ['remote'])).split('\n').filter(Boolean), to = remotes.includes('origin') ? 'origin' : remotes.length === 1 ? remotes[0]! : ''; if (!to) throw new Error('This repository has nowhere to push to');
  return git(cwd, ['push', '-u', to, 'HEAD'], 180_000);
}
export const lastSubject = (cwd: string) => git(cwd, ['log', '-1', '--format=%s']).catch(() => '');
export async function pull(cwd: string, title: string, body: string) {
  title = title.trim().slice(0, 250); if (!title) throw new Error('A pull request needs a title');
  await push(cwd); return (await run('gh', ['pr', 'create', '--title', title, '--body', body.slice(0, 60_000)], cwd, 60_000)).trim().split('\n').at(-1)!;
}

// Trees: the same project in a folder and on a branch of its own.
const FILE = join(HOME, 'trees.json');
export type Tree = { parent: string; branch: string; root: string };
export const trees = (): Record<string, Tree> => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return {}; } };
const store = (t: Record<string, Tree>) => writeFileSync(FILE, JSON.stringify(t, null, 2), { mode: 0o600 });

export async function plant(cwd: string): Promise<string> {
  const parent = trees()[cwd]?.parent ?? cwd, top = await topOf(parent);
  await git(top, ['rev-parse', '--verify', 'HEAD']).catch(() => { throw new Error('This project needs a first commit'); });
  // Next to Penguin's own folder and not inside it: that one is closed to tools.
  const home = join(dirname(HOME), '.trees', basename(top)); mkdirSync(home, { recursive: true, mode: 0o700 });
  let n = 1; while (existsSync(join(home, String(n))) || await git(top, ['rev-parse', '--verify', '--quiet', `refs/heads/penguin/${n}`]).then(() => true, () => false)) n++;
  const root = join(realpathSync(home), String(n)), branch = `penguin/${n}`;
  await git(top, ['worktree', 'add', '-b', branch, root, 'HEAD'], 120_000);
  const inside = join(root, relative(realpathSync(top), realpathSync(parent))), at = existsSync(inside) ? inside : root;
  store({ ...trees(), [at]: { parent, branch, root } }); return at;
}
/** Takes the folder away if everything in it is committed. The branch goes only when the project already has its commits. */
export async function fell(cwd: string): Promise<boolean> {
  const all = trees(), t = all[cwd]; if (!t) return true;
  if (existsSync(t.root)) { try { await git(t.parent, ['worktree', 'remove', t.root], 60_000); } catch { return false; } await git(t.parent, ['branch', '-d', t.branch]).catch(() => ''); }
  delete all[cwd]; store(all); return true;
}
/** Brings the branch into the project. What does not fit is taken back whole. */
export async function bring(cwd: string): Promise<string> {
  const t = trees()[cwd]; if (!t) throw new Error('This session works in the project itself');
  if ((await changes(cwd))?.files.length) throw new Error('Commit the changes here first');
  const branch = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']), into = await git(t.parent, ['rev-parse', '--abbrev-ref', 'HEAD']);
  try { await git(t.parent, ['merge', '--no-edit', branch], 120_000); } catch (e) {
    const stuck = await git(t.parent, ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']).then(() => true, () => false); if (!stuck) throw e;
    await git(t.parent, ['merge', '--abort']); throw new Error(`It does not fit ${into} on its own. Ask the agent to merge ${into} here first`);
  }
  return into;
}
