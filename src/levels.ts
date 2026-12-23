// Agents grow with the work they do. Numbers only, kept on this machine.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BIRDS, get, type Bird } from './settings.ts';
import { HOME } from './state.ts';

export const TOP = 50;
const FILE = join(HOME, 'levels.json');
/** What the way from one level to the next costs. A task is worth 10 to 50: the first levels take a day, the last one months. */
const step = (level: number) => 20 + 12 * level;
const STARTS = [0]; for (let l = 1; l < TOP; l++) STARTS.push(STARTS[l - 1]! + step(l));
export type Level = { level: number; at: number; next: number; tasks: number };
type Kept = Record<string, { xp: number; tasks: number }>;

export const levelAt = (xp: number) => { let l = 1; while (l < TOP && xp >= STARTS[l]!) l++; return l; };
export const goodLevel = (l: unknown) => (Number.isInteger(l) && (l as number) >= 1 && (l as number) <= TOP ? l as number : 0);
/** Work that took more writing counts for more, up to a limit: a long answer is not a better one. */
export const worth = (out: number, task = true) => (task ? 10 + Math.min(40, Math.round(out / 250)) : 2 + Math.min(12, Math.round(out / 500)));

let kept: Kept | undefined;
const load = (): Kept => {
  if (kept) return kept;
  let read: any; try { read = JSON.parse(readFileSync(FILE, 'utf8')); } catch { /* the first time */ }
  return kept = Object.fromEntries(BIRDS.map((b) => [b, { xp: Math.max(0, Number(read?.[b]?.xp) || 0), tasks: Math.max(0, Number(read?.[b]?.tasks) || 0) }]));
};
export const levelOf = (bird: string) => levelAt(load()[bird]?.xp ?? 0);
/** What friends see: nothing when levels are hidden. */
export const shown = (bird: string) => (get<boolean>('levels') ? levelOf(bird) : 0);
/** Your own level is the average of your five agents, so it only rises when the whole group does. `at` of `next` agent levels are done to the following one. */
export const yours = (): Level => { const all = BIRDS.map((b) => load()[b]!), sum = all.reduce((n, a) => n + levelAt(a.xp), 0), level = Math.floor(sum / BIRDS.length); return { level, tasks: all.reduce((n, a) => n + a.tasks, 0), at: level === TOP ? 0 : sum % BIRDS.length, next: level === TOP ? 0 : BIRDS.length }; };
export const shownYours = () => (get<boolean>('levels') && get<boolean>('levels.you') ? yours().level : 0);
export const levels = (): Record<string, Level> => ({ you: yours(), ...Object.fromEntries(BIRDS.map((b): [string, Level] => { const { xp, tasks } = load()[b]!, level = levelAt(xp), from = STARTS[level - 1]!; return [b, { level, tasks, at: level === TOP ? 0 : xp - from, next: level === TOP ? 0 : step(level) }]; })) });

/** Called with the agent and its new level when it reached one, and with yours when that rose too. */
export const onLevel = new Set<(bird: Bird, up: number, you: number) => void>();
export function earn(bird: Bird, xp: number) {
  const mine = load()[bird]; if (!mine) return;
  const was = levelAt(mine.xp), before = yours().level; mine.xp += xp; mine.tasks++;
  try { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(`${FILE}.new`, JSON.stringify(kept), { mode: 0o600 }); renameSync(`${FILE}.new`, FILE); } catch { /* the work matters more */ }
  const now = levelAt(mine.xp), me = yours().level; onLevel.forEach((f) => f(bird, now > was ? now : 0, me > before ? me : 0));
}
