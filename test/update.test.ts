// A new version is taken only when all of it fits, and it goes in place in one step. GitHub here is a small local server.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

process.env.WADDLE_HOME ??= mkdtempSync(join(homedir(), '.waddle-test-'));
const { newer, Updater } = await import('../src/app/update.ts');

test('only a higher plain version is newer', () => {
  for (const [a, b] of [['0.1.1', '0.1.0'], ['v0.2.0', '0.1.9'], ['1.0.0', '0.99.99'], ['0.1.10', '0.1.9']] as const) assert.ok(newer(a, b), `${a} ${b}`);
  for (const [a, b] of [['0.1.0', '0.1.0'], ['0.0.9', '0.1.0'], ['0.2.0-beta', '0.1.0'], ['', '0.1.0'], ['../1.0.0', '0.1.0']] as const) assert.ok(!newer(a, b), `${a} ${b}`);
});

const skip = process.platform !== 'darwin' && 'Mac only';
let box = '', zip: Buffer, release: any, base = '', asked: { url: string; agent: string }[] = [];
const server = createServer((q, r) => { asked.push({ url: q.url!, agent: String(q.headers['user-agent']) }); if (q.url === '/latest') r.end(JSON.stringify(release)); else r.end(zip); });
/** A small real app, signed like the real one. */
const make = (at: string, version: string, id = 'dev.waddle.app') => {
  const app = join(at, 'Waddle.app'), c = join(app, 'Contents'); rmSync(app, { recursive: true, force: true }); mkdirSync(join(c, 'MacOS'), { recursive: true });
  execFileSync('/bin/cp', ['/usr/bin/true', join(c, 'MacOS/Waddle')]);
  writeFileSync(join(c, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>Waddle</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`);
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', app], { stdio: 'ignore' });
  return app;
};
const offer = (version: string, app: string) => {
  const file = join(box, 'offer.zip'); rmSync(file, { force: true }); execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', app, file]); zip = readFileSync(file);
  release = { tag_name: `v${version}`, assets: [{ name: `Waddle-${process.arch}.zip`, digest: `sha256:${createHash('sha256').update(zip).digest('hex')}`, browser_download_url: `${base}/files/Waddle.zip` }] };
};
const versionOf = (app: string) => /String<\/key><string>([\d.]+)/.exec(readFileSync(join(app, 'Contents/Info.plist'), 'utf8'))?.[1];
const setup = () => { const states: string[] = [], parts: number[] = [], bundle = make(join(box, 'Applications'), '0.1.0'), dir = join(box, 'update'); asked = []; return { states, parts, bundle, dir, u: new Updater(bundle, (x) => { states.push(x.state); if (x.part !== undefined) parts.push(x.part); }, { latest: `${base}/latest`, files: `${base}/files/` }, '0.1.0', dir) }; };

before(async () => { box = mkdtempSync(join(homedir(), '.waddle-test-')); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(server.address() as any).port}`; });
after(() => { server.close(); rmSync(box, { recursive: true, force: true }); rmSync(process.env.WADDLE_HOME!, { recursive: true, force: true }); });

test('a new version is loaded, checked and put in place at the end', { skip }, async () => {
  const { u, states, parts, bundle, dir } = setup(); offer('0.2.0', make(join(box, 'new'), '0.2.0'));
  await u.check();
  assert.deepEqual(states.filter((s, i) => s !== states[i - 1]), ['checks', 'loads', 'opens', 'ready']); assert.equal(parts[0], 0); assert.equal(parts.at(-1), 100, 'the whole way is told'); assert.deepEqual(parts, [...parts].sort((a, b) => a - b)); assert.equal(versionOf(bundle), '0.1.0', 'nothing changes while Waddle runs');
  assert.ok(asked.every((a) => a.agent === 'Waddle'), 'GitHub is told nothing about this Mac');
  assert.equal(u.install(), true); assert.equal(versionOf(bundle), '0.2.0'); execFileSync('/usr/bin/codesign', ['--verify', '--strict', bundle]);
  assert.equal(u.install(), false, 'only once');
  await new Updater(bundle, () => {}, undefined, '0.2.0', dir).cleared; assert.ok(!existsSync(dir), 'the old app is gone after the next start');
});

test('the old app comes back when the new one cannot be moved in', { skip }, async () => {
  const { u, bundle, dir } = setup(); offer('0.2.0', make(join(box, 'new'), '0.2.0')); await u.check();
  rmSync(join(dir, 'new'), { recursive: true });
  assert.equal(u.install(), false); assert.equal(versionOf(bundle), '0.1.0');
  const next = new Updater(bundle, () => {}, undefined, '0.1.0', dir); assert.equal(next.now.state, 'failed'); assert.equal(next.now.next, '0.2.0'); assert.match(next.now.text!, /disk image/);
  await next.cleared; assert.equal(new Updater(bundle, () => {}, undefined, '0.1.0', dir).now.state, 'none', 'it is said once');
});

test('the same version and an older one are left alone', { skip }, async () => {
  for (const v of ['0.1.0', '0.0.9']) { const { u } = setup(); offer(v, make(join(box, 'new'), v)); await u.check(); assert.equal(u.now.state, 'none'); assert.equal(asked.length, 1); }
});

test('what does not fit is thrown away', { skip }, async () => {
  const bad: [string, () => void][] = [
    ['another digest', () => { offer('0.2.0', make(join(box, 'new'), '0.2.0')); release.assets[0].digest = `sha256:${'0'.repeat(64)}`; }],
    ['no digest', () => { offer('0.2.0', make(join(box, 'new'), '0.2.0')); delete release.assets[0].digest; }],
    ['another place', () => { offer('0.2.0', make(join(box, 'new'), '0.2.0')); release.assets[0].browser_download_url = `${base}/elsewhere/Waddle.zip`; }],
    ['another app', () => offer('0.2.0', make(join(box, 'new'), '0.2.0', 'com.example.other'))],
    ['another version inside', () => offer('0.2.0', make(join(box, 'new'), '0.1.5'))],
    ['changed after signing', () => { const app = make(join(box, 'new'), '0.2.0'); writeFileSync(join(app, 'Contents/MacOS/Waddle'), 'echo other'); offer('0.2.0', app); }],
    ['no file for this Mac', () => { offer('0.2.0', make(join(box, 'new'), '0.2.0')); release.assets[0].name = 'Waddle-other.zip'; }],
  ];
  for (const [name, set] of bad) { const { u, bundle, dir } = setup(); set(); await u.check(); assert.equal(u.now.state, 'failed', name); assert.ok(u.now.text, name); assert.equal(u.install(), false, name); assert.equal(versionOf(bundle), '0.1.0', name); assert.ok(!existsSync(dir), name); }
});

test('without an installed app nothing is asked', async () => {
  const states: string[] = [], u = new Updater(undefined, (x) => states.push(x.state)); await u.check(); assert.equal(u.now.state, 'off'); assert.deepEqual(states, []);
});
