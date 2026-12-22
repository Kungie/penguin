// MCP servers: pi connects to them, Penguin keeps the list.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from '../state.ts';

const FILE = join(HOME, 'agent', 'mcp.json');
export type Server = { name: string; url?: string; command?: string; args?: string[]; on: boolean; about: string; preset?: boolean };

/** The ones people use most, off until switched on. */
export const PRESETS: Server[] = [
  { name: 'context7', url: 'https://mcp.context7.com/mcp', about: 'Current library docs', on: false },
  { name: 'github', url: 'https://api.githubcopilot.com/mcp/', about: 'Issues, pull requests, code search', on: false },
  { name: 'playwright', command: 'npx', args: ['-y', '@playwright/mcp@latest'], about: 'A browser to test pages with', on: false },
  { name: 'chrome-devtools', command: 'npx', args: ['-y', 'chrome-devtools-mcp@latest'], about: 'Console, network and performance', on: false },
  { name: 'figma', url: 'http://127.0.0.1:3845/mcp', about: 'Designs from the Figma app', on: false },
  { name: 'linear', url: 'https://mcp.linear.app/mcp', about: 'Issues and projects', on: false },
  { name: 'notion', url: 'https://mcp.notion.com/mcp', about: 'Pages and databases', on: false },
  { name: 'sentry', url: 'https://mcp.sentry.dev/mcp', about: 'Errors from production', on: false },
];

const load = (): Record<string, any> => { try { return JSON.parse(readFileSync(FILE, 'utf8')).mcpServers ?? {}; } catch { return {}; } };
export function servers(): Server[] {
  const own = load();
  return [
    ...PRESETS.map((p) => ({ ...p, on: !!own[p.name] && own[p.name].enabled !== false, preset: true })),
    ...Object.entries(own).filter(([n]) => !PRESETS.some((p) => p.name === n)).map(([name, s]) => ({ name, url: s.url, command: s.command, args: s.args, on: s.enabled !== false, about: s.description ?? s.url ?? [s.command, ...(s.args ?? [])].join(' ') })),
  ];
}
export function saveServer(s: { name: string; on?: boolean; url?: string; command?: string; args?: string[]; remove?: boolean }) {
  if (!/^[\w-]{1,40}$/.test(s.name ?? '')) throw new Error('A name of letters, digits, _ and -');
  const own = load(), preset = PRESETS.find((p) => p.name === s.name), old = own[s.name];
  if (s.remove) delete own[s.name];
  else if (old) own[s.name] = { ...old, enabled: s.on !== false };
  else if (preset) own[s.name] = { ...(preset.url ? { url: preset.url } : { command: preset.command, args: preset.args }), description: preset.about, enabled: s.on !== false };
  else if (s.url) { if (!/^https?:\/\//.test(s.url)) throw new Error('An address starts with https://'); own[s.name] = { url: s.url, enabled: true }; }
  else if (s.command && s.args) own[s.name] = { command: s.command, args: s.args, enabled: true };
  else if (s.command) { const [command, ...args] = s.command.trim().split(/\s+/); own[s.name] = { command, args, enabled: true }; }
  else throw new Error('A server needs an address or a command');
  let whole: any = {};
  if (existsSync(FILE)) whole = JSON.parse(readFileSync(FILE, 'utf8'));
  writeFileSync(FILE, JSON.stringify({ ...whole, mcpServers: own }, null, 2), { mode: 0o600 });
}
