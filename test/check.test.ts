// The check after an edit, with a real language server: the TypeScript this repository is built with.
import './apart.ts';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { canBox } = await import('../src/features/box.ts'), { check, serverFor, servers, stopServers, told } = await import('../src/features/check.ts');
const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-test-'))), skip = (process.platform !== 'darwin' || !canBox) && 'it only runs in the sandbox of macOS';
after(() => { stopServers(); rmSync(cwd, { recursive: true, force: true }); });
const put = (name: string, text: string) => { writeFileSync(join(cwd, name), text); return check(join(cwd, name), cwd); };

test('an edit shows its errors, also in the file edited before it', { skip }, async () => {
  assert.equal(await put('a.ts', 'export const n: number = "x";'), undefined, 'a project without TypeScript starts nothing'); assert.deepEqual(servers(), []);
  mkdirSync(join(cwd, 'node_modules')); symlinkSync(fileURLToPath(new URL('../node_modules/typescript', import.meta.url)), join(cwd, 'node_modules/typescript')); writeFileSync(join(cwd, 'tsconfig.json'), '{"compilerOptions":{"strict":true,"types":[]}}');
  const bad = await put('a.ts', 'export const n: number = "x";'); assert.equal(told(bad!, cwd), "TypeScript finds 1 error after this edit:\na.ts:1:14 Type 'string' is not assignable to type 'number'. (TS2322)");
  assert.deepEqual((await put('a.ts', 'export const n: number = 1;'))!.faults, []);
  assert.deepEqual((await put('b.ts', 'import { n } from "./a.js";\nexport const m = n + 1;'))!.faults, []);
  assert.deepEqual((await put('a.ts', 'export const k = 1;'))!.faults.map((f) => [f.file, f.line]), [[join(cwd, 'b.ts'), 1]]);
  assert.deepEqual(servers(), ['TypeScript'], 'one server for all of them');
});

test('nothing starts for what cannot be judged, and none outside the folder', { skip }, async () => {
  assert.equal(await put('a.txt', 'x'), undefined); assert.equal(serverFor(join(cwd, 'a.c'), cwd), undefined, 'clangd has to know how the file is built');
  assert.equal(await check(join(homedir(), 'a.ts'), cwd), undefined);
  stopServers(); await new Promise((ok) => setTimeout(ok, 100)); assert.deepEqual(servers(), []);
});

test('a server that ends at once or never answers does not hold up the edit', { skip, timeout: 40_000 }, async () => {
  const lib = join(cwd, 'broken/node_modules/typescript/lib'), at = join(cwd, 'broken'); mkdirSync(lib, { recursive: true }); mkdirSync(join(at, '.git')); writeFileSync(join(lib, '../package.json'), '{"version":"7.0.0"}'); writeFileSync(join(at, 'a.ts'), 'let a = 1');
  writeFileSync(join(lib, 'tsc.js'), 'process.exit(1)'); const from = Date.now(); assert.equal(await check(join(at, 'a.ts'), at), undefined); assert.equal(await check(join(at, 'a.ts'), at), undefined); assert.ok(Date.now() - from < 5000);
});
