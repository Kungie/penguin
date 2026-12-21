// The first thing to run: Penguin's own pi folder, no network at the start, and the guard before anything can call a model.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './state.ts';

export const agentDir = join(HOME, 'agent');
mkdirSync(agentDir, { recursive: true, mode: 0o700 });
process.env.PI_CODING_AGENT_DIR = agentDir;
process.env.PI_OFFLINE ??= '1'; // no version check, no catalog refresh

const settings = join(agentDir, 'settings.json');
if (!existsSync(settings)) writeFileSync(settings, JSON.stringify({
  theme: 'penguin', quietStartup: true, tuiMode: 'fullscreen', fullscreenExitOutput: 'resume-hint', outputPad: 0, autocompleteMaxVisible: 20,
  enableAnalytics: false, cacheWarming: 'off', hideThinkingBlock: true, defaultTools: ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls'],
}, null, 2), { mode: 0o600 });

const { install } = await import('./membrane/guard.ts');
install();
const { setupCli } = await import(new URL('./cli/setup.js', import.meta.resolve('@earendil-works/pi-coding-agent')).href);
setupCli();
process.title = 'penguin';
