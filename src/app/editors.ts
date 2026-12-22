// The editors on this Mac, to open a file of the project in.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const KNOWN = ['Visual Studio Code', 'Cursor', 'Zed', 'Windsurf', 'Sublime Text', 'Nova', 'BBEdit', 'Xcode'];
const at = (name: string) => ['/Applications', join(homedir(), 'Applications')].map((d) => join(d, `${name}.app`)).find((p) => existsSync(p));
export const editors = () => (process.platform === 'darwin' ? KNOWN.filter(at) : []);
/** Without a known editor macOS shows it as text. */
export function openIn(editor: string, path: string) {
  if (!path.startsWith('/') || !existsSync(path)) throw new Error('It is not there any more');
  const app = KNOWN.includes(editor) ? at(editor) : undefined;
  if (process.platform === 'darwin') execFile('/usr/bin/open', app ? ['-a', app, path] : ['-t', path], () => {});
}
