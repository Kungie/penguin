// Waddle in the terminal: pi in this process, with Waddle inside.
import { agentDir } from './boot.ts';
import { createMcpExtension, createToolSearchExtension, InteractiveMode, main, SettingsManager } from '@earendil-works/pi-coding-agent';
import { compactAt } from './context/huddle.ts';
import { loadConfig } from './features/mcp.ts';
import waddle from './index.ts';
import { get } from './settings.ts';
import { more } from './ui/more.ts';
import { enterScreen, leaveScreen, writeTheme } from './ui/theme.ts';

writeTheme(agentDir);

// An empty screen stays empty: Waddle has its own search tools and asks for a sign-in when you send.
const screen = InteractiveMode.prototype as any, warn = screen.showWarning;
screen.showManagedToolStatus = () => {};
screen.showWarning = function (text: string) { if (!text.startsWith('No models available')) warn.call(this, text); };

const args = process.argv.slice(2);
if (process.stdin.isTTY && process.stdout.isTTY && !args.some((a) => /^(-p|--print|-h|--help|-v|--version|--mode.*|--list-models|--export)$/.test(a))) {
  process.stdout.write(enterScreen);
  process.once('exit', () => process.stdout.write(leaveScreen));
}
// Your limit for compacting, as in the window.
const own = SettingsManager.prototype as any, usual = own.getCompactionSettings;
own.getCompactionSettings = function (model?: { contextWindow?: number }) { return compactAt(usual.call(this, model), model?.contextWindow ?? 0); };
own.getCompactionEnabled = () => get('huddle.auto') !== 'off';

// Other extensions run in this process and could call a model on their own, so none are loaded.
await main(['--no-extensions', ...args], { extensionFactories: [{ name: 'waddle', factory: (pi) => { waddle(pi); more(pi); }, hidden: true }, { name: 'search', factory: createToolSearchExtension(), hidden: true }, { name: 'mcp', factory: createMcpExtension({ loadConfig }), hidden: true }] });
