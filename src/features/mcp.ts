// MCP servers: pi connects to them, Waddle keeps the list.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LoadedMcpConfig } from '@earendil-works/pi-coding-agent';
import { HOME } from '../state.ts';
import { near } from '../near.ts';
import { MARKET } from './market.ts';

const FILE = join(HOME, 'agent', 'mcp.json');
export type Server = { name: string; url?: string; command?: string; args?: string[]; on: boolean; about: string; title?: string; needs?: Need; wrong?: string };
export type Need = 'signin' | 'failed';

// What pi says about the servers comes as one long text at the start of every session. Waddle keeps
// it by server, shows it on their page, and speaks up once for each thing that needs you.
const state = new Map<string, { needs: Need; wrong: string }>(), told = new Set<string>();
const names = (list: string[]) => (list.length > 3 ? `${list.length} servers` : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]!);
/** null: nothing to say. undefined: not about the state of servers. */
export function heard(text: string): string | null | undefined {
  if (/^Sign in to MCP server "/.test(text)) return null; // the browser is already open
  const into = /^Signed in to MCP server "([\w-]+)"/.exec(text); if (into) return `${into[1]} is ready`;
  if (!text.startsWith('MCP servers need attention')) return undefined;
  const fresh: Record<Need, string[]> = { signin: [], failed: [] };
  for (const l of text.split('\n')) {
    const m = /^ {2}([\w-]+): (?:(needs sign-in)|failed: (.*))$/.exec(l); if (!m) continue;
    const needs: Need = m[2] ? 'signin' : 'failed'; state.set(m[1]!, { needs, wrong: m[3] ?? '' });
    if (!told.has(m[1]! + needs)) { told.add(m[1]! + needs); fresh[needs].push(m[1]!); }
  }
  return [fresh.signin.length && `${names(fresh.signin)} ${fresh.signin.length > 1 ? 'need' : 'needs'} a sign-in`, fresh.failed.length && `${names(fresh.failed)} ${fresh.failed.length > 1 ? 'do' : 'does'} not answer`].filter(Boolean).join('. ') || null;
}
/** Before the servers are asked again, all of them or one. */
export const forget = (name?: string) => { if (name) state.delete(name); else state.clear(); };

/** GitHub lets no app sign in by itself. Its own command line tool is signed in already, or can be. */
export const byTool = (name: string) => { try { return new URL(load()[name]?.url).hostname === 'api.githubcopilot.com'; } catch { return false; } };
export async function withTool(name: string) {
  await new Promise<void>((ok, no) => execFile('gh', ['auth', 'token'], { timeout: 8000 }, (e) => (e ? no(new Error('Run gh auth login in the terminal first')) : ok())));
  const own = load(); own[name] = { ...own[name], headers: { ...own[name].headers, Authorization: `!printf 'Bearer %s' "$(gh auth token)"` } }; keep(own);
}

const load = (): Record<string, any> => { try { return JSON.parse(readFileSync(FILE, 'utf8')).mcpServers ?? {}; } catch { return {}; } };
/** What a session connects to: this list and nothing a project brings along. The model finds a tool by searching, so an idle server costs no context. */
export const loadConfig = (): LoadedMcpConfig => ({ servers: Object.entries(load()).map(([name, config]) => ({ name, source: FILE, config: { exposure: 'deferred', ...config } })), errors: [] }) as unknown as LoadedMcpConfig;
export function servers(): Server[] {
  const own = load(), now = (s: Server): Server => ({ ...s, ...(s.on && state.get(s.name)) });
  return [
    ...Object.entries(own).map(([name, s]) => ({ name, title: MARKET.find((o) => o.name === name)?.title, url: s.url, command: s.command, args: s.args, on: s.enabled !== false, about: s.description ?? s.url ?? [s.command, ...(s.args ?? [])].join(' ') })),
  ].map(now);
}
export function saveServer(s: { name: string; on?: boolean; url?: string; command?: string; args?: string[]; remove?: boolean }) {
  if (!/^[\w-]{1,40}$/.test(s.name ?? '')) throw new Error('A name of letters, digits, _ and -');
  const own = load(), preset = !s.url && !s.command ? MARKET.find((o) => o.name === s.name) : undefined, old = own[s.name];
  if (s.remove) delete own[s.name];
  else if (old) own[s.name] = { ...old, enabled: s.on !== false };
  else if (preset) own[s.name] = { ...(preset.url ? { url: preset.url } : { command: preset.command, args: preset.args }), description: preset.about, enabled: s.on !== false };
  else if (s.url) { if (!/^https?:\/\//.test(s.url)) throw new Error('An address starts with https://');
    // Without encryption anyone on the way could read along and answer for it.
    if (/^http:/i.test(s.url) && !near(new URL(s.url).hostname)) throw new Error('A server on the internet needs https://'); own[s.name] = { url: s.url, enabled: true }; }
  else if (s.command && s.args) own[s.name] = { command: s.command, args: s.args, enabled: true };
  else if (s.command) { const [command, ...args] = s.command.trim().split(/\s+/); own[s.name] = { command, args, enabled: true }; }
  else throw new Error('A server needs an address or a command');
  forget(s.name); keep(own);
}
function keep(own: Record<string, any>) {
  let whole: any = {};
  if (existsSync(FILE)) whole = JSON.parse(readFileSync(FILE, 'utf8'));
  writeFileSync(FILE, JSON.stringify({ ...whole, mcpServers: own }, null, 2), { mode: 0o600 });
}
