// Key places: the few pieces of code that carry a decision, shown to the user with the reason.
import { readFile, stat } from 'node:fs/promises';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { HOME, idOf } from '../state.ts';
import { inside, target } from './gate.ts';

const PICTURE = /\.(?:png|jpe?g|gif|webp|svg|pdf)$/i;

const LINES = 24, AT_MOST = 5;
/** Looks and lists of versions are never a decision. */
const PLAIN = /\.(?:css|scss|sass|less|svg|lock)$|(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml)$/i;

export function show(pi: ExtensionAPI) {
  const count = new Map<string, number>();
  pi.on('before_agent_start', (_event, ctx) => { count.delete(idOf(ctx)); });
  pi.on('session_shutdown', (_event, ctx) => { count.delete(idOf(ctx)); });
  pi.registerTool({
    name: 'show', label: 'show',
    description: `Show the user one key place in the code with the decision behind it, after the file is changed. At most ${LINES} lines and ${AT_MOST} places in one answer. With a picture or a PDF, and no lines, it shows that file.`,
    promptSnippet: 'Show the user a key place in the code and why it is so',
    promptGuidelines: ['The user does not see your edits opened. After a change that carries a decision, use show for its key places: say what you decided, why, and against what. Not for styling, renames, boilerplate or a small change. Show a picture or a PDF you made for the user.'],
    parameters: { type: 'object', properties: { title: { type: 'string', description: 'The decision, at most eight words' }, why: { type: 'string', description: 'One or two sentences' }, path: { type: 'string' }, from: { type: 'integer', description: 'First line' }, to: { type: 'integer', description: 'Last line' } }, required: ['title', 'path'] } as any,
    async execute(_id, p: any, _signal, _update, ctx) {
      const id = idOf(ctx), path = target(ctx.cwd, p.path), from = Math.max(1, Math.trunc(p.from)), to = Math.trunc(p.to);
      if (!inside(path, ctx.cwd) || inside(path, HOME)) throw new Error('Only files of this folder can be shown');
      if (PICTURE.test(path) && p.from === undefined) {
        const s = await stat(path); if (!s.isFile() || !s.size) throw new Error('There is nothing in this file');
        return { content: [{ type: 'text', text: 'Shown' }], details: { file: path } };
      }
      if (p.from === undefined || p.to === undefined) throw new Error('Say which lines, from and to');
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
