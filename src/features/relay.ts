// When a model reaches its limit, the next one takes over. Nothing in the conversation, the notes or the prompt belongs to one provider.
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { ask, canAsk } from '../ask.ts';
import { familyOf, type Family } from '../family.ts';
import { isLocal, paidBy, payerFor } from '../membrane/guard.ts';
import { familyName, get } from '../settings.ts';
import { idOf, state } from '../state.ts';
import { payerName } from '../usage.ts';
import { modelOf } from './agents.ts';
import { findLocal, label } from './models.ts';
import { stepsOf } from './steps.ts';

export const LIMIT = /usage limit|limit (?:has been )?reached|rate.?limit|quota|insufficient (?:funds|balance|credit)|credit balance|billing|too many requests|\b429\b|exceeded your/i;
/** Providers that said no, and when to try them again. */
const resting = new Map<string, number>();
export const rests = (provider: string) => (resting.get(provider) ?? 0) > Date.now();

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
  pi.on('agent_settled', async (_event, ctx) => {
    const last: any = ctx.sessionManager.getBranch().findLast((e: any) => e.type === 'message');
    const m = last?.message;
    if (m?.role !== 'assistant' || m.stopReason !== 'error' || !LIMIT.test(m.errorMessage ?? '')) return;
    const id = idOf(ctx), go = (name: string) => pi.sendMessage({ customType: 'penguin.relay', content: `${name} takes over: the model before reached its limit. Carry on from where it stopped, without repeating finished work.\n\n${brief(ctx)}`.trim(), display: true }, { triggerTurn: true });

    if (payerFor(id)) {
      const friend = payerName.get(id) ?? 'Your friend', how = get('share.backup');
      if (how === 'stop' || (how === 'ask' && (!canAsk(ctx) || (await ask(ctx, [{ name: 'Yes', note: 'for the rest of this message', value: true, key: 'y' }, { name: 'No', value: false, key: 'n' }], { title: `${friend} reached a limit. Go on with your account?` })) !== true))) return;
      paidBy(id, undefined); payerName.delete(id);
      return go(label(ctx.model));
    }

    resting.set(m.provider, Date.now() + 3600e3);
    const how = get('relay');
    if (how === 'off') return;
    const from = familyOf(m.provider);
    for (const family of new Set(['relay.first', 'relay.second', 'relay.third', 'relay.last'].map((k) => get(k) as Family))) {
      if (family === from || (state.level === 'Local' && family !== 'local')) continue;
      if (family === 'local') await findLocal(pi, ctx);
      const model = modelOf(ctx, family);
      if (!model || rests(model.provider)) continue;
      if (how === 'ask' && (!canAsk(ctx) || (await ask(ctx, [{ name: 'Switch', note: 'everything goes along', value: true, key: 'y' }, { name: 'Stop here', value: false, key: 'n' }], { title: `${label(ctx.model)} reached its limit. Go on with ${isLocal(model) ? model.id : familyName(family)}?` })) !== true)) return;
      if (await pi.setModel(model)) return go(label(model));
    }
    if (ctx.hasUI || canAsk(ctx)) ctx.ui.notify('The limit is reached and no other model is ready. Sign in to one with /login', 'warning');
  });
}
