// The pictures and PDFs of a call: what the model was given to see, and what a command or a tool made.
import { realpathSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute, join } from 'node:path';
import { homedir } from 'node:os';
import { peek } from './look.ts';

const FILE = /(?:~?\/|\.{1,2}\/)?[^\s'"`<>|;()*?$=,\[\]{}:]+\.(?:png|jpe?g|gif|webp|svg|pdf)(?![\w./-])/gi;
export const isShown = (path: unknown) => typeof path === 'string' && /\.(?:png|jpe?g|gif|webp|svg|pdf)$/i.test(path);
const textOf = (c: any): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '');

/** Paths that a call may have made. Whether they are there, and new, is looked up when they are drawn. */
export function paths(tool: string, input: any = {}, out = ''): string[] {
  if (tool === 'read' || tool === 'write') return isShown(input.path) ? [input.path] : [];
  if (tool === 'show') return isShown(input.path) ? [input.path] : [];
  if (tool !== 'bash' && !tool.startsWith('mcp__')) return [];
  const text = `${tool === 'bash' ? String(input.command ?? '') : ''}\n${out}`.slice(-20_000);
  return [...new Set([...text.matchAll(FILE)].map((m) => m[0]).filter((p) => !/^\/\//.test(p)))].slice(-4);
}

export type Shown = { name: string; path?: string; type: string; data?: string };
const MOST = 6, BIG = 8e6;
/** All of one entry, or of one tool call. A file that a command only named, but did not make, is left out. */
export function shown(entries: readonly any[], id: string, cwd: string): Shown[] {
  const list: Shown[] = [], images = (content: any) => { for (const b of Array.isArray(content) ? content : []) if (b.type === 'image' && list.length < MOST) list.push({ name: `Picture ${list.length + 1}`, type: b.mimeType, data: b.data }); };
  const said = entries.find((e) => e.id === id); if (said?.message?.role === 'user') { images(said.message.content); return list; }
  const from = entries.find((e) => e.message?.role === 'assistant' && e.message.content.some?.((b: any) => b.type === 'toolCall' && b.id === id)), call = from?.message.content.find((b: any) => b.type === 'toolCall' && b.id === id);
  const back = entries.find((e) => e.message?.role === 'toolResult' && e.message.toolCallId === id); if (!call || !back) return list;
  for (const p of paths(call.name, call.arguments, textOf(back.message.content))) {
    try {
      const path = p.startsWith('~/') ? join(homedir(), p.slice(2)) : isAbsolute(p) ? p : join(cwd, p), s = statSync(path);
      if (!s.isFile() || (call.name !== 'read' && call.name !== 'show' && s.mtimeMs < new Date(from.timestamp).getTime() - 2000)) continue;
      if (list.some((x) => x.path && realpathSync(x.path) === realpathSync(path))) continue;
      const pdf = extname(path).toLowerCase() === '.pdf', f = pdf || s.size > BIG ? undefined : peek(path) as any;
      list.push({ name: basename(path), path, type: pdf ? 'application/pdf' : f?.type ?? '', ...(f?.data && { data: f.data }) });
    } catch { /* not there, or not to be shown */ }
  }
  // A picture that was read is the file itself.
  if (!list.length) images(back.message.content);
  return list;
}
