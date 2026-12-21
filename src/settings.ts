// Every setting in one table. The settings page is drawn from it, and only what is in it can be saved.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './state.ts';

type Choice = { value: string; label: string };
export type Spec = { key: string; page: string; group?: string; label: string; help?: string; kind: 'choice' | 'switch' | 'text' | 'number'; options?: Choice[]; def: string | boolean | number; min?: number; max?: number };

const c = (...pairs: string[]): Choice[] => pairs.map((p) => { const [value, label] = p.split(':'); return { value: value!, label: label ?? value! }; });
const ASK = c('ask:Ask', 'allow:Allow'), ASK_OFF = c('ask:Ask', 'allow:Allow', 'off:Off');
export const FAMILY_IDS = ['claude', 'chatgpt', 'gemini', 'local'] as const;
export const BIRDS = ['emperor', 'adelie', 'gentoo', 'chinstrap', 'rockhopper', 'macaroni', 'king', 'little'] as const;
export type Bird = (typeof BIRDS)[number];
const EDITORS = new Set(['emperor', 'adelie', 'rockhopper', 'macaroni']);
const names: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', local: 'Local', emperor: 'Emperor', adelie: 'Adélie', gentoo: 'Gentoo', chinstrap: 'Chinstrap', rockhopper: 'Rockhopper', macaroni: 'Macaroni', king: 'King', little: 'Little' };

export const SPEC: Spec[] = [
  { key: 'name', page: 'profile', label: 'Name', help: 'Shown to people in a shared session', kind: 'text', def: 'Me' },
  { key: 'bird', page: 'profile', label: 'Penguin', kind: 'choice', options: BIRDS.map((b) => ({ value: b, label: names[b]! })), def: 'emperor' },

  { key: 'startMode', page: 'general', label: 'New sessions start in', kind: 'choice', options: c('ask:Ask', 'auto:Auto', 'plan:Plan'), def: 'ask' },
  { key: 'sound', page: 'general', label: 'Sound when done', help: 'Only when the window is in the background', kind: 'switch', def: false },
  { key: 'motion', page: 'general', label: 'Reduce motion', kind: 'switch', def: false },
  { key: 'effects', page: 'general', label: 'Effects at the extremes', help: 'Aurora at max effort, snow when everything is at its limit', kind: 'switch', def: true },
  { key: 'textSize', page: 'general', label: 'Text size', kind: 'choice', options: c('13:Small', '14:Normal', '16:Large'), def: '14' },

  ...FAMILY_IDS.slice(0, 3).map((f): Spec => ({ key: `allow.${f}`, page: 'models', group: 'What each provider may get', label: names[f]!, kind: 'choice', options: c('off:Nothing', 'mask:Masked only', 'cloud:Masked or as written'), def: 'cloud' })),
  { key: 'relay', page: 'models', group: 'When a limit is reached', label: 'Switch to the next model', help: 'The conversation, notes and steps go along', kind: 'choice', options: c('ask:Ask', 'auto:On its own', 'off:Stop'), def: 'ask' },
  { key: 'relay.first', page: 'models', group: 'When a limit is reached', label: 'First', kind: 'choice', options: FAMILY_IDS.map((f) => ({ value: f, label: names[f]! })), def: 'claude' },
  { key: 'relay.second', page: 'models', group: 'When a limit is reached', label: 'Then', kind: 'choice', options: FAMILY_IDS.map((f) => ({ value: f, label: names[f]! })), def: 'chatgpt' },
  { key: 'relay.third', page: 'models', group: 'When a limit is reached', label: 'Then', kind: 'choice', options: FAMILY_IDS.map((f) => ({ value: f, label: names[f]! })), def: 'gemini' },
  { key: 'relay.last', page: 'models', group: 'When a limit is reached', label: 'Last', kind: 'choice', options: FAMILY_IDS.map((f) => ({ value: f, label: names[f]! })), def: 'local' },

  { key: 'may.outside', page: 'permissions', group: 'Files', label: 'Read outside the folder', kind: 'choice', options: ASK_OFF, def: 'ask' },
  { key: 'may.edit', page: 'permissions', group: 'Files', label: 'Change files in the folder', help: 'In ask mode', kind: 'choice', options: ASK, def: 'ask' },
  { key: 'may.run', page: 'permissions', group: 'Computer', label: 'Run commands', help: 'In ask mode', kind: 'choice', options: ASK_OFF, def: 'ask' },
  { key: 'may.computer', page: 'permissions', group: 'Computer', label: 'See and use the screen', help: 'Asks before every step', kind: 'choice', options: c('ask:Ask', 'off:Off'), def: 'off' },
  { key: 'may.web', page: 'permissions', group: 'Outside', label: 'Open web pages', kind: 'choice', options: ASK_OFF, def: 'ask' },
  { key: 'may.mcp', page: 'permissions', group: 'Outside', label: 'Use MCP servers', kind: 'choice', options: ASK_OFF, def: 'ask' },

  ...BIRDS.flatMap((b): Spec[] => [
    { key: `agent.${b}`, page: 'agents', group: names[b]!, label: 'Rights', kind: 'choice', options: c('viewer:Viewer', 'editor:Editor', 'off:Off'), def: EDITORS.has(b) ? 'editor' : 'viewer' },
    { key: `agent.${b}.model`, page: 'agents', group: names[b]!, label: 'Model', kind: 'choice', options: [{ value: 'same', label: 'Same as the session' }, ...FAMILY_IDS.map((f) => ({ value: f, label: names[f]! }))], def: 'same' },
  ]),

  { key: 'share.role', page: 'sharing', label: 'New people join as', kind: 'choice', options: c('viewer:Viewer', 'editor:Editor'), def: 'viewer' },
  { key: 'share.pays', page: 'sharing', label: 'Who pays for a message', help: 'With "Who writes it", a friend\'s message runs on their own account, on their own machine', kind: 'choice', options: c('sender:Who writes it', 'host:Me'), def: 'sender' },
  { key: 'share.backup', page: 'sharing', label: 'When a friend\'s limit is reached', kind: 'choice', options: c('ask:Ask me', 'host:Use my account', 'stop:Stop'), def: 'ask' },
  { key: 'share.real', page: 'sharing', label: 'Friends see personal data', help: 'Off: they see stand-ins, like the model does', kind: 'switch', def: false },

  { key: 'huddle.fold', page: 'context', label: 'Fold old tool output from', help: 'Share of the context in use. Folded output can be read again', kind: 'number', def: 35, min: 5, max: 90 },
  { key: 'huddle.near', page: 'context', label: 'Turns kept word for word', kind: 'number', def: 6, min: 2, max: 50 },
];

const FILE = join(HOME, 'settings.json');
const byKey = new Map(SPEC.map((s) => [s.key, s]));
let values: Record<string, unknown> = {};
try { values = JSON.parse(readFileSync(FILE, 'utf8')) ?? {}; } catch { /* first start */ }

function fits(spec: Spec, v: unknown) {
  if (spec.kind === 'switch') return typeof v === 'boolean';
  if (spec.kind === 'number') return typeof v === 'number' && Number.isFinite(v) && v >= spec.min! && v <= spec.max!;
  if (spec.kind === 'choice') return spec.options!.some((o) => o.value === v);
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
  values = { ...values, [key]: value };
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  writeFileSync(`${FILE}.new`, JSON.stringify(values, null, 2), { mode: 0o600 });
  renameSync(`${FILE}.new`, FILE);
}

export const all = () => Object.fromEntries(SPEC.map((s) => [s.key, get(s.key)]));
export const familyName = (id: string) => names[id] ?? id;
