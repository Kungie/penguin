// What can be done with a conversation as a file: a new name, another project, a copy.
import { readFileSync, writeFileSync } from 'node:fs';
import { SessionManager } from '@earendil-works/pi-coding-agent';
import { trash } from './papers.ts';

/** Gives a session that is not open a name. An open one is named by its room. */
export const nameIt = (file: string, name: string) => { SessionManager.open(file).appendSessionInfo(name); };

/** The same conversation as a new session. In another folder its checkpoints are left behind: they hold the files of the old one. */
function copy(file: string, cwd: string, same: boolean, id?: string) {
  const path = SessionManager.forkFrom(file, cwd, undefined, id ? { id } : undefined).getSessionFile()!;
  const lines = readFileSync(path, 'utf8').split('\n').map((l, i) => {
    if (i && (same || !l.includes('"penguin.checkpoint"'))) return l;
    const e = JSON.parse(l);
    if (!i) delete e.parentSession; else if (e.customType === 'penguin.checkpoint') e.data = {};
    return JSON.stringify(e);
  });
  writeFileSync(path, lines.join('\n'), { mode: 0o600 });
  return path;
}

/** The session keeps its id, so pins and devices still find it. The old file goes to the Trash once the new one is there. */
export async function move(s: { id: string; file: string; cwd: string }, cwd: string) {
  const path = copy(s.file, cwd, false, s.id);
  await trash(s.file);
  return path;
}

export function fork(s: { file: string; cwd: string }, title: string, cwd = s.cwd) {
  const path = copy(s.file, cwd, cwd === s.cwd), m = SessionManager.open(path);
  m.appendSessionInfo(`${title.slice(0, 74)} copy`);
  return { id: m.getSessionId(), file: path };
}
