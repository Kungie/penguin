// Looking through old conversations on this Mac. Nothing is kept: every search reads pi's own files, newest first.
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { entryItems } from './items.ts';

export interface Place { id: string; title: string; cwd: string; at: number; file: string }
/** Where something was said: the session, the message in it, and a short piece with the words found, [from, to). */
export interface Hit { id: string; title: string; cwd: string; at: number; item: string; mine: boolean; text: string; marks: [number, number][] }

/** Lower case without accents, one letter for one letter, so that a place in it is the same place in the text. */
export const plain = (t: string): string => t.replace(/İ/g, 'I').toLowerCase().replace(/[^\x00-\x7f]/g, (c) => (c === 'ı' ? 'i' : c.normalize('NFD')[0]!));
const wordsOf = (q: string): string[] => [...new Set(plain(q.normalize('NFC')).split(/\s+/).filter(Boolean))].slice(0, 8);

/** About a hundred letters around the first word, on one line. */
export function piece(text: string, words: string[]): Pick<Hit, 'text' | 'marks'> | null {
  const low = plain(text), first = Math.min(...words.map((w) => low.indexOf(w)));
  if (words.some((w) => !low.includes(w))) return null;
  let from = Math.max(0, first - 28); if (from) { const gap = text.slice(from, first).search(/\s/); if (gap >= 0) from += gap + 1; }
  const cut = `${from ? '… ' : ''}${text.slice(from, first + 110)}`.replace(/\s/g, ' ').replace(/ {2,}/g, ' ').trim(), at = plain(cut), marks: [number, number][] = [];
  for (const w of words) for (let i = at.indexOf(w); i >= 0; i = at.indexOf(w, i + w.length)) marks.push([i, i + w.length]);
  marks.sort((a, b) => a[0] - b[0]);
  return { text: cut, marks: marks.filter((m, i) => !i || m[0] >= marks[i - 1]![1]) };
}

/** What you and the model wrote, never tool output. Stops when `go` says so or when there are enough. */
export async function look(q: string, places: Place[], go: () => boolean = () => true, most = 30, each = 2): Promise<Hit[]> {
  const words = wordsOf(q), hits: Hit[] = [];
  if (words.join('').length < 2) return hits;
  for (const { file, ...p } of places) {
    if (!go() || hits.length >= most) break;
    const found: Hit[] = [], input = createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 18 });
    try {
      for await (const line of createInterface({ input, crlfDelay: Infinity })) {
        if (!go()) break;
        // Most lines are tool output or do not hold the word: they are left before they cost anything.
        if (!line.startsWith('{"type":"message"') || line.includes('"role":"toolResult"')) continue;
        const low = /\\u/.test(line) ? null : plain(line.normalize('NFC')); if (low && words.some((w) => !/["\\]/.test(w) && !low.includes(w))) continue;
        let entry: any; try { entry = JSON.parse(line); } catch { continue; }
        for (const i of entryItems(entry, () => undefined)) {
          if (i.kind !== 'you' && i.kind !== 'text') continue;
          const got = piece(i.text.normalize('NFC'), words); if (!got) continue;
          found.push({ ...p, item: i.id, mine: i.kind === 'you', ...got }); if (found.length > each) found.shift();
        }
      }
    } catch { /* a file that is gone or cannot be read has no hits */ } finally { input.destroy(); }
    hits.push(...found.reverse());
  }
  return hits.slice(0, most);
}

/** The provider that answered last, read from the end of the file. */
export async function lastProvider(file: string): Promise<string | undefined> {
  const f = await open(file, 'r').catch(() => null); if (!f) return;
  try {
    const { size } = await f.stat(), n = Math.min(size, 1 << 16), b = Buffer.alloc(n); await f.read(b, 0, n, size - n);
    return [...b.toString('utf8').matchAll(/"provider":"([\w.-]{1,60})"/g)].at(-1)?.[1];
  } catch { return; } finally { await f.close(); }
}
