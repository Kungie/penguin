// A session without a project works in an empty folder of its own, outside Waddle's own data, which is closed to tools.
import { mkdirSync, readdirSync, rmdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { HOME } from './state.ts';

const data = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'Waddle') : join(homedir(), '.local', 'share', 'waddle');
export const LOOSE = process.env.WADDLE_HOME ? join(dirname(HOME), `loose-${basename(HOME).replace(/^\./, '')}`) : join(data, 'sessions');
export const isLoose = (cwd: string) => dirname(cwd) === LOOSE;

export function looseFolder(cwd = join(LOOSE, `${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 7)}`)) { mkdirSync(cwd, { recursive: true, mode: 0o700 }); return cwd; }
/** Only empty ones go. A folder with files in it is not empty, and the system refuses. */
export function sweep(used: (cwd: string) => boolean = () => false) {
  let all: string[] = []; try { all = readdirSync(LOOSE); } catch { return; }
  for (const f of all) if (!used(join(LOOSE, f))) try { rmdirSync(join(LOOSE, f)); } catch { /* it holds something */ }
}
