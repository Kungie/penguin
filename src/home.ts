// Where Waddle keeps its data. Its first name was Penguin: a folder from then stays where it is and goes on, with its sessions and sign-ins.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** The new name, or the old folder when only that one is there. */
export const named = (at: string) => { const now = join(at, '.waddle'), old = join(at, '.penguin'); return !existsSync(now) && existsSync(old) ? old : now; };
export const HOME = process.env.WADDLE_HOME || named(homedir());
