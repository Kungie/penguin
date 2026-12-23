// Every language says the same things: same keys, same blanks, same shortcuts, and the guide in full.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SPEC } from '../src/settings.ts';

const web = new URL('../src/app/web/', import.meta.url), codes = (SPEC as any[]).find((s) => s.key === 'language').options.map((o: any) => (Array.isArray(o) ? o[0] : o.value ?? o)).filter((c: string) => c !== 'en');
const read = (code: string): Record<string, string> => JSON.parse(readFileSync(new URL(`lang/${code}.json`, web), 'utf8'));
const blanks = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join(), keys = (s: string) => (s.match(/[⌘⇧⌥]+\S*/g) ?? []).sort().join();

test('ten languages, each with every text of the others', () => {
  assert.equal(codes.length, 10); const all = new Set(codes.flatMap((c: string) => Object.keys(read(c))));
  for (const c of codes) {
    const said = read(c); assert.deepEqual([...all].filter((k) => !((k as string) in said)), [], c);
    for (const [k, v] of Object.entries(said)) { assert.ok(v.trim(), `${c}: ${k}`); assert.equal(blanks(v), blanks(k), `${c}: ${k}`); assert.equal(keys(v), keys(k), `${c}: ${k}`); }
  }
});

test('the guide is in every language', () => {
  const code = readFileSync(new URL('guide.js', web), 'utf8'), tours = code.slice(code.indexOf('const TOURS'), code.indexOf('let open')), said = read('tr');
  const texts = [...tours.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replaceAll("\\'", "'")).filter((x) => /^[A-Z]/.test(x) && x.length > 20);
  assert.ok(texts.length > 15); assert.deepEqual(texts.filter((x) => !(x in said)), []);
});
