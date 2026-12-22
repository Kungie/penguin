// What the right side shows about a folder: its changes and its pull requests.
import { execFile } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const run = (bin: string, args: string[], cwd: string, ms = 15_000, env: object = {}) => new Promise<string>((ok, no) => execFile(bin, args, { cwd, timeout: ms, maxBuffer: 16 << 20, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GH_PROMPT_DISABLED: '1', NO_COLOR: '1', ...env } }, (e: any, out, err) => (e && !(bin === 'git' && args.includes('--no-index') && e.code === 1) ? no(new Error(e.code === 'ENOENT' ? `${bin} is not installed` : /^(?:fatal|error): .+/m.exec(err)?.[0].replace(/^\w+: /, '') || err.trim().split('\n')[0] || e.message)) : ok(out))));

export type Changed = { file: string; state: 'new' | 'changed' | 'deleted' | 'renamed'; plus: number; minus: number };
export async function changes(cwd: string): Promise<{ branch: string; files: Changed[] } | null> {
  try { await run('git', ['rev-parse', '--is-inside-work-tree'], cwd); } catch { return null; }
  const status = (await run('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--branch'], cwd)).split('\0');
  const branch = (status.shift() ?? '').replace(/^## (?:No commits yet on )?/, '').split('...')[0]!;
  const files: Changed[] = [];
  for (let i = 0; i < status.length && files.length < 300; i++) {
    const line = status[i]!;
    if (!line) continue;
    const code = line.slice(0, 2);
    if (/[RC]/.test(code)) i++;
    files.push({ file: line.slice(3), state: code === '??' || code.includes('A') ? 'new' : code.includes('D') ? 'deleted' : code.includes('R') ? 'renamed' : 'changed', plus: 0, minus: 0 });
  }
  const counts = await run('git', ['diff', '--numstat', '-z', '--no-renames', '--relative', 'HEAD'], cwd).catch(() => '');
  for (const l of counts.split('\0')) { const [a, b, f] = l.split('\t'); const hit = files.find((x) => x.file === f || x.file.endsWith(`/${f}`)); if (hit) { hit.plus = +a! || 0; hit.minus = +b! || 0; } }
  const top = (await run('git', ['rev-parse', '--show-toplevel'], cwd)).trim();
  for (const f of files) if (f.state === 'new' && !f.plus) try { const p = join(top, f.file); if (statSync(p).size < 1e6) f.plus = readFileSync(p, 'utf8').split('\n').length - 1; } catch { /* gone, or a folder */ }
  return { branch, files };
}
export async function diff(cwd: string, file: string) {
  const top = (await run('git', ['rev-parse', '--show-toplevel'], cwd)).trim(), known = (await changes(cwd))?.files.find((f) => f.file === file);
  if (!known) throw new Error('That file has no changes');
  const out = known.state === 'new' ? await run('git', ['diff', '--no-ext-diff', '--no-color', '--no-index', '--', '/dev/null', file], top) : await run('git', ['diff', '--no-ext-diff', '--no-color', 'HEAD', '--', file], top);
  return out.split('\n').slice(0, 3000).join('\n');
}

export async function pulls(cwd: string) {
  const list = JSON.parse(await run('gh', ['pr', 'list', '--limit', '20', '--json', 'number,title,headRefName,isDraft,reviewDecision,statusCheckRollup,url,author,updatedAt'], cwd));
  const issues = JSON.parse(await run('gh', ['issue', 'list', '--limit', '20', '--json', 'number,title,url,updatedAt'], cwd).catch(() => '[]'));
  const repo = JSON.parse(await run('gh', ['repo', 'view', '--json', 'nameWithOwner,url,isPrivate'], cwd));
  const bad = /^(?:FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED)$/, good = /^(?:SUCCESS|NEUTRAL|SKIPPED)$/;
  return {
    repo, issues,
    pulls: list.map((p: any) => {
      const checks = (p.statusCheckRollup ?? []).map((c: any) => c.conclusion || c.state || '');
      return { number: p.number, title: p.title, branch: p.headRefName, url: p.url, author: p.author?.login, at: p.updatedAt, state: p.isDraft ? 'draft' : p.reviewDecision === 'APPROVED' ? 'approved' : p.reviewDecision === 'CHANGES_REQUESTED' ? 'changes asked' : 'open', checks: checks.some((c: string) => bad.test(c)) ? 'failed' : checks.length && checks.every((c: string) => good.test(c)) ? 'passed' : checks.length ? 'running' : '' };
    }),
  };
}
export async function files(cwd: string, query: string) {
  const all = (await run('git', ['ls-files', '-co', '--exclude-standard'], cwd).catch(() => '')).split('\n').filter(Boolean), q = query.toLowerCase();
  return all.map((f) => ({ f, at: f.toLowerCase().lastIndexOf(q) })).filter((x) => x.at >= 0).sort((a, b) => (b.at + q.length === b.f.length ? 1 : 0) - (a.at + q.length === a.f.length ? 1 : 0) || a.f.length - b.f.length).slice(0, 8).map((x) => x.f);
}
