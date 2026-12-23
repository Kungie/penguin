// What can hold a command on this system. Asked once: macOS has it built in, Linux when `bubblewrap` is there and may be used.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export const MAC_BOX = '/usr/bin/sandbox-exec', LINUX_BOX = '/usr/bin/bwrap';
const works = () => existsSync(LINUX_BOX) && spawnSync(LINUX_BOX, ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--unshare-pid', '--unshare-net', 'true'], { stdio: 'ignore', timeout: 5000 }).status === 0;
export const canBox = process.platform === 'darwin' ? existsSync(MAC_BOX) : process.platform === 'linux' && works();
