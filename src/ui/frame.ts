// The composer's frame: square corners, text on top, the bar below it.
import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui';
import { LEVELS, type Level, type Mode } from '../state.ts';
import { dim, ink, line, rose, solid } from './theme.ts';

export type Bar = { model: string; mode: Mode; level: Level; ready?: boolean };
export type Zone = { from: number; to: number; id: 'model' | 'mode' | 'send' | Level };
/** Columns between the left edge of the frame and the text in it. */
export const INSET = 3;
const TALL = 24;

export function frame(width: number, text: string[], bar: Bar, tall = (process.stdout.rows ?? TALL) >= TALL) {
  const inner = width - 2, room = inner - 4;
  const zones: Zone[] = [];
  const side = line('│');
  const row = (content: string) => { const c = truncateToWidth(content, room, ''); return `${side}  ${c}${' '.repeat(Math.max(0, room - visibleWidth(c)))}  ${side}`; };

  // Left part
  let left = '', x = INSET;
  const put = (id: Zone['id'], label: string, paint: (s: string) => string) => { zones.push({ from: x, to: x + visibleWidth(label), id }); x += visibleWidth(label); return paint(label); };
  const model = truncateToWidth(bar.model, Math.max(6, room - 34), '…');
  left = put('model', model, dim); x += 3; left += '   ' + put('mode', bar.mode, bar.mode === 'bypass' ? rose : dim);
  const leftEnd = x;
  // Right part. On a narrow screen only the active level stays.
  const button = 5, all = LEVELS.join('   ').length + 3 + button;
  const levels = leftEnd - INSET + 3 + all <= room ? LEVELS : [bar.level];
  const rightWidth = levels.join('   ').length + 3 + button;
  const gap = Math.max(1, room - (leftEnd - INSET) - rightWidth);
  x += gap;
  const right = levels.map((l, i) => { if (i) x += 3; return put(l, l, l === bar.level ? ink : dim); }).join('   ');
  x += 3;
  zones.push({ from: x, to: x + button, id: 'send' });
  const before = ' '.repeat(Math.max(0, room - button));

  const lines = [line(`┌${'─'.repeat(inner)}┐`)];
  if (tall) lines.push(row(''));
  const textAt = lines.length;
  lines.push(...text.map(row));
  lines.push(tall ? row(before + ink('▄'.repeat(button))) : row(''));
  const barAt = lines.length;
  lines.push(row(`${left}${' '.repeat(gap)}${right}   ${solid('  ↑  ')}`));
  if (tall) lines.push(row(before + ink('▀'.repeat(button))));
  lines.push(line(`└${'─'.repeat(inner)}┘`));
  return { lines, zones, textAt, barAt };
}
