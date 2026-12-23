// When a model reaches its limit, the next one takes over. Nothing in the conversation, the notes or the prompt belongs to one provider.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { ask, canAsk } from '../ask.ts';
import { rightsOf } from './rights.ts';
import { familyOf, PREFERRED } from '../family.ts';
import { rest, rests, windowsOf } from '../limits.ts';
import { isLocal, paidBy, payerFor } from '../membrane/guard.ts';
import { ACCOUNTS, get, orderOf } from '../settings.ts';
import { idOf, state } from '../state.ts';
import { budget, payerName, share } from '../usage.ts';
import { findLocal, label } from './models.ts';
import { stepsOf } from './steps.ts';

export const LIMIT = /usage limit|limit (?:has been )?reached|rate.?limit|quota|insufficient (?:funds|balance|credit)|credit balance|billing|too many requests|\b429\b|exceeded your/i;

/** What a session does at a limit, when it differs from the settings. It is kept in the session. */
export type Relay = 'ask' | 'auto' | 'off';
const own = new Map<string, Relay | undefined>();
export const ownRelay = (session: string) => own.get(session);
export const relayOf = (session: string) => own.get(session) ?? (get('relay') as Relay);
export function setRelay(manager: { getSessionId(): string; appendCustomEntry(type: string, data?: unknown): string }, how: Relay | undefined) { own.set(manager.getSessionId(), how); manager.appendCustomEntry('penguin.relay.own', how ?? null); }

/** The provider an account stands for. "local" is whatever runs here. */
const accountOf = (provider: string) => (familyOf(provider) === 'local' ? 'local' : provider);
export function modelAt(ctx: ExtensionContext, account: string) {
  const list = ctx.modelRegistry.getAvailable();
  if (account === 'local') return list.find((m) => familyOf(m.provider) === 'local');
  const family = familyOf(account);
  if (!family || get(`allow.${family}`) === 'off') return undefined;
  const mine = list.filter((m) => m.provider === account);
  return mine.find((m) => m.id === PREFERRED[account]) ?? mine[0];
}

/** Where the work stands, in plain words that any model can pick up. */
export function brief(ctx: ExtensionContext) {
  const branch = ctx.sessionManager.getBranch() as any[], files = new Set<string>();
  for (const e of branch) if (e.type === 'message' && e.message.role === 'assistant') for (const b of e.message.content) if (b.type === 'toolCall' && /^(?:edit|write)$/.test(b.name) && b.arguments?.path) files.add(b.arguments.path);
  const steps = stepsOf.get(idOf(ctx)) ?? [];
  return [
    steps.length ? `Steps:\n${steps.map((s) => `- [${s.state === 'done' ? 'x' : ' '}] ${s.text}${s.state === 'now' ? ' (in progress)' : ''}`).join('\n')}` : '',
    files.size ? `Files changed so far:\n${[...files].slice(-40).map((f) => `- ${f}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

export function relay(pi: ExtensionAPI) {
  /** Where a session was before it had to move, and the limit it has already said no to. */
  const home = new Map<string, NonNullable<ExtensionContext['model']>>(), refused = new Map<string, string>();
  pi.on('session_start', (_e, ctx) => {
    let how: Relay | undefined;
    for (const e of ctx.sessionManager.getBranch() as any[]) if (e.type === 'custom' && e.customType === 'penguin.relay.own') how = e.data ?? undefined;
    own.set(idOf(ctx), how);
  });
  pi.on('session_shutdown', (_e, ctx) => { own.delete(idOf(ctx)); });

  /** The next account in the order that can answer now. */
  async function next(ctx: ExtensionContext, from: string) {
    for (const { id, on } of orderOf(get('relay.order'))) {
      if (!on || id === from || (state.level === 'Local' && id !== 'local')) continue;
      if (id === 'local') await findLocal(pi, ctx);
      const model = modelAt(ctx, id);
      if (model && !rests(model.provider) && (id === 'local' || (await share(model.provider)) < Number(get('relay.at')) / 100)) return model;
    }
  }
  const nameOf = (model: any) => (isLocal(model) ? model.id : ACCOUNTS[model.provider] ?? label(model));

  /** In bypass nobody is asked, so the next account takes over. */
  const howOf = (ctx: ExtensionContext) => { const how = relayOf(idOf(ctx)); return how === 'ask' && rightsOf(ctx) === 'bypass' ? 'auto' : how; };

  pi.on('agent_settled', async (_event, ctx) => {
    const last: any = ctx.sessionManager.getBranch().findLast((e: any) => e.type === 'message');
    const m = last?.message;
    if (m?.role !== 'assistant') return;
    const id = idOf(ctx), go = (name: string) => pi.sendMessage({ customType: 'penguin.relay', content: `${name} takes over: the model before reached its limit. Carry on from where it stopped, without repeating finished work.\n\n${brief(ctx)}`.trim(), display: true }, { triggerTurn: true });

    if (m.stopReason !== 'error' || !LIMIT.test(m.errorMessage ?? '')) {
      // The answer is whole, but the account is nearly used up. The next message goes to another one.
      const at = Number(get('relay.at')), how = howOf(ctx), used = how === 'off' || payerFor(id) || !ctx.model || isLocal(ctx.model) ? 0 : at < 100 ? await share(ctx.model.provider) : (await budget(familyOf(ctx.model.provider)))?.used ?? 0;
      if (!ctx.model || !used || used < at / 100) return;
      const here = ctx.model, key = `${here.provider} ${Math.max(0, ...windowsOf(here.provider).map((w) => w.reset))}`;
      if (refused.get(id) === key) return;
      const model = await next(ctx, accountOf(here.provider));
      if (!model) return;
      const move = async () => { if (await pi.setModel(model)) { home.set(id, home.get(id) ?? here); pi.sendMessage({ customType: 'penguin.relay', content: `${label(model)} goes on: ${nameOf(here)} is ${Math.round(used * 100)}% used`, display: true }, { triggerTurn: false }); } };
      if (how === 'auto') return move();
      if (!canAsk(ctx)) return;
      // Not awaited: pi is only done with this turn once the handler returns.
      void ask(ctx, [{ name: 'Switch', note: 'from the next message', value: true, key: 'y' }, { name: 'Stay', note: 'until the limit', value: false, key: 'n' }], { title: `${nameOf(here)} is ${Math.round(used * 100)}% used. Go on with ${nameOf(model)}?` }).then((yes) => (yes ? move() : void refused.set(id, key)));
      return;
    }

    if (payerFor(id)) {
      const friend = payerName.get(id) ?? 'Your friend', how = get('share.backup');
      if (how === 'stop' || (how === 'ask' && (!canAsk(ctx) || (await ask(ctx, [{ name: 'Yes', note: 'for the rest of this message', value: true, key: 'y' }, { name: 'No', value: false, key: 'n' }], { title: `${friend} reached a limit. Go on with your account?` })) !== true))) return;
      paidBy(id, undefined); payerName.delete(id);
      return go(label(ctx.model));
    }

    rest(m.provider);
    const how = howOf(ctx), here = ctx.model;
    if (how === 'off') return;
    const model = await next(ctx, accountOf(m.provider));
    if (!model) { if (ctx.hasUI || canAsk(ctx)) ctx.ui.notify('The limit is reached and no other account is ready. Sign in to one with /login', 'warning'); return; }
    if (how === 'ask' && (!canAsk(ctx) || (await ask(ctx, [{ name: 'Switch', note: 'everything goes along', value: true, key: 'y' }, { name: 'Stop here', value: false, key: 'n' }], { title: `${here ? nameOf(here) : 'The account'} reached its limit. Go on with ${nameOf(model)}?` })) !== true)) return;
    if (await pi.setModel(model)) { if (here) home.set(id, home.get(id) ?? here); return go(label(model)); }
  });

  // Back home, once the first account has room again.
  pi.on('input', async (_event, ctx) => {
    const id = idOf(ctx), was = home.get(id);
    if (!was) return { action: 'continue' as const };
    if (ctx.model?.provider === was.provider) { home.delete(id); return { action: 'continue' as const }; }
    if (get<boolean>('relay.back') && !rests(was.provider) && (await share(was.provider)) < Number(get('relay.at')) / 100 && (await pi.setModel(was))) home.delete(id);
    return { action: 'continue' as const };
  });
}
