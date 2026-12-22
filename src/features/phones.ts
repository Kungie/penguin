// Phones on this machine: iPhone simulators through Xcode's simctl (taps through idb, where it is installed), Android through adb.
// Places on the screen are thousandths of its width and height, so they hold whatever size the picture has.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

export type Phone = { id: string; name: string; kind: 'iphone' | 'android'; on: boolean; taps: boolean };

const found = (name: string) => (process.env.PATH ?? '').split(delimiter).filter(Boolean).map((d) => join(d, name)).find((f) => existsSync(f));
let xcode: string | undefined;
const simctl = () => found('simctl') ?? (process.platform !== 'darwin' ? undefined : (xcode ??= (() => { try { const f = join(execFileSync('/usr/bin/xcode-select', ['-p'], { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(), 'usr/bin/simctl'); return existsSync(f) ? f : undefined; } catch { return undefined; } })()));
const adb = () => found('adb') ?? [process.env.ANDROID_HOME, process.env.HOME && join(process.env.HOME, 'Library/Android/sdk')].filter(Boolean).map((d) => join(d!, 'platform-tools/adb')).find((f) => existsSync(f));
export const tools = () => ({ iphone: !!simctl(), android: !!adb(), taps: !!found('idb') });

const run = (bin: string | undefined, args: string[], ms = 20_000) => new Promise<Buffer>((ok, no) => {
  if (!bin) return no(new Error('The tool for this phone is not installed'));
  execFile(bin, args, { timeout: ms, maxBuffer: 40e6, encoding: 'buffer' }, (e, out, err) => (e ? no(new Error(String(err).trim().split('\n').at(-1)?.slice(0, 300) || e.message)) : ok(out)));
});
const words = async (bin: string | undefined, args: string[], ms?: number) => String(await run(bin, args, ms));

export async function phones(): Promise<Phone[]> {
  const out: Phone[] = [], ios = simctl(), droid = adb(), taps = !!found('idb');
  if (ios) for (const [os, list] of Object.entries<any[]>(JSON.parse(await words(ios, ['list', 'devices', 'available', '-j'])).devices)) if (/iOS/.test(os)) for (const d of list) out.push({ id: d.udid, name: d.name, kind: 'iphone', on: d.state === 'Booted', taps });
  if (droid) for (const l of (await words(droid, ['devices', '-l'])).split('\n').slice(1)) { const m = /^(\S+)\s+device\b(.*)/.exec(l); if (m) out.push({ id: m[1]!, name: (/model:(\S+)/.exec(m[2]!)?.[1] ?? m[1]!).replaceAll('_', ' '), kind: 'android', on: true, taps: true }); }
  return out.sort((a, b) => Number(b.on) - Number(a.on));
}
/** One that is there, by its id or name; with no name, the first that runs. Ids go to other programs, so only known ones pass. */
export async function phone(id?: unknown): Promise<Phone> {
  const all = await phones(), p = id ? all.find((x) => x.id === id) ?? all.find((x) => x.name === id) : all.find((x) => x.on);
  if (!p) throw new Error(id ? 'That phone is not there' : 'No phone is running'); return p;
}

export async function look(p: Phone): Promise<{ type: string; data: string }> {
  if (p.kind === 'android') return { type: 'image/png', data: (await run(adb(), ['-s', p.id, 'exec-out', 'screencap', '-p'])).toString('base64') };
  const dir = mkdtempSync(join(tmpdir(), 'penguin-')), file = join(dir, 's.jpg');
  try { await run(simctl(), ['io', p.id, 'screenshot', '--type=jpeg', file]); return { type: 'image/jpeg', data: readFileSync(file).toString('base64') }; } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The size its own tools count in. */
async function size(p: Phone): Promise<[number, number]> {
  if (p.kind === 'android') { const m = [...(await words(adb(), ['-s', p.id, 'shell', 'wm', 'size'])).matchAll(/(\d+)x(\d+)/g)].at(-1); if (m) return [Number(m[1]), Number(m[2])]; }
  else { const s = JSON.parse(await words(found('idb'), ['describe', '--udid', p.id, '--json'])).screen_dimensions; if (s) return [s.width_points ?? s.width / s.density, s.height_points ?? s.height / s.density]; }
  throw new Error('The phone does not say how large it is');
}

/** What is on the screen as words, one element a line. This can be masked; a picture cannot. */
export async function read(p: Phone): Promise<string> {
  const [w, h] = await size(p), at = (x: number, y: number) => `${Math.round(x / w * 1000)},${Math.round(y / h * 1000)}`;
  if (p.kind === 'iphone') return JSON.parse(await words(found('idb'), ['ui', 'describe-all', '--udid', p.id])).filter((e: any) => e.AXLabel || e.AXValue).map((e: any) => `${e.type ?? 'Element'} "${[e.AXLabel, e.AXValue].filter(Boolean).join(': ')}" ${at(e.frame.x + e.frame.width / 2, e.frame.y + e.frame.height / 2)}`).join('\n') || 'Nothing to read';
  const plain = (s: string) => s.replace(/&(lt|gt|quot|apos|amp|#(\d+));/g, (_, n, d) => (d ? String.fromCodePoint(Number(d)) : ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as any)[n]));
  const xml = await words(adb(), ['-s', p.id, 'exec-out', 'uiautomator', 'dump', '/dev/tty']), out: string[] = [];
  for (const [node] of xml.matchAll(/<node [^>]*>/g)) { const a = (n: string) => plain(new RegExp(` ${n}="([^"]*)"`).exec(node)?.[1] ?? ''), b = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(a('bounds')), text = a('text') || a('content-desc'); if (text && b) out.push(`${a('class').split('.').at(-1)} "${text}" ${at((Number(b[1]) + Number(b[3])) / 2, (Number(b[2]) + Number(b[4])) / 2)}`); }
  return out.join('\n') || 'Nothing to read';
}

export type Act = { action: string; x?: number; y?: number; x2?: number; y2?: number; text?: string };
/** adb hands its words to a shell on the phone. */
const q = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
export async function act(p: Phone, a: Act): Promise<void> {
  const text = String(a.text ?? '');
  const part = (v: unknown) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Error('A place is a number from 0 to 1000'); return n / 1000; };
  const droid = (...args: string[]) => run(adb(), ['-s', p.id, 'shell', ...args]), sim = (...args: string[]) => run(simctl(), args, 120_000);
  const idb = (what: string, ...args: string[]) => { const f = found('idb'); if (!f) throw new Error('Taps and typing on an iPhone simulator need idb'); return run(f, ['ui', what, '--udid', p.id, ...args]); };
  const place = async (...v: unknown[]) => { const s = await size(p); return v.map((n, i) => String(Math.round(part(n) * s[i % 2]!))); };
  if (a.action === 'start') { if (p.kind === 'iphone' && !p.on) await sim('boot', p.id); return; }
  if (!p.on) throw new Error('That phone is off');
  switch (a.action) {
    case 'tap': { const at = await place(a.x, a.y); await (p.kind === 'android' ? droid('input', 'tap', ...at) : idb('tap', ...at)); return; }
    case 'swipe': { const at = await place(a.x, a.y, a.x2, a.y2); await (p.kind === 'android' ? droid('input', 'swipe', ...at, '250') : idb('swipe', ...at, '--duration', '0.25')); return; }
    case 'type': if (!text) return; await (p.kind === 'android' ? droid('input', 'text', q(text.replaceAll(' ', '%s'))) : idb('text', '--', text)); return;
    case 'home': await (p.kind === 'android' ? droid('input', 'keyevent', '3') : idb('button', 'HOME')); return;
    case 'back': if (p.kind !== 'android') throw new Error('An iPhone has no back button. Swipe from the left edge'); await droid('input', 'keyevent', '4'); return;
    case 'open': {
      if (!/^[a-z][\w+.-]*:\S+$/i.test(text)) throw new Error('An address starts with its kind, such as https:');
      await (p.kind === 'android' ? droid('am', 'start', '-a', 'android.intent.action.VIEW', '-d', q(text)) : sim('openurl', p.id, text)); return;
    }
    case 'install': {
      if (!text.startsWith('/') || !existsSync(text) || !(p.kind === 'android' ? /\.apk$/ : /\.(?:app|ipa)\/?$/).test(text)) throw new Error(p.kind === 'android' ? 'Give the full path of an .apk' : 'Give the full path of an .app');
      await (p.kind === 'android' ? run(adb(), ['-s', p.id, 'install', '-r', text], 180_000) : sim('install', p.id, text)); return;
    }
    case 'launch': if (!/^[\w.-]+$/.test(text) || text.startsWith('-')) throw new Error('Give the id of the app, such as com.example.app'); await (p.kind === 'android' ? droid('monkey', '-p', text, '-c', 'android.intent.category.LAUNCHER', '1') : sim('launch', p.id, text)); return;
    default: throw new Error('Not something a phone does');
  }
}
