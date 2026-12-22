// The terminal: what a program writes, as lines on a screen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore plain JavaScript for the window
import { keyOf, tone, VT, widthOf } from '../src/app/web/vt.js';

const screen = (t: any) => t.lines.map((l: any) => t.text(l));

test('lines wrap, scroll away and are kept', () => {
  const t = new VT(5, 3); t.write('hello world\r\n1\r\n2\r\n3');
  assert.deepEqual(screen(t), ['1', '2', '3']); assert.deepEqual(t.past.map((l: any) => t.text(l)), ['hello', ' worl', 'd']);
  const small = new VT(10, 2, { keep: 3 }); for (let i = 0; i < 9; i++) small.write(`${i}\r\n`);
  assert.equal(small.past.length, 3); assert.equal(small.dropped, 5);
});
test('the cursor moves, parts are cleared, lines are put in and taken out', () => {
  const t = new VT(10, 4); t.write('one\r\ntwo\r\nthree\r\nfour\x1b[2;2H\x1b[K\x1b[3;1H\x1b[M');
  assert.deepEqual(screen(t), ['one', 't', 'four', '']);
  t.write('\x1b[1;1H\x1b[2L\x1b[1;1Habcdef\x1b[1;3H\x1b[2P\x1b[1@'); assert.deepEqual(screen(t), ['ab ef', '', 'one', 't']);
  t.write('\x1b[2J\x1b[H\x1b[2;3r\x1b[2;1Ha\r\nb\r\nc'); assert.deepEqual(screen(t), ['', 'b', 'c', '']);
});
test('a full screen program leaves the old screen as it was', () => {
  const t = new VT(10, 3); t.write('$ vim\x1b[?1049h\x1b[Hfile\x1b[?1h\x1b[?25l'); assert.deepEqual(screen(t), ['file', '', '']); assert.ok(t.alt && t.arrows && !t.shown);
  t.resize(12, 4); t.write('\x1b[?1049l'); assert.deepEqual(screen(t), ['$ vim', '', '', '']); assert.equal(t.x, 5);
});
test('a sequence that comes in pieces is one sequence, and questions are answered', () => {
  let said = '', name = ''; const t = new VT(20, 3, { answer: (s: string) => { said += s; }, title: (s: string) => { name = s; } });
  for (const c of 'a\x1b[31mb\x1b[0m\x1b]0;~/code\x07\x1b[6n😀é') t.write(c);
  assert.equal(t.text(t.lines[0]), 'ab😀é'); assert.equal(t.lines[0].a[1].fg, 1); assert.equal(t.lines[0].a[2].fg, null);
  assert.equal(said, '\x1b[1;3R'); assert.equal(name, '~/code'); assert.equal(widthOf('漢'.codePointAt(0)!), 2); assert.equal(t.x, 5);
});
test('keys and colors', () => {
  const k = (key: string, more = {}) => keyOf({ key, ...more }, false);
  assert.equal(k('c', { ctrlKey: true }), '\x03'); assert.equal(k('ArrowUp'), '\x1b[A'); assert.equal(keyOf({ key: 'ArrowUp' }, true), '\x1bOA'); assert.equal(k('a'), undefined); assert.equal(k('Tab', { shiftKey: true }), '\x1b[Z');
  assert.equal(tone(1), 'rose'); assert.equal(tone(null), null); assert.equal(tone(244), 'dim'); assert.equal(tone([0, 200, 80]), 'local'); assert.equal(tone([0, 60, 20]), 'local-low'); assert.equal(tone([90, 140, 255]), 'mask');
});
