// Git settings of a repository can name programs that git then runs, also for a look at what changed. A folder from somebody else
// brings such settings along. What Waddle asks git by itself therefore runs none of them; what you start yourself is git as you know it.
import { execFile } from 'node:child_process';

/** For every call: no file watcher of the repository, and no repository that hides in a folder without a `.git`. */
export const CALM = ['-c', 'core.fsmonitor=false', '-c', 'safe.bareRepository=explicit'];
/** The same for programs that call git themselves, such as `gh`. */
export function calmEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const n = Number(env.GIT_CONFIG_COUNT) || 0;
  return { GIT_CONFIG_COUNT: String(n + 2), [`GIT_CONFIG_KEY_${n}`]: 'core.fsmonitor', [`GIT_CONFIG_VALUE_${n}`]: 'false', [`GIT_CONFIG_KEY_${n + 1}`]: 'safe.bareRepository', [`GIT_CONFIG_VALUE_${n + 1}`]: 'explicit' };
}

/** Two filters that people set up in a repository itself. Without them every file they hold would look changed. */
const KNOWN = /^(?:git-lfs (?:clean|smudge|filter-process)(?: --skip)?(?: --)?(?: %f)?|"?(?:(?:\/opt\/homebrew|\/usr\/local|\/usr)(?:\/Cellar\/git-crypt\/[\w.]+)?\/bin\/)?git-crypt"? (?:clean|smudge)(?: --key-name=[\w-]+)?)$/;

/** What else has to be switched off to look at this repository: the filters that its own settings name. */
export async function still(cwd: string): Promise<string[]> {
  const out = await new Promise<string>((ok, no) => execFile('git', [...CALM, 'config', '--show-scope', '--includes', '-z', '--list'], { cwd, timeout: 15_000, maxBuffer: 8 << 20 }, (e, o) => (e ? no(new Error('The settings of this repository cannot be read')) : ok(o))));
  const parts = out.split('\0'), off = new Set<string>();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const line = parts[i + 1]!, at = line.indexOf('\n'), key = at < 0 ? line : line.slice(0, at), value = at < 0 ? '' : line.slice(at + 1);
    if (!/^(?:local|worktree)$/.test(parts[i]!) || KNOWN.test(value)) continue;
    const name = /^filter\.([^]+)\.(?:clean|smudge|process)$/i.exec(key)?.[1]; if (!name) continue;
    // Such a name cannot be written on a command line, so nothing is asked at all.
    if (/[=\n]/.test(name)) throw new Error('This repository has a filter that Waddle does not run');
    off.add(name);
  }
  return [...off].flatMap((n) => ['clean', 'smudge', 'process'].flatMap((k) => ['-c', `filter.${n}.${k}=`]).concat('-c', `filter.${n}.required=false`));
}
