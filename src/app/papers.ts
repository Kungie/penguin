// The files that go along with every request: yours, the system prompt's and the project's.
import { execFile } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { list as notesOf, folder, ready } from '../context/rookery.ts';

/** The names pi reads, the first one found in a folder counts. */
const NAMES = ['AGENTS.override.md', 'AGENTS.md', 'AGENTS.MD', 'CLAUDE.md', 'CLAUDE.MD'];
const MOST = 400_000;
export type Paper = { group: 'You' | 'System prompt' | 'Project'; path: string; name: string; note: string; there: boolean; at: number; size: number };

export function papers(cwd: string, agentDir: string): Paper[] {
  const one = (group: Paper['group'], path: string, name: string, note: string): Paper => {
    const s = existsSync(path) ? statSync(path) : undefined;
    return { group, path, name, note, there: !!s, at: s?.mtimeMs ?? 0, size: s?.size ?? 0 };
  };
  const found = (dir: string) => { const name = NAMES.find((n) => existsSync(join(dir, n)) && statSync(join(dir, n)).isFile()); return name && join(dir, name); };
  const above: string[] = [];
  for (let dir = dirname(cwd); ; dir = dirname(dir)) { const f = dir !== agentDir && found(dir); if (f) above.unshift(f); if (dir === dirname(dir)) break; }
  const own = found(cwd) ?? join(cwd, 'AGENTS.md'), core = join(folder(cwd), 'core.md');
  return [
    one('You', found(agentDir) ?? join(agentDir, 'AGENTS.md'), 'How you work', 'In every project'),
    one('System prompt', join(agentDir, 'APPEND_SYSTEM.md'), 'Added to it', 'After the built-in text'),
    one('System prompt', join(agentDir, 'SYSTEM.md'), 'Instead of it', 'Replaces the built-in text'),
    ...above.map((f) => one('Project', f, f.slice(f.lastIndexOf('/') + 1), dirname(f))),
    one('Project', own, own.slice(own.lastIndexOf('/') + 1), 'Rules for this folder'),
    one('Project', core, 'core.md', 'Always sent, first 6,000 characters'),
    ...notesOf(cwd).filter((n) => n.file !== 'core.md').map((n) => one('Project', join(folder(cwd), n.file), n.file, 'Read when needed')),
  ];
}
/** Only a file from the list can be opened, changed or removed. */
const known = (cwd: string, agentDir: string, path: string) => { const p = papers(cwd, agentDir).find((x) => x.path === path); if (!p) throw new Error('That file is not one of these'); return p; };

export function readPaper(cwd: string, agentDir: string, path: string) {
  const p = known(cwd, agentDir, path);
  if (p.size > MOST) throw new Error('That file is too large to edit here');
  return { text: p.there ? readFileSync(path, 'utf8') : '', at: p.at };
}
export function writePaper(cwd: string, agentDir: string, path: string, text: string, at: number) {
  const p = known(cwd, agentDir, path);
  if (text.length > MOST) throw new Error('That is too long for one file');
  if (!text.trim()) throw new Error('The text is empty. Delete the file instead');
  // An agent may have written to it while it was open here.
  if (p.at !== at) throw new Error('The file changed meanwhile. Open it again');
  if (dirname(path) === folder(cwd)) ready(cwd); else mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text.endsWith('\n') ? text : `${text}\n`);
  if (!p.there && p.group !== 'Project') chmodSync(path, 0o600);
  return statSync(path).mtimeMs;
}
export async function removePaper(cwd: string, agentDir: string, path: string) { if (known(cwd, agentDir, path).there) await trash(path); }

export function trash(file: string) {
  if (process.platform !== 'darwin') return Promise.resolve().then(() => bin(file));
  const own = existsSync('/usr/bin/trash'), script = ['-e', 'on run a', '-e', 'tell application "Finder" to delete (POSIX file (item 1 of a) as alias)', '-e', 'end run'];
  return new Promise<void>((ok, no) => execFile(own ? '/usr/bin/trash' : '/usr/bin/osascript', [...(own ? [] : script), file], (e) => (e ? no(new Error('It could not be moved to the Trash')) : ok())));
}

/** The Trash of a Linux desktop, which is a folder on a server as well: https://specifications.freedesktop.org/trash-spec */
function bin(file: string) {
  const root = join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'Trash'), [name, end] = [basename(file, extname(file)), extname(file)];
  for (const d of ['files', 'info']) mkdirSync(join(root, d), { recursive: true, mode: 0o700 });
  let as = name + end; for (let i = 2; existsSync(join(root, 'files', as)) || existsSync(join(root, 'info', `${as}.trashinfo`)); i++) as = `${name}.${i}${end}`;
  writeFileSync(join(root, 'info', `${as}.trashinfo`), `[Trash Info]\nPath=${encodeURI(file)}\nDeletionDate=${new Date().toISOString().slice(0, 19)}\n`, { mode: 0o600 });
  try { renameSync(file, join(root, 'files', as)); } catch (e: any) { if (e.code !== 'EXDEV') throw new Error('It could not be moved to the Trash'); cpSync(file, join(root, 'files', as), { recursive: true }); rmSync(file, { recursive: true }); }
}
