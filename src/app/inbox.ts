// The inbox: friends who call you into a session, and what is new in Waddle. News are Waddle's own releases, asked for without a word about you, and never at Local.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, state } from '../state.ts';
import type { Call, Face } from '../share/me.ts';

export type News = { id: string; title: string; text: string; url: string; at: number };
type Shown = { id: string; from: Face; title: string; at: number };
const FILE = join(HOME, 'news.json'), LARGEST = 1e6;
export const RELEASES = 'https://api.github.com/repos/Kungie/waddle/releases?per_page=12';
const PAGE = 'https://github.com/Kungie/waddle/releases/tag/';

/** Only the parts that are shown, and only in the form they are expected in. */
export const readNews = (all: unknown): News[] => (Array.isArray(all) ? all : []).filter((r) => r && !r.draft && !r.prerelease && /^v\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(r.tag_name) && Date.parse(r.published_at) > 0).slice(0, 12).map((r) => ({
  id: r.tag_name, title: `Waddle ${r.tag_name.slice(1)}`, url: PAGE + r.tag_name, at: Date.parse(r.published_at),
  text: String(r.body ?? '').replace(/\r/g, '').split('\n').filter((l) => !/^\*\*Full Changelog\*\*/.test(l)).join('\n').trim().slice(0, 3000),
}));

export class Inbox {
  #calls: (Shown & { code: string; read: boolean })[] = []; #news: News[] = []; #read = 0; #asked = 0; #tell; #from;
  constructor(tell: () => void, from = RELEASES) {
    this.#tell = tell; this.#from = from;
    try { const f = JSON.parse(readFileSync(FILE, 'utf8')); this.#read = Number(f.read) || 0; this.#asked = Number(f.asked) || 0; this.#news = f.news.filter((n: any) => typeof n.id === 'string' && n.url === PAGE + n.id); } catch { /* none yet */ }
  }
  #save() { mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(FILE, JSON.stringify({ read: this.#read, asked: this.#asked, news: this.#news }), { mode: 0o600 }); }
  list() { return { calls: this.#calls.map(({ code: _, read: _r, ...c }) => c) as Shown[], news: this.#news, new: this.#calls.filter((c) => !c.read).length + this.#news.filter((n) => n.at > this.#read).length }; }

  called({ title, code, ...from }: Call) { this.#calls = [{ id: randomBytes(6).toString('hex'), from, title, at: Date.now(), code, read: false }, ...this.#calls.filter((c) => c.code !== code)].slice(0, 20); this.#tell(); }
  codeOf(id: string) { const c = this.#calls.find((x) => x.id === id); if (!c) throw new Error('That invitation is gone'); return c.code; }
  take(id: string) { this.#calls = this.#calls.filter((x) => x.id !== id); this.#tell(); }
  read() { for (const c of this.#calls) c.read = true; this.#read = Math.max(this.#read, ...this.#news.map((n) => n.at)); this.#save(); this.#tell(); }

  /** At most once an hour, or once in five minutes while `version`, the one you have or could have, is not in the list. No answer is no news. */
  async look(version = '') {
    const missing = !!version && !this.#news.some((n) => n.id === `v${version}`);
    if (state.level === 'Local' || Date.now() - this.#asked < (missing ? 300_000 : 3600_000)) return;
    try {
      const r = await fetch(this.#from, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Waddle' }, signal: AbortSignal.timeout(15_000) });
      const text = await r.text(); if (!r.ok || text.length > LARGEST) return;
      this.#news = readNews(JSON.parse(text)); this.#asked = Date.now(); this.#read ||= Math.max(0, ...this.#news.slice(1).map((n) => n.at)); this.#save(); this.#tell();
    } catch { /* later */ }
  }
}
