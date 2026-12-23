// A newer Waddle from GitHub. It is checked before it is kept and put in place when Waddle quits. Anything that does not fit is thrown away.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { HOME } from '../state.ts';

const run = promisify(execFile), ID = 'dev.waddle.app', LARGEST = 400e6;
export const VERSION: string = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
const numbers = (v: string) => /^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(v)?.slice(1).map(Number);
/** Only plain versions count. A draft or a test release is never newer. */
export function newer(a: string, b: string) {
  const x = numbers(a), y = numbers(b); if (!x || !y) return false;
  const i = x.findIndex((n, at) => n !== y[at]);
  return i >= 0 && x[i]! > y[i]!;
}

export type Update = { version: string; state: 'off' | 'none' | 'checks' | 'loads' | 'opens' | 'ready' | 'failed'; next?: string; text?: string; /** Of the download, 0 to 100. */ part?: number };
type From = { latest: string; files: string };
const GITHUB: From = { latest: 'https://api.github.com/repos/Kungie/waddle/releases/latest', files: 'https://github.com/Kungie/waddle/releases/download/' };

export class Updater {
  now: Update;
  #bundle; #tell; #from; #dir; #fresh = ''; #busy?: Promise<void>;
  /** What the last update left behind goes while the window already opens. */
  readonly cleared: Promise<void>;
  /** `bundle` is the installed app. Without one (tests, a browser, the terminal) nothing is ever asked or changed. */
  constructor(bundle: string | undefined, tell: (u: Update) => void, from = GITHUB, version = VERSION, dir = join(HOME, 'update')) {
    this.#bundle = bundle?.endsWith('/Waddle.app') && existsSync(bundle) ? bundle : undefined; this.#tell = tell; this.#from = from; this.#dir = dir;
    this.now = { version, state: this.#bundle ? 'none' : 'off' };
    // The app could not be replaced the last time. Say so once, and how to go on.
    const note = join(dir, 'failed'); let missed = '';
    if (this.#bundle) try { missed = readFileSync(note, 'utf8').trim(); } catch { /* it went well */ }
    if (newer(missed, version)) this.now = { version, state: 'failed', next: missed, text: `macOS did not let Waddle put ${missed} in place. Drag it in from the disk image` };
    this.cleared = this.#bundle ? rm(dir, { recursive: true, force: true }).catch(() => {}) : Promise.resolve();
  }
  #set(o: Partial<Update>) { this.now = { version: this.now.version, state: this.now.state, ...o }; this.#tell(this.now); }

  check(): Promise<void> {
    if (!this.#bundle || this.now.state === 'ready') return Promise.resolve();
    return this.#busy ??= this.#look().catch((e) => { rmSync(this.#dir, { recursive: true, force: true }); this.#set({ state: 'failed', text: e instanceof Error ? e.message : String(e) }); }).finally(() => { this.#busy = undefined; });
  }
  async #look() {
    await this.cleared;
    this.#set({ state: 'checks' });
    const answer = await fetch(this.#from.latest, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Waddle' }, signal: AbortSignal.timeout(20_000) }).catch(() => { throw new Error('GitHub did not answer'); });
    if (answer.status === 404) return this.#set({ state: 'none' });
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
    const release: any = await answer.json(), next = String(release.tag_name ?? '').replace(/^v/, '');
    if (!newer(next, this.now.version)) return this.#set({ state: 'none' });
    const file = release.assets?.find((a: any) => a.name === `Waddle-${process.arch}.zip`), sum = /^sha256:([0-9a-f]{64})$/.exec(file?.digest ?? '')?.[1];
    if (!file || !sum || !String(file.browser_download_url).startsWith(this.#from.files)) throw new Error('The new version has no file for this Mac');
    this.#writable();
    this.#set({ state: 'loads', next, part: 0 });

    rmSync(this.#dir, { recursive: true, force: true }); mkdirSync(this.#dir, { recursive: true, mode: 0o700 });
    const zip = join(this.#dir, 'new.zip'), open = join(this.#dir, 'new'), app = join(open, 'Waddle.app');
    const data = await fetch(file.browser_download_url, { headers: { 'user-agent': 'Waddle' }, signal: AbortSignal.timeout(30 * 60_000) });
    if (!data.ok || !data.body) throw new Error(`The download answered ${data.status}`);
    const hash = createHash('sha256'), whole = Number(data.headers.get('content-length')) || file.size || 0; let size = 0, told = 0; const tell = (part: number) => this.#set({ state: 'loads', next, part });
    await pipeline(Readable.fromWeb(data.body as any), new Transform({ transform(part, _e, done) {
      size += part.length; hash.update(part);
      const now = whole ? Math.min(100, Math.floor(size / whole * 100)) : 0; if (now > told) { told = now; tell(now); }
      done(size > LARGEST ? new Error('The download is too large') : null, part); } }), createWriteStream(zip, { mode: 0o600 }));
    if (hash.digest('hex') !== sum) throw new Error('The download is damaged');
    this.#set({ state: 'opens', next });
    await run('/usr/bin/ditto', ['-x', '-k', zip, open]); rmSync(zip);
    if (readdirSync(open).join() !== 'Waddle.app') throw new Error('The download is not Waddle');
    const about = async (key: string) => (await run('/usr/libexec/PlistBuddy', ['-c', `Print ${key}`, join(app, 'Contents/Info.plist')])).stdout.trim();
    if (await about('CFBundleIdentifier') !== ID || await about('CFBundleShortVersionString') !== next) throw new Error('The download is not Waddle');
    await run('/usr/bin/codesign', ['--verify', '--strict', '--deep', app]).catch(() => { throw new Error('The signature of the download does not fit'); });
    this.#fresh = app;
    this.#set({ state: 'ready', next });
  }
  #writable() {
    try { accessSync(dirname(this.#bundle!), constants.W_OK); accessSync(this.#bundle!, constants.W_OK); if (/^\/Volumes\/|\/AppTranslocation\//.test(this.#bundle!)) throw 0; } catch { throw new Error('Move Waddle to Applications first'); }
    if (statSync(homedir()).dev !== statSync(this.#bundle!).dev) throw new Error('Waddle is on another disk than your home folder');
  }

  /** Two renames, for the moment Waddle quits. If the second one fails, the old app goes back. */
  install(): boolean {
    if (!this.#fresh || !this.#bundle) return false;
    const old = join(this.#dir, 'old.app'), missed = () => { try { writeFileSync(join(this.#dir, 'failed'), this.now.next ?? '', { mode: 0o600 }); } catch { /* nothing more to do */ } return false; };
    try { rmSync(old, { recursive: true, force: true }); renameSync(this.#bundle, old); } catch { return missed(); }
    try { renameSync(this.#fresh, this.#bundle); } catch { renameSync(old, this.#bundle); return missed(); }
    this.#fresh = ''; return true;
  }
}
