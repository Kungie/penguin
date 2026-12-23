// Every setting in one table. The settings page is drawn from it, and only what is in it can be saved.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canBox } from './features/canbox.ts';
import { HOME } from './state.ts';

type Choice = { value: string; label: string };
export type Spec = { key: string; page: string; group?: string; label: string; help?: string; kind: 'choice' | 'switch' | 'text' | 'number' | 'order'; options?: Choice[]; def: string | boolean | number; min?: number; max?: number; /** A choice that also takes a whole number of your own, from min to max. */ own?: string };

const c = (...pairs: string[]): Choice[] => pairs.map((p) => { const [value, label] = p.split(':'); return { value: value!, label: label ?? value! }; });
const ASK = c('ask:Ask', 'allow:Allow'), ASK_OFF = c('ask:Ask', 'allow:Allow', 'off:Off');
export const FAMILY_IDS = ['claude', 'chatgpt', 'gemini', 'local'] as const;
export const BIRDS = ['emperor', 'little', 'gentoo', 'rockhopper', 'macaroni'] as const;
export type Bird = (typeof BIRDS)[number];
/** Every account that can answer, in the order in which they take over. A provider with a plan and a key is two accounts. */
export const ACCOUNTS: Record<string, string> = { anthropic: 'Claude', 'openai-codex': 'ChatGPT plan', openai: 'OpenAI key', 'google-ai-ultra': 'Gemini plan', google: 'Gemini key', local: 'This machine' };
const names: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', local: 'Local', emperor: 'Emperor', little: 'Little', gentoo: 'Gentoo', rockhopper: 'Rockhopper', macaroni: 'Macaroni' };

export const SPEC: Spec[] = [
  { key: 'name', page: 'profile', label: 'Name', help: 'Shown to people in a shared session', kind: 'text', def: 'Me' },
  { key: 'bird', page: 'profile', label: 'Penguin', kind: 'choice', options: BIRDS.map((b) => ({ value: b, label: names[b]! })), def: 'emperor' },
  { key: 'tone', page: 'profile', label: 'Color', kind: 'choice', options: c('ink:White', 'cloud:Amber', 'mask:Blue', 'local:Green', 'violet:Violet', 'rose:Rose'), def: 'ink' },

  { key: 'theme', page: 'app', label: 'Appearance', kind: 'choice', options: c('dark:Dark', 'light:Light', 'system:Like the Mac'), def: 'dark' },
  { key: 'language', page: 'app', label: 'Language', help: 'Of the window. Agents answer in the language you write in', kind: 'choice', options: c('en:English', 'zh:中文', 'es:Español', 'pt:Português', 'fr:Français', 'de:Deutsch', 'ru:Русский', 'ja:日本語', 'ko:한국어', 'it:Italiano', 'tr:Türkçe'), def: 'en' },
  { key: 'update', page: 'app', group: 'Updates', label: 'Automatic updates', help: 'Asks GitHub once a day, never in Local. A new version is put in place when you quit', kind: 'switch', def: true },

  { key: 'startMode', page: 'general', label: 'New sessions start in', kind: 'choice', options: c('plan:Plan', 'ask:Ask', 'auto:Auto', 'bypass:Bypass'), def: 'ask' },
  { key: 'sound', page: 'general', label: 'Sound', help: 'Two noots when it is done, one when it waits for you', kind: 'choice', options: c('on:Always', 'back:In the background', 'off:Never'), def: 'on' },
  { key: 'motion', page: 'general', label: 'Reduce motion', kind: 'switch', def: false },
  { key: 'effects', page: 'general', label: 'Effects at the extremes', help: 'Aurora at agentic effort, snow when everything is at its limit', kind: 'switch', def: true },
  { key: 'textSize', page: 'general', label: 'Text size', kind: 'choice', options: c('13:Small', '14:Normal', '16:Large'), def: '14' },

  ...FAMILY_IDS.slice(0, 3).map((f): Spec => ({ key: `allow.${f}`, page: 'models', group: 'What each provider may get', label: names[f]!, kind: 'choice', options: c('off:Nothing', 'mask:Masked only', 'cloud:Masked or as written'), def: 'cloud' })),
  { key: 'local.context', page: 'models', group: 'Models you run yourself', label: 'Context', help: 'What Ollama and LM Studio load. More needs more memory and time', kind: 'choice', options: c('auto:What fits', '8192:8k', '16384:16k', '32768:32k', '65536:64k', '131072:128k', '262144:256k'), def: 'auto' },
  { key: 'local.tools', page: 'models', group: 'Models you run yourself', label: 'Tools and rules', help: 'Small models work better with few, and start sooner', kind: 'choice', options: c('auto:Few for small models', 'few:Few', 'all:All'), def: 'auto' },
  { key: 'relay', page: 'accounts', label: 'When an account reaches its limit', help: 'The conversation, notes and steps go along', kind: 'choice', options: c('ask:Ask', 'auto:Switch on its own', 'off:Stop'), def: 'ask' },
  { key: 'relay.at', page: 'accounts', label: 'Switch at', help: 'Before the limit, so that no answer is cut off. Needs an account that tells how much is used', kind: 'choice', options: c('100:The limit', '95:95%', '90:90%', '80:80%'), def: '100' },
  { key: 'relay.back', page: 'accounts', label: 'Go back when the limit is over', help: 'Before your next message', kind: 'switch', def: false },
  { key: 'relay.order', page: 'accounts', label: 'Order', kind: 'order', options: Object.entries(ACCOUNTS).map(([value, label]) => ({ value, label })), def: Object.keys(ACCOUNTS).join() },
  ...FAMILY_IDS.slice(0, 3).map((f): Spec => ({ key: `budget.${f}`, page: 'accounts', group: 'Your own limit for seven days, in million tokens', label: names[f]!, help: '0 is none', kind: 'number', def: 0, min: 0, max: 100_000 })),

  { key: 'may.outside', page: 'permissions', group: 'Files', label: 'Read outside the folder', kind: 'choice', options: ASK_OFF, def: 'ask' },
  { key: 'may.edit', page: 'permissions', group: 'Files', label: 'Change files in the folder', help: 'In ask mode', kind: 'choice', options: ASK, def: 'ask' },
  { key: 'may.run', page: 'permissions', group: 'Computer', label: 'Run commands', help: 'In ask mode', kind: 'choice', options: ASK_OFF, def: 'ask' },
  // Not every system can hold a command, see features/canbox.ts.
  ...(canBox ? [
    { key: 'box', page: 'permissions', group: 'Computer', label: 'Sandbox for commands', help: 'They write only in the folder and have no network', kind: 'switch', def: true },
    ...(process.platform === 'darwin' ? [{ key: 'check', page: 'general', label: 'Check code after an edit', help: 'The agent sees the errors at once. The language server of the project ends after two minutes', kind: 'switch', def: true } satisfies Spec] : []),
    { key: 'may.net', page: 'permissions', group: 'Computer', label: 'Commands on the network', help: 'With the sandbox on', kind: 'choice', options: ASK_OFF, def: 'ask' },
  ] satisfies Spec[] : []),
  { key: 'may.computer', page: 'permissions', group: 'Computer', label: 'See and use the screen', help: 'Asks before every step', kind: 'choice', options: c('ask:Ask', 'off:Off'), def: 'off' },
  { key: 'may.phone', page: 'permissions', group: 'Computer', label: 'Use a phone or simulator', help: 'Asks until you allow it for the session', kind: 'choice', options: c('ask:Ask', 'off:Off'), def: 'ask' },
  { key: 'may.web', page: 'permissions', group: 'Outside', label: 'Open web pages', kind: 'choice', options: ASK_OFF, def: 'ask' },
  { key: 'may.mcp', page: 'permissions', group: 'Outside', label: 'Use MCP servers', kind: 'choice', options: ASK_OFF, def: 'ask' },

  ...BIRDS.flatMap((b): Spec[] => [
    { key: `agent.${b}`, page: 'agents', group: names[b]!, label: 'On', kind: 'switch', def: true },
    { key: `agent.${b}.model`, page: 'agents', group: names[b]!, label: 'Model', kind: 'choice', options: [{ value: 'same', label: 'Same as the session' }, ...FAMILY_IDS.map((f) => ({ value: f, label: names[f]! }))], def: 'same' },
    { key: `agent.${b}.effort`, page: 'agents', group: names[b]!, label: 'Effort', help: 'The nearest one the model has', kind: 'choice', options: c('same:Same effort', 'low:Low', 'medium:Medium', 'high:High', 'xhigh:Xhigh', 'max:Max'), def: 'same' },
  ]),
  { key: 'levels.you', page: 'profile', label: 'Show my level', help: 'Under your penguin in the chat, and for friends in a shared session', kind: 'switch', def: true },
  { key: 'levels', page: 'agents', label: 'Show levels', help: 'Level and frame in the chat, and for friends in a shared session', kind: 'switch', def: true },


  { key: 'share.role', page: 'sharing', label: 'New people join as', kind: 'choice', options: c('viewer:Viewer', 'editor:Editor'), def: 'viewer' },
  { key: 'share.context', page: 'sharing', label: 'Friends who write', help: 'With a context of their own they work at the same time as you, and each model reads only what it needs', kind: 'choice', options: c('own:Own context each', 'one:One for all'), def: 'own' },
  { key: 'share.pays', page: 'sharing', label: 'Who pays for a message', help: 'With "Who writes it", a friend\'s message runs on their own account, on their own machine', kind: 'choice', options: c('sender:Who writes it', 'host:Me'), def: 'sender' },
  { key: 'share.backup', page: 'sharing', label: 'When a friend\'s limit is reached', kind: 'choice', options: c('ask:Ask me', 'host:Use my account', 'stop:Stop'), def: 'ask' },
  { key: 'share.real', page: 'sharing', label: 'Friends see personal data', help: 'Off: they see stand-ins, like the model does', kind: 'switch', def: false },

  { key: 'huddle.view', page: 'context', label: 'Context is drawn as', kind: 'choice', options: c('arches:Arches', 'bar:Bar'), def: 'arches' },
  { key: 'huddle.fold', page: 'context', label: 'Fold old tool output from', help: 'Share of the context in use, and at 80,000 tokens in any case. Folded output can be read again', kind: 'number', def: 35, min: 5, max: 90 },
  { key: 'huddle.auto', page: 'context', label: 'Compact on its own at', help: 'Share of the context in use. Older turns become a note', kind: 'choice', options: c('30:30%', '40:40%', '50:50%', '60:60%', '70:70%', '80:80%', '90:90%', 'off:Never'), def: '90', own: '%', min: 5, max: 95 },
  { key: 'huddle.near', page: 'context', label: 'Turns kept word for word', kind: 'number', def: 6, min: 2, max: 50 },

  { key: 'usage.unit', page: 'usage', label: 'Show', kind: 'choice', options: c('tokens:Tokens', 'price:Price'), def: 'tokens' },
];

const FILE = join(HOME, 'settings.json');
const byKey = new Map(SPEC.map((s) => [s.key, s]));
let values: Record<string, unknown> = {};
try { values = JSON.parse(readFileSync(FILE, 'utf8')) ?? {}; } catch { /* first start */ }
// Agents used to have rights: viewer, editor or off.
for (const b of BIRDS) if (typeof values[`agent.${b}`] === 'string') values[`agent.${b}`] = values[`agent.${b}`] !== 'off';
// The order used to be four families in four settings.
if (values['relay.first'] && !values['relay.order']) {
  const of: Record<string, string[]> = { claude: ['anthropic'], chatgpt: ['openai-codex', 'openai'], gemini: ['google-ai-ultra', 'google'], local: ['local'] };
  const old = ['relay.first', 'relay.second', 'relay.third', 'relay.last'].flatMap((k) => of[String(values[k])] ?? []);
  values['relay.order'] = [...new Set([...old, ...Object.keys(ACCOUNTS)])].join();
}

/** An order names every account once. A minus in front leaves one out. */
export const orderOf = (v: string) => v.split(',').map((x) => ({ id: x.replace(/^-/, ''), on: !x.startsWith('-') }));

function fits(spec: Spec, v: unknown) {
  if (spec.kind === 'switch') return typeof v === 'boolean';
  if (spec.kind === 'number') return typeof v === 'number' && Number.isFinite(v) && v >= spec.min! && v <= spec.max!;
  if (spec.kind === 'order') return typeof v === 'string' && orderOf(v).map((x) => x.id).sort().join() === spec.options!.map((o) => o.value).sort().join();
  if (spec.kind === 'choice') return spec.options!.some((o) => o.value === v) || (!!spec.own && typeof v === 'string' && /^\d{1,3}$/.test(v) && String(+v) === v && +v >= spec.min! && +v <= spec.max!);
  return typeof v === 'string' && /^[^\x00-\x1f]{1,40}$/.test(v);
}

export function get<T extends string | boolean | number = string>(key: string): T {
  const spec = byKey.get(key);
  if (!spec) throw new Error(`No setting ${key}`);
  const v = values[key];
  return (v !== undefined && fits(spec, v) ? v : spec.def) as T;
}

export function set(key: string, value: unknown) {
  const spec = byKey.get(key);
  if (!spec || !fits(spec, value)) throw new Error(`That is not a value for ${spec?.label ?? key}`);
  write({ ...values, [key]: value });
}
/** Everything as it was on the first day. */
export const reset = () => write({});
function write(next: Record<string, unknown>) {
  values = next;
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  writeFileSync(`${FILE}.new`, JSON.stringify(values, null, 2), { mode: 0o600 });
  renameSync(`${FILE}.new`, FILE);
}

export const all = () => Object.fromEntries(SPEC.map((s) => [s.key, get(s.key)]));
export const familyName = (id: string) => names[id] ?? id;
