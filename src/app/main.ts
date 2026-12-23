// Starts the server for the Mac app and says where it is. Ends when the app does.
import { execFile } from 'node:child_process';
import '../boot.ts';
import { onPath } from './door.ts';
import { serve } from './server.ts';

// Apps started from the Dock get a short PATH. Tools such as gh, npm and rg are on the one from your shell.
if (process.env.WADDLE_APP) execFile(process.env.SHELL || '/bin/zsh', ['-lic', 'printf "\\n__P__%s\\n" "$PATH"'], { encoding: 'utf8', timeout: 8000 }, (_e, out) => {
  const path = /__P__(.+)/.exec(out ?? '')?.[1];
  if (path) { process.env.PATH = path; onPath(); }
}).stdin?.end();

const app = await serve(Number(process.env.WADDLE_APP_PORT) || 0);
process.stdout.write(`waddle ${app.url}\n`);
let ending = false;
const end = () => { if (ending) return; ending = true; const out = () => { app.updates.install(); process.exit(0); }; setTimeout(out, app.updates.now.state === 'ready' ? 1200 : 3000).unref(); void app.close().finally(out); };
process.on('SIGTERM', end); process.on('SIGINT', end);
if (process.env.WADDLE_APP) { process.stdin.on('end', end); process.stdin.on('close', end); process.stdin.resume(); }
process.on('unhandledRejection', (e) => { process.stderr.write(`${e instanceof Error ? e.stack : e}\n`); });
