// Asks before anything changes. Modes: ask, auto, plan.
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { vault } from '../membrane/guard.ts';
import { HOME, state } from '../state.ts';
import { pick } from '../ui/list.ts';

const READS = new Set(['read', 'grep', 'find', 'ls']);
const WRITES = new Set(['edit', 'write']);
export const PLAN_TOOLS = ['read', 'grep', 'find', 'ls'];

/** Commands that only look, with no way to write, chain or run something else. */
const LOOKS = /^(?:pwd|ls(?: -[alh1]+)?(?: (?!-)[\w./-]+)?|git status(?: (?:-s|--short))?|git log --oneline(?: -\d+)?)$/;

function real(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const up = dirname(path);
  return up === path ? path : join(real(up), basename(path));
}
const inside = (path: string, dir: string) => { const r = relative(real(dir), path); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };

export function target(cwd: string, path: unknown) {
  let p = typeof path === 'string' && path ? path : '.';
  if (p.startsWith('@')) p = p.slice(1);
  if (p === '~' || p.startsWith('~/')) p = join(homedir(), p.slice(1));
  return real(resolve(cwd, p));
}

export type Verdict = { do: 'allow' } | { do: 'block'; why: string } | { do: 'ask'; title: string; body: string; always?: string; note?: string };

/** Decides without asking, so that it can be tested on its own. */
export function judge(tool: string, input: Record<string, any>, cwd: string, allowed: ReadonlySet<string> = new Set()): Verdict {
  const command = tool === 'bash' ? String(input.command ?? '') : tool === 'task' && input.action === 'start' ? String(input.command ?? '') : undefined;
  if (tool === 'task' && command === undefined) return { do: 'allow' };

  if (READS.has(tool) || WRITES.has(tool)) {
    const path = target(cwd, input.path);
    if (inside(path, HOME)) return { do: 'block', why: "Penguin's own folder holds sign-ins and is closed to tools" };
    const out = !inside(path, cwd);
    if (READS.has(tool)) return out && state.mode !== 'auto' && !allowed.has(`read ${path}`) ? { do: 'ask', title: 'Read outside this folder', body: path, always: `read ${path}`, note: 'this path' } : { do: 'allow' };
    if (state.mode === 'plan') return { do: 'block', why: 'Plan mode: nothing is changed until the plan is approved' };
    if (state.mode === 'auto' && !out) return { do: 'allow' };
    if (!out && allowed.has('edits')) return { do: 'allow' };
    return { do: 'ask', title: `${tool === 'edit' ? 'Edit' : 'Write'}${out ? ' outside this folder' : ''} ${path}`, body: change(tool, input), always: out ? undefined : 'edits', note: 'edits in this folder' };
  }

  if (command !== undefined) {
    if (state.mode === 'plan') return { do: 'block', why: 'Plan mode: commands wait until the plan is approved' };
    const secret = vault.holds(command) || /auth\.json/.test(command) || command.includes(HOME) || /\.penguin\b/.test(command);
    if (!secret && (state.mode === 'auto' || LOOKS.test(command.trim()) && !/(?:^|[ /])\.\.(?:\/|$)| \//.test(command) || allowed.has(`run ${command}`))) return { do: 'allow' };
    return { do: 'ask', title: secret ? 'Run a command that holds private data' : tool === 'task' ? 'Run in the background' : 'Run', body: command, always: secret ? undefined : `run ${command}`, note: 'this exact command' };
  }
  return { do: 'ask', title: `Use ${tool}`, body: JSON.stringify(input, null, 2) };
}

function change(tool: string, input: Record<string, any>) {
  if (tool === 'write') return String(input.content ?? '');
  const edits = Array.isArray(input.edits) ? input.edits : [input];
  const lines = (text: unknown, sign: string) => String(text ?? '').split('\n').map((l) => `${sign} ${l}`);
  return edits.flatMap((e: any) => [...lines(e.oldText, '-'), ...lines(e.newText, '+')]).join('\n');
}

export function gate(pi: ExtensionAPI) {
  const allowed = new Set<string>();
  pi.on('session_start', () => allowed.clear());
  pi.on('tool_call', async (event, ctx: ExtensionContext) => {
    try {
      const verdict = judge(event.toolName, event.input as Record<string, any>, ctx.cwd, allowed);
      if (verdict.do === 'allow') return;
      if (verdict.do === 'block') return { block: true, reason: verdict.why };
      if (!ctx.hasUI) return { block: true, reason: 'This needs a yes from the user, and there is no screen to ask on' };
      const rows = [{ name: 'Yes', note: 'once', value: 'yes', key: 'y' }, ...(verdict.always ? [{ name: 'Always', note: `${verdict.note}, this session`, value: 'always', key: 'a' }] : []), { name: 'No', note: 'and stop', value: 'no', key: 'n' }];
      const answer = await pick(ctx, rows, { title: verdict.title, body: verdict.body });
      if (answer === 'always') allowed.add(verdict.always!);
      if (answer === 'yes' || answer === 'always') return;
      ctx.abort();
      return { block: true, reason: 'The user said no' };
    } catch (error) {
      return { block: true, reason: `Not run: ${error instanceof Error ? error.message : error}` };
    }
  });
}
