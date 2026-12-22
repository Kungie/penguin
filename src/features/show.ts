// Key places: the few pieces of code that carry a decision, shown to the user with the reason.
import { readFile, stat } from 'node:fs/promises';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { HOME, idOf } from '../state.ts';
import { inside, target } from './gate.ts';

const LINES = 24, AT_MOST = 5;
/** Looks and lists of versions are never a decision. */
const PLAIN = /\.(?:css|scss|sass|less|svg|lock)$|(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml)$/i;

export function show(pi: ExtensionAPI) {
  const count = new Map<string, number>();
  pi.on('before_agent_start', (_event, ctx) => { count.delete(idOf(ctx)); });
  pi.on('session_shutdown', (_event, ctx) => { count.delete(idOf(ctx)); });
  pi.registerTool({
    name: 'show', label: 'show',
    description: `Show the user one key place in the code, with the engineering decision behind it. The lines are read from the file, so change the file first. At most ${LINES} lines and ${AT_MOST} places in one answer.`,
    promptSnippet: 'Show the user a key place in the code and why it is so',
    promptGuidelines: ['The user does not see your edits opened. After you have changed code, use show for the places that carry a decision: the logic, an interface, a check, a bug and its cause, in the order in which you worked. Say what you decided, why, and what you decided against. Leave out styling, markup, imports, renames and boilerplate. A small or plain change needs no show at all.'],
    parameters: { type: 'object', properties: { title: { type: 'string', description: 'The decision, at most eight words' }, why: { type: 'string', description: 'One or two sentences, in the language of the user' }, path: { type: 'string' }, from: { type: 'integer', description: 'First line' }, to: { type: 'integer', description: 'Last line' } }, required: ['title', 'why', 'path', 'from', 'to'] } as any,
    async execute(_id, p: any, _signal, _update, ctx) {
      const id = idOf(ctx), path = target(ctx.cwd, p.path), from = Math.max(1, Math.trunc(p.from)), to = Math.trunc(p.to);
      if (!inside(path, ctx.cwd) || inside(path, HOME)) throw new Error('Only files of this folder can be shown');
      if (PLAIN.test(path)) throw new Error('Styling and lock files are not key places. Leave this one out');
      if ((count.get(id) ?? 0) >= AT_MOST) throw new Error('Enough places for one answer');
      if (!(to >= from)) throw new Error('The last line comes after the first');
      if (to - from >= LINES) throw new Error(`At most ${LINES} lines. Choose the ones that matter`);
      if ((await stat(path)).size > 2_000_000) throw new Error('This file is too large to show');
      const code = (await readFile(path, 'utf8')).split('\n').slice(from - 1, to).map((l) => l.replace(/\r$/, '').slice(0, 400)).join('\n');
      if (!code.trim()) throw new Error('There is nothing on these lines');
      count.set(id, (count.get(id) ?? 0) + 1);
      return { content: [{ type: 'text', text: 'Shown' }], details: { from, code } };
    },
  });
}
