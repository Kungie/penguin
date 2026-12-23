// The Arch list: name on the left, a few words on the right, the selected row on a panel. Every choice in Waddle uses it.
import type { ExtensionContext } from '@earendil-works/pi-coding-agent';
import { type Component, CURSOR_MARKER, decodePrintableKey, matchesKey, truncateToWidth, type TuiMouseEvent, visibleWidth, wrapTextWithAnsi } from '@earendil-works/pi-tui';
import { frame, type Bar } from './frame.ts';
import { dim, ink, onPanel } from './theme.ts';

export type Row<T = string> = { name: string; note?: string; value: T; key?: string };
const VISIBLE = 8;

const one = (text: string) => text.replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ');

export function windowOf(length: number, selected: number, size = VISIBLE) {
  const from = Math.max(0, Math.min(selected - (size >> 1), length - size));
  return { from, to: Math.min(length, from + size) };
}

export function listLines(rows: readonly { name: string; note?: string }[], selected: number, width: number): string[] {
  const { from, to } = windowOf(rows.length, selected);
  const shown = rows.slice(from, to);
  const first = Math.min(Math.max(16, ...shown.map((r) => visibleWidth(r.name) + 4)), Math.floor(width * (shown.some((r) => r.note) ? 0.6 : 1)) - 2);
  return shown.map((row, i) => {
    const name = truncateToWidth(one(row.name), first - 2, '…');
    const note = truncateToWidth(one(row.note ?? ''), Math.max(0, width - first - 4), '…');
    const on = from + i === selected;
    const gap = ' '.repeat(Math.max(0, first - visibleWidth(name))), end = ' '.repeat(Math.max(0, width - 2 - first - visibleWidth(note)));
    return on ? onPanel(`  ${ink(name)}${gap}${ink(note)}${end}`) : `  ${ink(name)}${gap}${dim(note)}${end}`;
  });
}

type Options = { title?: string; body?: string; selected?: number; typed?: string; /** Words instead of a row: what stands there at the start. */ text?: string };

class Picker<T> implements Component {
  focused = true;
  capturesViewportInput = true;
  #query = '';
  #at: number;
  #top = 0;
  #rows: Row<T>[];
  #options: Options;
  #bar: () => Bar;
  #done: (value: T | undefined) => void;
  #redraw: () => void;

  constructor(rows: Row<T>[], options: Options, bar: () => Bar, done: (value: T | undefined) => void, redraw: () => void) {
    this.#rows = rows; this.#options = options; this.#bar = bar; this.#done = done; this.#redraw = redraw;
    this.#at = options.selected ?? 0; this.#query = options.text ?? '';
  }

  /** A question has letter keys; any other list filters as you type. */
  get #asks() { return this.#rows.some((r) => r.key); }
  get #shown() {
    const q = this.#query.toLowerCase();
    return q ? this.#rows.filter((r) => `${r.name} ${r.note ?? ''}`.toLowerCase().includes(q)) : this.#rows;
  }

  handleInput(data: string) {
    const rows = this.#shown;
    if (matchesKey(data, 'escape') || matchesKey(data, 'ctrl+c')) return this.#done(undefined);
    if (this.#options.text !== undefined) {
      if (matchesKey(data, 'enter')) return this.#done(this.#query.trim() as T);
      const pasted = /^\x1b\[200~([\s\S]*?)(?:\x1b\[201~)?$/.exec(data)?.[1];
      if (pasted !== undefined) { this.#query += one(pasted); return this.#redraw(); }
    }
    if (matchesKey(data, 'up')) this.#at = (this.#at - 1 + rows.length) % (rows.length || 1);
    else if (matchesKey(data, 'down') || matchesKey(data, 'tab')) this.#at = (this.#at + 1) % (rows.length || 1);
    else if (matchesKey(data, 'enter')) { const row = rows[this.#at]; if (row) this.#done(row.value); return; }
    else if (matchesKey(data, 'backspace')) { this.#query = [...this.#query].slice(0, -1).join(''); this.#at = 0; }
    else {
      const key = decodePrintableKey(data) ?? (data.length === 1 && data >= ' ' ? data : undefined);
      if (!key) return;
      if (this.#asks) { const row = rows.find((r) => r.key === key.toLowerCase()); if (row) this.#done(row.value); return; }
      this.#query += key; this.#at = 0;
    }
    this.#redraw();
  }

  handleMouse(event: TuiMouseEvent) {
    const { from, to } = windowOf(this.#shown.length, this.#at);
    const index = from + event.y - this.#top;
    if (event.type !== 'click' || event.button !== 'left' || event.y < this.#top || index >= to) return undefined;
    this.#done(this.#shown[index]!.value);
    return { handled: true };
  }

  render(width: number) {
    const out: string[] = [];
    const { title, body, typed } = this.#options;
    if (title) out.push('', ...wrapTextWithAnsi(ink(title), width - 4).map((l) => `  ${l}`));
    if (body) {
      const lines = body.split('\n').flatMap((l) => wrapTextWithAnsi(dim(l.replace(/\t/g, '  ').replace(/[\x00-\x1f\x7f-\x9f]/g, '')), width - 4));
      out.push(...lines.slice(0, 12).map((l) => `  ${l}`));
      if (lines.length > 12) out.push(dim(`  … ${lines.length - 12} more lines`));
    }
    out.push('');
    this.#top = out.length;
    out.push(...listLines(this.#shown, this.#at, width));
    if (!this.#shown.length && this.#options.text === undefined) out.push(dim('  Nothing found'), ''); else if (this.#shown.length) out.push('');
    const text = this.#asks ? '' : `${typed ? `${typed} ` : ''}${this.#query}`;
    out.push(...frame(width, [`${ink(text)}${CURSOR_MARKER}\x1b[7m \x1b[27m`], this.#bar()).lines);
    return out;
  }

  invalidate() {}
}

/** Asks for words in the composer. Undefined: taken back. */
export const words = (ctx: ExtensionContext, title: string, text = '') => pick<string>(ctx, [], { title, text });

let barOf: (ctx: ExtensionContext) => Bar;
export const useBar = (fn: typeof barOf) => { barOf = fn; };

// Tools can ask at the same time. Questions are shown one after another.
let queue: Promise<unknown> = Promise.resolve();

export function pick<T>(ctx: ExtensionContext, rows: Row<T>[], options: Options = {}): Promise<T | undefined> {
  const next = queue.then(() => ctx.ui.custom<T | undefined>((tui, _theme, _keys, done) => new Picker(rows, options, () => barOf(ctx), done, () => tui.requestRender())));
  queue = next.catch(() => {});
  return next;
}
