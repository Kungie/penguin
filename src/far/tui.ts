// Waddle in the terminal, on another machine: `waddle on <machine> [folder]`, or /machine. The same program, folder and sign-ins as in the app.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { all as settings } from '../settings.ts';
import { state } from '../state.ts';
import { TOLD } from './far.ts';
import { PLACE, setup, stamp, type Step } from './setup.ts';
import { argsFor, Refused, run } from './ssh.ts';

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
export const DOING: Record<Step, string> = { look: 'Looking', node: 'Getting Node', send: 'Sending Waddle', start: 'Starting', ready: 'Ready' };

/** What to run there. In tmux, where there is one, it goes on when the connection ends, and the same command finds it again. */
export function command(host: string, node: string, folder: string) {
  const dir = folder.trim() || '~', at = dir === '~' ? '$HOME' : dir.startsWith('~/') ? `$HOME/${q(dir.slice(2))}` : q(dir), name = `waddle-${createHash('sha256').update(dir).digest('hex').slice(0, 6)}`;
  const go = `WADDLE_ON=${q(host)} WADDLE_HOME="$HOME/${PLACE}/data" exec ${q(node)} --no-warnings "$HOME/${PLACE}/app/${stamp()}/bin/waddle.mjs"`;
  // Your own shell comes first, since it knows where your tools are.
  return `exec "\${SHELL:-/bin/sh}" -lc ${q(`cd ${at} || exit 1; if command -v tmux >/dev/null; then exec tmux new-session -A -s ${name} ${q(go)}; else ${go}; fi`)}`;
}

/** Everything that is needed there. Your level and settings are in place before it starts. */
export async function prepare(host: string, tell: (s: Step) => void) {
  const there = await setup(host, tell); if (/['\n]/.test(there.node)) throw new Refused('Node is in a folder with a name that cannot be used', true);
  const put = (file: string, o: object) => run(host, `sh -c 'cd && umask 077 && mkdir -p ${PLACE}/data && cat > ${PLACE}/data/${file}.new && mv ${PLACE}/data/${file}.new ${PLACE}/data/${file}'`, { input: JSON.stringify(o) });
  await put('state.json', { level: state.level === 'Local' ? 'Local' : 'Mask' });
  await put('settings.json', Object.fromEntries(Object.entries(settings()).filter(([k]) => TOLD.test(k))));
  tell('start'); return there;
}
/** Hands the terminal over until it ends there. */
export function enter(host: string, node: string, folder: string) {
  return new Promise<number>((ok, no) => {
    const child = spawn('ssh', [...argsFor(host).flatMap((a) => (a === '-T' ? ['-t'] : [a])), command(host, node, folder)], { stdio: 'inherit' });
    // A window that closes ends the connection too. This process has to stay awake to hear of it.
    const end = () => { child.kill('SIGHUP'); }, ends = ['SIGHUP', 'SIGTERM', 'exit'] as const; for (const e of ends) process.on(e, end);
    const over = () => { for (const e of ends) process.off(e, end); };
    child.on('error', (e) => { over(); no(e); }); child.on('close', (code) => { over(); ok(code ?? 0); });
  });
}

/** From the command line. */
export async function on([host = '', folder = '~']: string[]) {
  if (!host) throw new Error('Which machine? waddle on <machine> [folder]');
  const there = await prepare(host, (s) => process.stderr.write(`${DOING[s]}\n`));
  process.exitCode = await enter(host, there.node, folder);
}
