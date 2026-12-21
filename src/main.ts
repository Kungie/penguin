// Penguin in the terminal: pi in this process, with Penguin inside.
import { agentDir } from './boot.ts';
import { InteractiveMode, main } from '@earendil-works/pi-coding-agent';
import penguin from './index.ts';
import { enterScreen, leaveScreen, writeTheme } from './ui/theme.ts';

writeTheme(agentDir);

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
