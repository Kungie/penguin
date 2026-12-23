// What left this machine: one line per request. Types and counts, never values.
import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, type Level } from './state.ts';

export type Entry = { at: number; provider: string; model: string; host: string; bytes: number; level: Level; masked: Record<string, number> };

const DIR = join(HOME, 'ledger'), FILE = join(DIR, 'ledger.jsonl');

export function record(entry: Entry) {
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  appendFileSync(FILE, JSON.stringify(entry) + '\n', { mode: 0o600 });
}

export const clearLedger = () => rmSync(FILE, { force: true });

/** The newest entries, newest first. Reads only the end of the file. */
export function recent(limit = 200): Entry[] {
  let fd: number;
  try { fd = openSync(FILE, 'r'); } catch { return []; }
  try {
    const size = fstatSync(fd).size, buffer = Buffer.alloc(Math.min(size, limit * 400));
    readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    const lines = buffer.toString('utf8').split('\n');
    if (buffer.length < size) lines.shift();
    return lines.flatMap((l) => { try { return l ? [JSON.parse(l) as Entry] : []; } catch { return []; } }).slice(-limit).reverse();
  } finally { closeSync(fd); }
}
