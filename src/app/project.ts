// What the right side shows about a folder: its changes and its pull requests.
import { execFile } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CALM, calmEnv, still } from '../safegit.ts';

export const run = (bin: string, args: string[], cwd: string, ms = 15_000, env: object = {}) => new Promise<string>((ok, no) => execFile(bin, bin === 'git' ? [...CALM, ...args] : args, { cwd, timeout: ms, maxBuffer: 16 << 20, env: { ...process.env, ...(bin !== 'git' && calmEnv()), GIT_OPTIONAL_LOCKS: '0', GH_PROMPT_DISABLED: '1', NO_COLOR: '1', ...env } }, (e: any, out, err) => (e && !(bin === 'git' && args.includes('--no-index') && e.code === 1) ? no(new Error(e.code === 'ENOENT' ? `${bin} is not installed` : /^(?:fatal|error): .+/m.exec(err)?.[0].replace(/^\w+: /, '') || err.trim().split('\n')[0] || e.message)) : ok(out))));

export type Changed = { file: string; state: 'new' | 'changed' | 'deleted' | 'renamed'; plus: number; minus: number };
export async function changes(cwd: string): Promise<{ branch: string; files: Changed[] } | null> {
  try { await run('git', ['rev-parse', '--is-inside-work-tree'], cwd); } catch { return null; }
  const off = await still(cwd);
  const status = (await run('git', [...off, 'status', '--ignore-submodules=dirty', '--porcelain=v1', '-z', '--untracked-files=all', '--branch'], cwd)).split('\0');
  const branch = (status.shift() ?? '').replace(/^## (?:No commits yet on )?/, '').split('...')[0]!;
  const files: Changed[] = [];
  for (let i = 0; i < status.length && files.length < 300; i++) {
    const line = status[i]!;
    if (!line) continue;
    const code = line.slice(0, 2);
    if (/[RC]/.test(code)) i++;
    files.push({ file: line.slice(3), state: code === '??' || code.includes('A') ? 'new' : code.includes('D') ? 'deleted' : code.includes('R') ? 'renamed' : 'changed', plus: 0, minus: 0 });
  }
  const counts = await run('git', [...off, 'diff', '--no-ext-diff', '--no-textconv', '--ignore-submodules=dirty', '--numstat', '-z', '--no-renames', '--relative', 'HEAD'], cwd).catch(() => '');
  for (const l of counts.split('\0')) { const [a, b, f] = l.split('\t'); const hit = files.find((x) => x.file === f || x.file.endsWith(`/${f}`)); if (hit) { hit.plus = +a! || 0; hit.minus = +b! || 0; } }
  const top = (await run('git', ['rev-parse', '--show-toplevel'], cwd)).trim();
  for (const f of files) if (f.state === 'new' && !f.plus) try { const p = join(top, f.file); if (statSync(p).size < 1e6) f.plus = readFileSync(p, 'utf8').split('\n').length - 1; } catch { /* gone, or a folder */ }
  return { branch, files };
}
export async function diff(cwd: string, file: string) {
  const top = (await run('git', ['rev-parse', '--show-toplevel'], cwd)).trim(), known = (await changes(cwd))?.files.find((f) => f.file === file);
  if (!known) throw new Error('That file has no changes');
  const look = [...(await still(top)), 'diff', '--no-ext-diff', '--no-textconv', '--ignore-submodules=dirty', '--no-color'], out = await run('git', known.state === 'new' ? [...look, '--no-index', '--', '/dev/null', file] : [...look, 'HEAD', '--', file], top);
  return out.split('\n').slice(0, 3000).join('\n');
}

export type Pull = { number: number; title: string; branch: string; url: string; author?: string; at: string; state: 'open' | 'draft' | 'merged' | 'closed'; review: '' | 'approved' | 'changes asked'; plus: number; minus: number; ok: number; all: number; checks: '' | 'failed' | 'passed' | 'running'; /** From a copy of the repository, so its branch is not one of yours. */ away: boolean };
const BAD = /^(?:FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED|STARTUP_FAILURE)$/, GOOD = /^(?:SUCCESS|NEUTRAL|SKIPPED)$/;
export function asPull(p: any): Pull {
  const checks = (p.statusCheckRollup ?? []).map((c: any) => c.conclusion || c.state || ''), ok = checks.filter((c: string) => GOOD.test(c)).length;
  return {
    number: p.number, title: p.title, branch: p.headRefName, url: p.url, author: p.author?.login, at: p.updatedAt, plus: p.additions ?? 0, minus: p.deletions ?? 0, away: !!p.isCrossRepository,
    state: p.state === 'MERGED' ? 'merged' : p.state === 'CLOSED' ? 'closed' : p.isDraft ? 'draft' : 'open', review: p.reviewDecision === 'APPROVED' ? 'approved' : p.reviewDecision === 'CHANGES_REQUESTED' ? 'changes asked' : '',
    ok, all: checks.length, checks: checks.some((c: string) => BAD.test(c)) ? 'failed' : !checks.length ? '' : ok === checks.length ? 'passed' : 'running',
  };
}
/** The open ones first, then the last ten that are done. */
async function list(cwd: string): Promise<Pull[]> {
  const ask = async (state: string, most: string, more = '') => JSON.parse(await run('gh', ['pr', 'list', '--state', state, '--limit', most, '--json', `number,title,state,headRefName,isDraft,isCrossRepository,additions,deletions,url,author,updatedAt${more}`], cwd)).map(asPull);
  return (await Promise.all([ask('open', '20', ',reviewDecision,statusCheckRollup'), ask('closed', '10')])).flat();
}
const known = new Map<string, { at: number; list: Promise<Pull[] | null> }>();
/** For the signs that are always on screen: asked at most once a minute, and `quiet` asks nobody. */
export function signs(cwd: string, o: { quiet?: boolean; fresh?: boolean } = {}): Promise<Pull[] | null> {
  const old = known.get(cwd); if (o.quiet || (old && !o.fresh && Date.now() - old.at < 60_000)) return old?.list ?? Promise.resolve(null);
  const now = { at: Date.now(), list: list(cwd).catch(() => old?.list ?? null) }; known.set(cwd, now); return now.list;
}
export const branchOf = (cwd: string) => run('git', ['branch', '--show-current'], cwd).then((b) => b.trim(), () => '');

export async function pulls(cwd: string, root = cwd) {
  const repo = JSON.parse(await run('gh', ['repo', 'view', '--json', 'nameWithOwner,url,isPrivate'], cwd));
  const [all, issues] = await Promise.all([list(cwd), run('gh', ['issue', 'list', '--limit', '20', '--json', 'number,title,url,updatedAt'], cwd).then(JSON.parse, () => [])]);
  known.set(root, { at: Date.now(), list: Promise.resolve(all) });
  return { repo, issues, pulls: all };
}
export async function files(cwd: string, query: string) {
  const all = (await run('git', ['ls-files', '-co', '--exclude-standard'], cwd).catch(() => '')).split('\n').filter(Boolean), q = query.toLowerCase();
  return all.map((f) => ({ f, at: f.toLowerCase().lastIndexOf(q) })).filter((x) => x.at >= 0).sort((a, b) => (b.at + q.length === b.f.length ? 1 : 0) - (a.at + q.length === a.f.length ? 1 : 0) || a.f.length - b.f.length).slice(0, 8).map((x) => x.f);
}
