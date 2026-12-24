// The mode a session acts by. Bypass is for your own messages: what a friend writes in a shared session goes by auto.
import { get } from '../settings.ts';
import { idOf, modeOf, type HasSession, type Mode } from '../state.ts';
import { speaker } from './together.ts';

/** The run goes on for somebody else in a shared session. */
export const forFriend = (ctx: HasSession) => { const who = speaker.get(idOf(ctx)); return !!who && who !== get('name'); };
export function rightsOf(ctx: HasSession): Mode {
  const mode = modeOf(ctx);
  return mode === 'bypass' && forFriend(ctx) ? 'auto' : mode;
}
