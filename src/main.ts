// Starts pi in this process, with Penguin inside and the guard in place before anything else loads.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './state.ts';

const agentDir = join(HOME, 'agent');
mkdirSync(agentDir, { recursive: true, mode: 0o700 });
process.env.PI_CODING_AGENT_DIR = agentDir;
process.env.PI_OFFLINE ??= '1'; // no version check, no catalog refresh

const settings = join(agentDir, 'settings.json');
if (!existsSync(settings)) writeFileSync(settings, JSON.stringify({
  theme: 'penguin', quietStartup: true, tuiMode: 'fullscreen', fullscreenExitOutput: 'resume-hint', outputPad: 0, autocompleteMaxVisible: 20,
  enableAnalytics: false, cacheWarming: 'off', hideThinkingBlock: true, defaultTools: ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls'],
}, null, 2), { mode: 0o600 });

const { writeTheme, enterScreen, leaveScreen } = await import('./ui/theme.ts');
writeTheme(agentDir);

const [{ main, InteractiveMode }, { install }, { default: penguin }, { setupCli }] = await Promise.all([
  import('@earendil-works/pi-coding-agent'),
  import('./membrane/guard.ts'),
  import('./index.ts'),
  import(new URL('./cli/setup.js', import.meta.resolve('@earendil-works/pi-coding-agent')).href),
]);
install();
setupCli();
process.title = 'penguin';

// An empty screen stays empty: Penguin has its own search tools and asks for a sign-in when you send.
const screen = InteractiveMode.prototype as any, warn = screen.showWarning;
screen.showManagedToolStatus = () => {};
screen.showWarning = function (text: string) { if (!text.startsWith('No models available')) warn.call(this, text); };

const args = process.argv.slice(2);
if (process.stdin.isTTY && process.stdout.isTTY && !args.some((a) => /^(-p|--print|-h|--help|-v|--version|--mode.*|--list-models|--export)$/.test(a))) {
  process.stdout.write(enterScreen);
  process.once('exit', () => process.stdout.write(leaveScreen));
}
// Other extensions run in this process and could call a model on their own, so none are loaded.
await main(['--no-extensions', ...args], { extensionFactories: [{ name: 'penguin', factory: penguin, hidden: true }] });
