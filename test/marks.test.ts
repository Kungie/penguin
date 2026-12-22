import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: the window's code is plain JavaScript.
import * as marks from '../src/app/web/marks.js';

const { letter, mark, parse, place } = marks as any;

const git = (at: string, ...lines: string[]) => ['diff --git a/src/login.js b/src/login.js', 'index 1..2 100644', '--- a/src/login.js', '+++ b/src/login.js', at, ...lines, ''].join('\n');
const first = git('@@ -10,4 +10,5 @@ export function login() {', ' const a = 1;', '-const b = 2;', '+const b = 3;', '+const c = 4;', ' }', '\\ No newline at end of file');

test('a git diff gives each line its number in the file', () => {
  const lines = parse(first);
  assert.deepEqual(lines.map((l: any) => [l.at ? '@' : l.sign, l.n]), [['@', undefined], ['', 10], ['-', 11], ['+', 11], ['+', 12], ['', 13], ['', undefined], ['', undefined]]);
  assert.equal(lines[0].text, 'line 10  export function login() {');
  assert.equal(lines[3].text, 'const b = 3;');
});

test('text with signs in front keeps its words and takes no comments', () => {
  const lines = parse('- old\n+ new');
  assert.deepEqual(lines, [{ sign: '-', text: 'old' }, { sign: '+', text: 'new' }]);
});

test('a comment finds its line again, or says that it is gone', () => {
  const m = mark('src/login.js', parse(first), 4);
  const moved = parse(git('@@ -10,4 +30,5 @@', '+const c = 4;', ' x', '+const b = 3;', '+const c = 4;', ' }'));
  assert.equal(moved[place(m, moved)].n, 33);
  assert.equal(place(m, parse(git('@@ -10,4 +10,4 @@', ' const a = 1;', '+const c = 5;', ' }'))), -1);
  // A bracket somewhere else is not the same line.
  const end = mark('src/login.js', parse(first), 5);
  assert.equal(place(end, parse(git('@@ -90,2 +90,3 @@', ' other();', '+more();', ' }'))), -1);
});

test('all comments go out as one message, by file and line', () => {
  const lines = parse(first), write = (file: string, i: number, words: string) => ({ ...mark(file, lines, i), words });
  assert.equal(letter([write('src/login.js', 4, ' why? '), write('b.js', 1, 'keep'), write('src/login.js', 2, 'bring this back')]), [
    'Comments on the changes:',
    'src/login.js line 11, removed\n- const b = 2;\nbring this back',
    'src/login.js line 12\n+ const c = 4;\nwhy?',
    'b.js line 10\n  const a = 1;\nkeep',
  ].join('\n\n'));
});
