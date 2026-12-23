/** Import this before anything from src/: a test must never read or write the data of the person who runs it. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'waddle-apart-'));
process.env.WADDLE_HOME = home;
process.on('exit', () => rmSync(home, { recursive: true, force: true }));
