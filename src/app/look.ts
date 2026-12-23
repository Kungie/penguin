// Files as the window needs them: what a folder holds, what a file looks like, and what you attach to a message.
import { randomBytes } from 'node:crypto';
import { mkdirSync, openSync, readFileSync, readSync, closeSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative } from 'node:path';
import { HOME } from '../state.ts';

const PICTURE: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.ico': 'image/x-icon' };
const ATTACHED = join(HOME, 'attached');
const inside = (path: string, dir: string) => { const r = relative(dir, path); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };
const real = realpathSync.native; // the name as it is on the disk, whatever letters were used
const own = (path: string) => { try { return inside(path, real(HOME)); } catch { return false; } };

/** One level of a folder, folders first. */
export function tree(dir: string) {
  const list = readdirSync(dir, { withFileTypes: true }).filter((e) => e.name !== '.git' && e.name !== '.DS_Store');
  const rows = list.map((e) => { let dirs = e.isDirectory(); if (e.isSymbolicLink()) try { dirs = statSync(join(dir, e.name)).isDirectory(); } catch { /* a link to nothing */ } return { name: e.name, path: join(dir, e.name), dir: dirs }; });
  return rows.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'en', { numeric: true })).slice(0, 500);
}

/** What the preview shows. Only the window asks for this, never an agent. */
export function peek(path: string) {
  const at = real(path), s = statSync(at), type = extname(at).toLowerCase(), about = { path, size: s.size };
  if (own(at) && !inside(at, join(real(HOME), 'attached'))) throw new Error("Waddle's own folder is not shown here");
  if (!s.isFile()) throw new Error('That is not a file');
  if (PICTURE[type]) return s.size > 12e6 ? { ...about, kind: 'big' } : { ...about, kind: 'picture', type: PICTURE[type], data: readFileSync(at).toString('base64') };
  if (type === '.pdf') return s.size > 24e6 ? { ...about, kind: 'big' } : { ...about, kind: 'pdf', data: readFileSync(at).toString('base64') };
  const part = Buffer.alloc(Math.min(s.size, 400_000)), fd = openSync(at, 'r');
  try { readSync(fd, part, 0, part.length, 0); } finally { closeSync(fd); }
  if (part.subarray(0, 8000).includes(0)) return { ...about, kind: 'other' };
  return { ...about, kind: /\.(?:md|markdown)$/.test(type) ? 'markdown' : 'text', text: part.toString('utf8'), cut: s.size > part.length };
}

/** A file that came without a place on the disk, from the clipboard or a browser. */
export function store(name: string, data: string) {
  const dir = join(ATTACHED, randomBytes(4).toString('hex')), path = join(dir, basename(name).replace(/[^\p{L}\p{N}. _()-]/gu, '_').slice(-80) || 'file');
  mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(path, Buffer.from(data, 'base64'), { mode: 0o600 });
  return path;
}

/** The paths of a message, checked. */
export function attached(list: unknown): { path: string; dir: boolean }[] {
  return (Array.isArray(list) ? list : []).slice(0, 20).map((p) => {
    const path = String(p); let s;
    try { if (!isAbsolute(path) || /[\n\r]/.test(path)) throw 0; s = statSync(path); } catch { throw new Error(`${basename(path)} is not there`); }
    const at = real(path), home = own(at);
    if ((home && !inside(at, join(real(HOME), 'attached'))) || (s.isDirectory() && inside(real(HOME), at))) throw new Error('That holds your sign-ins and is not attached');
    return { path, dir: s.isDirectory() };
  });
}

const HEAD = '\n\nAttached:\n';
export const pack = (text: string, list: { path: string; dir: boolean }[]) => (list.length ? `${text}${HEAD}${list.map((f) => f.path + (f.dir ? '/' : '')).join('\n')}` : text);
export function unpack(text: string): { text: string; files?: string[] } {
  const at = text.lastIndexOf(HEAD); if (at < 0) return { text };
  const files = text.slice(at + HEAD.length).split('\n');
  return files.every((f) => f.startsWith('/')) ? { text: text.slice(0, at), files } : { text };
}
