// What the whole of Penguin shares: the privacy level, each session's mode and where data is kept.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const LEVELS = ['Cloud', 'Mask', 'Local'] as const;
export type Level = (typeof LEVELS)[number];
export const MODES = ['ask', 'auto', 'plan'] as const;
export type Mode = (typeof MODES)[number];

export const HOME = process.env.PENGUIN_HOME || join(homedir(), '.penguin');
const FILE = join(HOME, 'state.json');

function savedLevel(): Level {
  // Cloud is a choice for now, never a default for the next time.
  try { return JSON.parse(readFileSync(FILE, 'utf8')).level === 'Local' ? 'Local' : 'Mask'; } catch { return 'Mask'; }
}

export const state = {
  /** The window is open and `penguin do …` works. */
  door: false,
  level: savedLevel(),
  setLevel(level: Level) {
    state.level = level;
    mkdirSync(HOME, { recursive: true, mode: 0o700 });
    writeFileSync(FILE, JSON.stringify({ level: level === 'Cloud' ? 'Mask' : level }), { mode: 0o600 });
  },
};

/** Anything that belongs to one session, found again from the context pi hands to every handler. */
export type HasSession = { sessionManager: { getSessionId(): string } };
export const idOf = (ctx: HasSession) => ctx.sessionManager.getSessionId();

const modes = new Map<string, Mode>();
export const modeOf = (ctx: HasSession): Mode => modes.get(idOf(ctx)) ?? 'ask';
export const keepMode = (ctx: HasSession, mode: Mode) => { modes.set(idOf(ctx), mode); };

/** Sessions at agentic effort: the model thinks as much as it can and works through agents. */
export const agentic = new Set<string>();
