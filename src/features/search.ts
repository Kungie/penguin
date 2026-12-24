// grep and find without ripgrep and fd. pi would download those two; git already does the job.
import { execFile } from 'node:child_process';
import { glob } from 'node:fs/promises';
import { delimiter, join, relative } from 'node:path';
import { existsSync } from 'node:fs';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { CALM } from '../safegit.ts';
import { target } from './gate.ts';

const has = (bin: string) => (process.env.PATH ?? '').split(delimiter).some((dir) => dir && existsSync(join(dir, bin)));
const LIMIT = 100, WIDE = 400;
const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }], details: undefined });

export function search(pi: ExtensionAPI) {
  if (!has('rg')) pi.registerTool({
    name: 'grep', label: 'grep', description: 'Search file contents. Returns file:line:text. Skips ignored files and node_modules.', promptSnippet: 'Search file contents',
    parameters: { type: 'object', properties: { pattern: { type: 'string', description: 'Extended regular expression' }, path: { type: 'string' }, glob: { type: 'string', description: 'For example *.ts' }, ignoreCase: { type: 'boolean' }, literal: { type: 'boolean' }, limit: { type: 'integer' } }, required: ['pattern'] } as any,
    async execute(_id, p: any, signal, _update, ctx) {
      const path = target(ctx.cwd, p.path), limit = Math.min(p.limit ?? LIMIT, 500);
      const args = [...CALM, 'grep', '--no-index', '--no-textconv', '--exclude-standard', '-nI', p.literal ? '-F' : '-E', ...(p.ignoreCase ? ['-i'] : []), '-e', p.pattern, '--', path, ...(p.glob ? [`:(glob)**/${p.glob.replace(/^\*\*\//, '')}`] : []), ':(exclude,glob)**/node_modules/**'];
      if (p.glob) args.splice(args.indexOf(path), 1);
      const at = p.glob && existsSync(path) ? path : ctx.cwd;
      const out = await new Promise<string>((ok, no) => execFile('git', args, { cwd: at, signal, maxBuffer: 32 << 20, timeout: 30_000 }, (e: any, stdout, stderr) => (e && e.code !== 1 ? no(new Error(stderr.trim() || e.message)) : ok(stdout))));
      const lines = out.split('\n').filter(Boolean).map((l) => (l.startsWith(ctx.cwd + '/') ? l.slice(ctx.cwd.length + 1) : l).slice(0, WIDE));
      return text(lines.length ? lines.slice(0, limit).join('\n') + (lines.length > limit ? `\n… ${lines.length - limit} more` : '') : 'No matches');
    },
  });
  if (!has('fd')) pi.registerTool({
    name: 'find', label: 'find', description: 'Find files by glob, for example **/*.test.ts. Skips .git and node_modules.', promptSnippet: 'Find files by name',
    parameters: { type: 'object', properties: { pattern: { type: 'string' }, path: { type: 'string' }, limit: { type: 'integer' } }, required: ['pattern'] } as any,
    async execute(_id, p: any, signal, _update, ctx) {
      const root = target(ctx.cwd, p.path), limit = Math.min(p.limit ?? LIMIT, 1000), out: string[] = [];
      if (/(?:^|\/)\.\.(?:\/|$)|^\//.test(p.pattern)) throw new Error('Use path for another folder');
      for await (const file of glob(p.pattern.includes('/') ? p.pattern : `**/${p.pattern}`, { cwd: root, exclude: (f: any) => /(?:^|\/)(?:node_modules|\.git)$/.test(typeof f === 'string' ? f : f.name) })) {
        signal?.throwIfAborted();
        out.push(relative(ctx.cwd, join(root, file)) || '.');
        if (out.length >= limit) { out.push('… more'); break; }
      }
      return text(out.length ? out.join('\n') : 'No files');
    },
  });
}
