// The phone tools against stand-ins for simctl, idb and adb: no simulator is needed.
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { later } from './windows.ts';

const root = mkdtempSync(join(tmpdir(), 'waddle-phone-')), bin = join(root, 'bin'), log = join(root, 'log');
after(() => rmSync(root, { recursive: true, force: true }));
mkdirSync(bin);
const fake = (name: string, body: string) => { writeFileSync(join(bin, name), `#!${process.execPath}\nconst a = process.argv.slice(2), fs = require('fs'); fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify([${JSON.stringify(name)}, ...a]) + '\\n');\n${body}`); chmodSync(join(bin, name), 0o755); };
fake('simctl', `if (a[0] === 'list') console.log(JSON.stringify({ devices: { 'com.apple.CoreSimulator.SimRuntime.iOS-27-0': [{ udid: 'AAAA', name: 'iPhone 18', state: 'Booted' }, { udid: 'BBBB', name: 'iPad', state: 'Shutdown' }], 'com.apple.CoreSimulator.SimRuntime.watchOS-13-0': [{ udid: 'CCCC', name: 'Watch', state: 'Booted' }] } })); if (a[0] === 'io') fs.writeFileSync(a.at(-1), 'jpeg');`);
fake('idb', `if (a[0] === 'describe') console.log(JSON.stringify({ screen_dimensions: { width: 1200, height: 2400, density: 3, width_points: 400, height_points: 800 } })); if (a[1] === 'describe-all') console.log(JSON.stringify([{ type: 'Button', AXLabel: 'Sign in', frame: { x: 100, y: 380, width: 200, height: 40 } }]));`);
fake('adb', `const s = a.join(' '); if (a[0] === 'devices') console.log('List of devices attached\\nemulator-5554  device product:sdk model:Pixel_9 transport_id:1\\nX1  unauthorized'); if (s.includes('wm size')) console.log('Physical size: 1000x2000'); if (s.includes('screencap')) process.stdout.write('png'); if (s.includes('uiautomator')) console.log('<hierarchy><node class="android.widget.Button" text="Pay &amp; go" content-desc="" bounds="[0,900][1000,1100]" /></hierarchy>');`);
process.env.PATH = [bin, dirname(process.execPath)].join(delimiter); process.env.WADDLE_HOME = join(root, 'home');

const { act, look, phone, phones, read } = await import('../src/features/phones.ts');
const { judge } = await import('../src/features/gate.ts');
const lastRun = () => JSON.parse(readFileSync(log, 'utf8').trim().split('\n').at(-1)!);

test('phones are found, seen, read and used', { todo: later }, async () => {
  assert.deepEqual((await phones()).map((p) => [p.id, p.on]), [['AAAA', true], ['emulator-5554', true], ['BBBB', false]]);
  const ios = await phone('AAAA'), droid = await phone('Pixel 9');
  assert.equal((await look(ios)).data, Buffer.from('jpeg').toString('base64')); assert.equal((await look(droid)).data, Buffer.from('png').toString('base64'));
  assert.equal(await read(ios), 'Button "Sign in" 500,500'); assert.equal(await read(droid), 'Button "Pay & go" 500,500');
  await act(ios, { action: 'tap', x: 500, y: 250 }); assert.deepEqual(lastRun(), ['idb', 'ui', 'tap', '--udid', 'AAAA', '200', '200']);
  await act(droid, { action: 'swipe', x: 500, y: 800, x2: 500, y2: 200 }); assert.deepEqual(lastRun().slice(4), ['input', 'swipe', '500', '1600', '500', '400', '250']);
  await act(droid, { action: 'type', text: "it's; reboot" }); assert.equal(lastRun().at(-1), `'it'\\''s;%sreboot'`, 'nothing typed can become a command');
  await act(ios, { action: 'open', text: 'myapp://home' }); assert.deepEqual(lastRun(), ['simctl', 'openurl', 'AAAA', 'myapp://home']);
  await assert.rejects(act(ios, { action: 'tap', x: 2000, y: 1 }), /0 to 1000/); await assert.rejects(act(ios, { action: 'launch', text: '--help' }), /id of the app/);
  await assert.rejects(act(await phone('BBBB'), { action: 'home' }), /off/); await assert.rejects(phone('CCCC'), /not there/);
});

test('the phone asks, stays still in plan mode', () => {
  const go = (input: object, mode: any = 'ask', allowed = new Set<string>()) => (judge as any)('phone', input, root, mode, allowed).do;
  assert.equal(go({ action: 'list' }), 'allow'); assert.equal(go({ action: 'tap', x: 1, y: 1 }), 'ask'); assert.equal(go({ action: 'tap', x: 1, y: 1 }, 'auto'), 'ask');
  assert.equal(go({ action: 'tap', x: 1, y: 1 }, 'ask', new Set(['phone'])), 'allow'); assert.equal(go({ action: 'look' }, 'plan'), 'block');
});
