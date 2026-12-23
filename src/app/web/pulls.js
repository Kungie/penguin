// Pull requests as signs: at a project, in the overview and in the GitHub panel.
import { call, h, line, own, sq } from './kit.js';
import { S, tell } from './state.js';
import { link } from './text.js';

const TONES = { open: 'local', draft: 'dim', merged: 'violet', closed: 'rose' };
/** Asks for the folders one after the other. The server goes to GitHub at most once a minute for each, unless `fresh`. */
export async function askPulls(folders, fresh) {
  for (const cwd of new Set(folders)) { const got = await call('signs', { cwd, fresh }).catch(() => null); if (got) keepPulls(cwd, got); }
}
export function keepPulls(cwd, got) { if (JSON.stringify(got) === JSON.stringify(S.pulls.get(cwd))) return; S.pulls.set(cwd, got); tell('pulls'); }
/** The one a branch belongs to: an open one, or else the one that brought it in. */
export function pullOf(cwd, branch) {
  const all = S.pulls.get(cwd), name = branch ?? all?.branch, list = (name && all?.list?.filter((p) => p.branch === name && !p.away)) || [];
  return list.find((p) => p.state === 'open' || p.state === 'draft') ?? list.find((p) => p.state === 'merged');
}
const sign = (p, size) => h('span.sign', { c: TONES[p.state], role: 'img', title: `Pull request #${p.number}, ${p.state}`, 'aria-label': `Pull request #${p.number}, ${p.state}` }, line(p.state, size));
export const pullSign = (p) => p && h('span.pull', sign(p, 14), h('small', `${p.number}`));
const checks = (p) => p.checks && h('span.checks', { title: p.checks === 'failed' ? 'checks failed' : `${p.ok} of ${p.all} checks passed` }, sq({ failed: 'rose', passed: 'local', running: 'mask' }[p.checks]), p.checks === 'failed' ? 'checks failed' : `${p.ok}/${p.all}`);
export const pullRow = (p, more, next) => h('div.pullrow', sign(p, 16), h('div.grow', h('div.cut', link(p.url, own(p.title))), h('div.about', h('span', `#${p.number}`), h('span.plus', `+${p.plus}`), h('span.minus', `−${p.minus}`), more && h('span.cut', more), h('span.end', checks(p), next))));
