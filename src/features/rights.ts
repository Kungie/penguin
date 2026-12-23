// The mode a session acts by. Bypass is for your own messages: what a friend writes in a shared session goes by auto.
import { get } from '../settings.ts';
import { idOf, modeOf, type HasSession, type Mode } from '../state.ts';
import { speaker } from './together.ts';

export function rightsOf(ctx: HasSession): Mode {
  const mode = modeOf(ctx), who = speaker.get(idOf(ctx));
  return mode === 'bypass' && who && who !== get('name') ? 'auto' : mode;
}
