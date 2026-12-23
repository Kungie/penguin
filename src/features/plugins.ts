// Plugins: a folder with a plugin.json that brings commands, hooks, MCP servers and panels. It holds no code Waddle loads into itself.
// Adding one turns nothing on. Turning it on copies its hooks and servers into your own lists, so a file that changes later changes nothing.
import { execFile } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, sep } from 'node:path';
import { HOME } from '../state.ts';
import { hooks, saveHooks, WHEN, type Hook } from './hooks.ts';
import { saveServer, servers } from './mcp.ts';

const DIR = join(HOME, 'plugins'), FILE = join(HOME, 'plugins.json');
type Made = { mcp: string[]; hooks: string[] };
export type Plugin = {
  name: string; about: string; on: boolean; wrong?: string;
  commands: { name: string; about: string; prompt: string }[]; panels: { name: string; file: string }[];
  hooks: Omit<Hook, 'on'>[]; mcp: { name: string; url?: string; command?: string; args?: string[] }[];
};

const load = (): Record<string, Made> => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return {}; } };
const store = (m: Record<string, Made>) => { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(FILE, JSON.stringify(m, null, 2), { mode: 0o600 }); };
const line = (v: unknown, max: number, what: string) => { if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error(`plugin.json: ${what} is missing or too long`); return v.trim(); };
const list = (v: unknown) => { if (v === undefined) return []; if (!Array.isArray(v) || v.length > 30) throw new Error('plugin.json: a list is not a list, or longer than 30'); return v as any[]; };
const NAME = /^[a-z][a-z0-9-]{0,29}$/;

function parse(dir: string): Omit<Plugin, 'on'> {
  let j: any; try { j = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8')); } catch { throw new Error('There is no readable plugin.json in it'); }
  const name = line(j.name, 30, 'name'); if (!NAME.test(name)) throw new Error('plugin.json: a name has small letters, digits and -');
  // `{dir}` in a command stands for the plugin's own folder.
  const home = join(DIR, name), own = (s: string) => s.replaceAll('{dir}', home), quoted = (s: string) => s.replaceAll('{dir}', `'${home.replaceAll("'", `'\\''`)}'`);
  return {
    name, about: j.about === undefined ? '' : line(j.about, 120, 'about'),
    commands: list(j.commands).map((c) => { const n = line(c.name, 30, 'the name of a command').replace(/^\//, ''); if (!NAME.test(n)) throw new Error('plugin.json: a command has small letters, digits and -'); return { name: n, about: line(c.about ?? name, 60, 'about'), prompt: line(c.prompt, 8000, 'the prompt of a command') }; }),
    panels: list(j.panels).map((p) => { const file = line(p.file, 80, 'the file of a panel'); if (!/^(?:[\w-]+\/)*[\w-]+\.html$/.test(file)) throw new Error('plugin.json: a panel is an .html file of the plugin'); return { name: line(p.name, 30, 'the name of a panel'), file }; }),
    hooks: list(j.hooks).map((h) => { if (!WHEN.includes(h.when)) throw new Error('plugin.json: a hook runs at start, before, after or done'); return { name: line(h.name, 40, 'the name of a hook'), when: h.when, tools: String(h.tools ?? '').slice(0, 200), run: quoted(line(h.run, 4000, 'the command of a hook')) }; }),
    mcp: list(j.mcp).map((s) => {
      const n = line(s.name, 30, 'the name of a server'); if (!NAME.test(n)) throw new Error('plugin.json: a server has small letters, digits and -');
      if (s.url !== undefined) { if (!/^https?:\/\//.test(s.url)) throw new Error('plugin.json: the address of a server starts with https://'); return { name: n, url: String(s.url) }; }
      return { name: n, command: own(line(s.command, 400, 'the command of a server')), args: list(s.args).map((a) => own(String(a))) };
    }),
  };
}

export function plugins(): Plugin[] {
  if (!existsSync(DIR)) return []; const made = load();
  return readdirSync(DIR).filter((n) => NAME.test(n)).sort().map((name) => {
    try { const p = parse(join(DIR, name)); if (p.name !== name) throw new Error('The name in plugin.json changed'); return { ...p, on: !!made[name] }; }
    catch (e) { return { name, about: '', on: !!made[name], wrong: (e as Error).message, commands: [], panels: [], hooks: [], mcp: [] }; }
  });
}

/** From a folder on this Mac or a git address. It comes in switched off, also when an older one was on. */
export async function addPlugin(from: string): Promise<string> {
  from = from.trim().replace(/^~(?=\/)/, homedir()); mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const temp = mkdtempSync(join(DIR, '.new-')), got = join(temp, 'p');
  try {
    let source = from;
    if (/^https:\/\/\S+$/.test(from)) {
      source = join(temp, 'git');
      await new Promise<void>((ok, no) => execFile('git', ['-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', '-c', 'core.hooksPath=/dev/null', 'clone', '--quiet', '--depth', '1', '--', from, source], { timeout: 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (e, _o, err) => (e ? no(new Error(err.trim().split('\n').at(-1) || 'git could not get it')) : ok())));
    } else if (!isAbsolute(from) || !existsSync(join(from, 'plugin.json'))) throw new Error('Give a folder with a plugin.json, or an https:// git address');
    let size = 0;
    cpSync(source, got, { recursive: true, filter: (f) => { const s = lstatSync(f); if (/(?:^|\/)(?:\.git|node_modules)$/.test(f.slice(source.length))) return false; if (f !== source && !s.isDirectory() && !s.isFile()) return false; size += s.size; if (size > 20e6) throw new Error('A plugin is at most 20 MB'); return true; } });
    const { name } = parse(got), to = join(DIR, name);
    if (load()[name]) setPlugin(name, false);
    rmSync(to, { recursive: true, force: true }); renameSync(got, to); return name;
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

export function setPlugin(name: string, on: boolean) {
  const made = load(), was = made[name];
  if (was) { saveHooks(hooks().filter((h) => !was.hooks.includes(h.name))); for (const n of was.mcp) saveServer({ name: n, remove: true }); delete made[name]; store(made); }
  if (!on) return;
  const p = plugins().find((x) => x.name === name); if (!p) throw new Error('That plugin is not there'); if (p.wrong) throw new Error(p.wrong);
  const now: Made = { mcp: p.mcp.map((s) => `${name}-${s.name}`.slice(0, 40)), hooks: p.hooks.map((h) => `${name}: ${h.name}`.slice(0, 60)) };
  const taken = servers().find((s) => now.mcp.includes(s.name)); if (taken) throw new Error(`There is already a server named ${taken.name}`);
  made[name] = now; store(made);
  if (p.hooks.length) saveHooks([...hooks(), ...p.hooks.map((h, i) => ({ ...h, name: now.hooks[i]!, on: true }))]);
  p.mcp.forEach((s, i) => saveServer({ ...s, name: now.mcp[i]!, on: true }));
}
export function removePlugin(name: string) { if (!NAME.test(name)) throw new Error('That plugin is not there'); setPlugin(name, false); rmSync(join(DIR, name), { recursive: true, force: true }); }

/** The page of a panel, only of a plugin that is on and only a file it names. */
export function panelOf(name: string, file: string): Buffer | undefined {
  const p = plugins().find((x) => x.name === name && x.on && x.panels.some((y) => y.file === file)); if (!p) return;
  try { const dir = realpathSync(join(DIR, name)), f = realpathSync(join(dir, file)); return f.startsWith(dir + sep) ? readFileSync(f) : undefined; } catch { return; }
}
