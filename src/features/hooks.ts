// Hooks: your own commands at fixed moments. They live in ~/.waddle, never in a project, so a cloned repo cannot bring its own.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { getShellConfig } from '@earendil-works/pi-coding-agent';
import { HOME } from '../state.ts';
import { shellFor } from './box.ts';

export const WHEN = ['start', 'before', 'after', 'done'] as const;
export type Hook = { name: string; when: (typeof WHEN)[number]; tools: string; run: string; on: boolean; ready?: boolean };
const FILE = join(HOME, 'hooks.json');

/** The ones people use most, off until switched on. */
export const PRESETS: Hook[] = [
  { name: 'Format after an edit', when: 'after', tools: 'edit write', run: 'case "$WADDLE_FILE" in *.js|*.ts|*.jsx|*.tsx|*.css|*.json|*.md) [ -x node_modules/.bin/prettier ] && node_modules/.bin/prettier --write --log-level error "$WADDLE_FILE";; *.py) command -v ruff >/dev/null && ruff format -q "$WADDLE_FILE";; *.rs) command -v rustfmt >/dev/null && rustfmt "$WADDLE_FILE";; esac; exit 0', on: false },
  { name: 'Check types after an edit', when: 'after', tools: 'edit write', run: 'case "$WADDLE_FILE" in *.ts|*.tsx) [ -x node_modules/.bin/tsc ] && node_modules/.bin/tsc --noEmit;; esac', on: false },
  { name: 'Run the tests before it is done', when: 'done', tools: '', run: '[ -f package.json ] && grep -q \'"test"\' package.json && npm test --silent', on: false },
  { name: 'Keep the main branch safe', when: 'before', tools: 'bash', run: 'case "$WADDLE_COMMAND" in *"git push"*) b=$(git branch --show-current); [ "$b" = main ] || [ "$b" = master ] && { echo "Pushing $b is blocked by a hook" >&2; exit 2; };; esac; exit 0', on: false },
  { name: 'Leave .env files alone', when: 'before', tools: 'edit write', run: 'case "$WADDLE_FILE" in *.env|*.env.*) echo "A hook protects .env files" >&2; exit 2;; esac; exit 0', on: false },
];

export function hooks(): Hook[] {
  let own: Hook[] = [];
  try { own = JSON.parse(readFileSync(FILE, 'utf8')); } catch { /* none yet */ }
  if (!Array.isArray(own)) own = [];
  return [...PRESETS.map((p) => ({ ...p, ready: true, on: own.find((h) => h.name === p.name)?.on === true })), ...own.filter((h) => !PRESETS.some((p) => p.name === h.name))];
}
export function saveHooks(list: unknown) {
  if (!Array.isArray(list) || list.length > 100) throw new Error('Not a list of hooks');
  const clean = list.map((h: any): Hook => {
    if (typeof h?.name !== 'string' || !h.name.trim() || typeof h.run !== 'string' || !h.run.trim() || !WHEN.includes(h.when)) throw new Error('A hook needs a name, a moment and a command');
    return { name: h.name.trim().slice(0, 60), when: h.when, tools: String(h.tools ?? '').slice(0, 200), run: h.run.slice(0, 4000), on: h.on === true };
  });
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  writeFileSync(FILE, JSON.stringify(clean, null, 2), { mode: 0o600 });
}

function run(hook: Hook, cwd: string, env: Record<string, string>, input: object, signal?: AbortSignal) {
  return new Promise<{ code: number; text: string }>((ok) => {
    // The ready ones start programs that lie in the project, where an agent can change them. So they stay in the sandbox, like its commands. Your own run as you wrote them.
    let s; try { s = hook.ready ? shellFor(hook.run, cwd, 'folder', { ...process.env, ...env }) : { bin: getShellConfig().shell, args: [...getShellConfig().args, hook.run], env: { ...process.env, ...env } }; } catch (e) { return ok({ code: 1, text: (e as Error).message }); }
    const child = spawn(s.bin, s.args, { cwd, env: s.env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let text = '';
    const add = (d: Buffer) => { text = (text + d).slice(-8000); };
    child.stdout.on('data', add); child.stderr.on('data', add);
    const kill = () => { try { process.kill(-child.pid!, 'SIGKILL'); } catch { /* gone */ } };
    const timer = setTimeout(() => { text += '\nStopped after two minutes'; kill(); }, 120_000);
    signal?.addEventListener('abort', kill, { once: true });
    child.on('error', (e) => { clearTimeout(timer); ok({ code: 1, text: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); signal?.removeEventListener('abort', kill); ok({ code: code ?? 1, text: text.trim() }); });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(input));
  });
}

export function runHooks(pi: ExtensionAPI) {
  const at = (when: Hook['when'], tool = '') => hooks().filter((h) => h.on && h.when === when && (!h.tools.trim() || h.tools.split(/[\s,|]+/).includes(tool)));
  // Hooks written before the app was called Waddle ask for PENGUIN_…; a guard among them must not go blind.
  const env = (tool: string, input: any) => Object.fromEntries(['WADDLE', 'PENGUIN'].flatMap((n) => [[`${n}_TOOL`, tool], [`${n}_FILE`, String(input?.path ?? '')], [`${n}_COMMAND`, String(input?.command ?? '')]]));
  let again = 0, changed = false;

  pi.on('session_start', async (_e, ctx) => { for (const h of at('start')) await run(h, ctx.cwd, {}, { when: 'start' }); });
  pi.on('tool_call', async (event, ctx) => {
    for (const h of at('before', event.toolName)) {
      const r = await run(h, ctx.cwd, env(event.toolName, event.input), { when: 'before', tool: event.toolName, input: event.input }, ctx.signal);
      if (r.code === 2) return { block: true, reason: r.text || `Blocked by the hook "${h.name}"` };
    }
  });
  pi.on('tool_result', async (event, ctx) => {
    if (event.isError) return;
    if (['edit', 'write', 'bash'].includes(event.toolName)) changed = true;
    let extra = '';
    for (const h of at('after', event.toolName)) {
      const r = await run(h, ctx.cwd, env(event.toolName, event.input), { when: 'after', tool: event.toolName, input: event.input }, ctx.signal);
      if (r.code) extra += `\n\nHook "${h.name}" says:\n${r.text}`;
    }
    if (extra) return { content: [...event.content, { type: 'text' as const, text: extra.trim() }] };
  });
  pi.on('input', () => { again = 0; changed = false; });
  pi.on('agent_settled', async (event: any, ctx) => {
    if (event.aborted || !changed) return;
    const last: any = ctx.sessionManager.getBranch().findLast((e: any) => e.type === 'message');
    if (last?.message.role !== 'assistant' || last.message.stopReason !== 'stop') return;
    for (const h of at('done')) {
      const r = await run(h, ctx.cwd, {}, { when: 'done' });
      // Two tries, then it is the user's turn.
      if (r.code && again++ < 2) { pi.sendMessage({ customType: 'penguin.hook', content: `Hook "${h.name}" failed:\n${r.text}`, display: true }, { triggerTurn: true }); return; }
    }
    changed = false;
  });
}
