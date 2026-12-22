// `penguin do …`: works the open app from a terminal, a script or an agent. Loads nothing of the harness.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const HELP = `penguin do sessions                     Every session, newest first
penguin do new "task" [--in folder] [--name title] [--wait]
penguin do send <session> "words" [--wait]
penguin do wait <session> [--seconds 600]
penguin do read <session> [--last 6]
penguin do open <session>               Show it in the window
penguin do schedule "task" --at 09:00 [--every day|hour|weekdays|week|once] [--day 1] [--date 2030-01-31] [--in folder]

A session is an id, its end, or its title. Add --json for data.
`;

export async function run(argv: string[]) {
  const flags: Record<string, string | true> = {}, words: string[] = [];
  for (let i = 0; i < argv.length; i++) { const m = /^--([a-z]+)(?:=(.*))?$/s.exec(argv[i]!); if (!m) words.push(argv[i]!); else flags[m[1]!] = m[2] ?? (['json', 'wait', 'help'].includes(m[1]!) || argv[i + 1] === undefined ? true : argv[++i]!); }
  const what = words.shift() ?? '', out = (s: string) => void process.stdout.write(`${s}\n`);
  if (flags.help || !what || what === 'help') return out(HELP.trimEnd());
  let door: { url: string; token: string };
  try { door = JSON.parse(readFileSync(join(process.env.PENGUIN_HOME || join(homedir(), '.penguin'), 'door.json'), 'utf8')); } catch { throw new Error('Penguin is not open'); }
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(door.url)) throw new Error('Penguin is not open');
  const call = async (name: string, body: object): Promise<any> => {
    let r: Response; try { r = await fetch(`${door.url}/door/${name}`, { method: 'POST', headers: { 'x-penguin-door': door.token }, body: JSON.stringify(body) }); } catch { throw new Error('Penguin is not open'); }
    if (r.status === 404) throw new Error(`No such command: ${name}\n\n${HELP}`); const v: any = await r.json(); if (!r.ok) throw new Error(v.error); return v;
  };
  const cwd = resolve(typeof flags.in === 'string' ? flags.in : '.'), rest = () => words.join(' ');
  const body = what === 'new' || what === 'schedule' ? { ...flags, cwd, text: rest() } : { ...flags, session: words.shift(), text: rest() };
  let v = await call(what, body);
  if (flags.wait && (what === 'new' || what === 'send')) v = await call('wait', { session: v.id, seconds: flags.seconds });
  if (flags.json) return out(JSON.stringify(v, null, 2));
  if (what === 'sessions') return out(v.map((s: any) => `${s.id.slice(-8)}  ${s.state.padEnd(6)}  ${s.project.padEnd(16)}  ${s.title}`).join('\n') || 'No sessions yet');
  if (what === 'schedule') return out(v.tasks.map((t: any) => `${t.at}  ${t.every.padEnd(8)}  ${t.name}`).join('\n'));
  if (v.said) { if (v.state === 'asks') out('It waits for an answer in the window'); else if (v.state === 'works') out('Still at work'); return out(v.said.map((s: any) => (what === 'read' ? `${s.who}: ${s.text}` : s.text)).join('\n\n')); }
  out(v.id.slice(-8));
}
