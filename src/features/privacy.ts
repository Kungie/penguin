// /mask and /ledger.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { recent, type Entry } from '../ledger.ts';
import { isLocal } from '../membrane/guard.ts';
import { LEVELS, state, type Level } from '../state.ts';
import { pick } from '../ui/list.ts';
import { chooseLocal, FAMILIES } from './models.ts';

const NOTE: Record<Level, string> = { Cloud: 'Sent as written', Mask: 'Personal data stays here', Local: 'Nothing leaves this machine' };

export async function setLevel(pi: ExtensionAPI, ctx: ExtensionContext, level: Level) {
  state.setLevel(level);
  if (level === 'Local' && !(ctx.model && isLocal(ctx.model))) await chooseLocal(pi, ctx);
}

const size = (n: number) => (n < 1000 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1000)} KB` : `${(n / 1e6).toFixed(1)} MB`);
export function describe(e: Entry) {
  const masked = Object.entries(e.masked).map(([type, n]) => `${n} ${type}`).join(', ');
  return `${size(e.bytes)}  ${e.level === 'Cloud' ? 'as written' : masked ? `masked ${masked}` : 'nothing to mask'}`;
}
const when = (at: number) => { const d = new Date(at), p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export function privacy(pi: ExtensionAPI) {
  pi.registerCommand('mask', {
    description: 'Cloud, mask or local',
    handler: async (args, ctx) => {
      const named = LEVELS.find((l) => l.toLowerCase() === args.trim().toLowerCase());
      const level = named ?? (await pick(ctx, LEVELS.map((l) => ({ name: l, note: NOTE[l], value: l })), { typed: '/mask', selected: LEVELS.indexOf(state.level) }));
      if (level) await setLevel(pi, ctx, level);
    },
  });

  pi.registerCommand('ledger', {
    description: 'What left this machine',
    handler: async (_args, ctx) => {
      const entries = recent();
      if (!entries.length) return ctx.ui.notify('Nothing has left this machine', 'info');
      const name = (e: Entry) => FAMILIES.find((f) => f.providers.includes(e.provider))?.name ?? e.provider;
      const entry = await pick(ctx, entries.map((e) => ({ name: `${when(e.at)}  ${name(e)}`, note: describe(e), value: e })), { typed: '/ledger' });
      if (entry) await pick(ctx, [{ name: 'Back', value: 0, key: 'b' }], { title: `${when(entry.at)}  ${name(entry)}`, body: `${entry.model}\n${entry.host}\n${describe(entry)}` });
    },
  });
}
