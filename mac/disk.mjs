// The window of the disk image. Finder reads its size, the picture and the places of the icons from a .DS_Store, written here without Finder, so it also works on a build machine.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const WIDTH = 680, HEIGHT = 400, FLOOR = 330, ICON = 112, APP = { x: 85, y: 285 }, FOLDER = { x: 510, y: 285 };
const BAR = 28; // The title bar counts as part of the window.

/** Makes the disk image `out` from a folder that holds Penguin.app. */
export function image(folder, out) {
  const work = mkdtempSync(join(tmpdir(), 'penguin-image-')), draft = join(work, 'draft.dmg');
  // On build machines the disk is sometimes still busy with the last write.
  const hdiutil = (...args) => { for (let left = 4; ; left--) try { return execFileSync('hdiutil', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }); } catch (e) { if (!left) throw e; execFileSync('sleep', ['10']); } };
  try {
    symlinkSync('/Applications', join(folder, 'Applications')); mkdirSync(join(folder, '.background'));
    cpSync(new URL('disk.tiff', import.meta.url), join(folder, '.background/disk.tiff'));
    hdiutil('create', '-ov', '-volname', 'Penguin', '-srcfolder', folder, '-fs', 'HFS+', '-format', 'UDRW', draft);
    const volume = /\/Volumes\/.*$/m.exec(hdiutil('attach', draft, '-readwrite', '-nobrowse', '-noautoopen'))[0].trim();
    try { arrange(volume, 'Penguin', '.background/disk.tiff'); rmSync(join(volume, '.fseventsd'), { recursive: true, force: true }); execFileSync('sync'); } finally { hdiutil('detach', volume); }
    hdiutil('convert', draft, '-ov', '-format', 'ULMO', '-o', out);
    if (!existsSync(out)) throw new Error('hdiutil made no disk image');
  } finally { rmSync(work, { recursive: true, force: true }); }
}

/** Writes the .DS_Store of a mounted, writable volume. `picture` is a path inside it. */
export function arrange(volume, name, picture) {
  const bookmark = Buffer.from(execFileSync('osascript', ['-l', 'JavaScript', '-e', 'function run([p]) { ObjC.import("Foundation"); return $.NSURL.fileURLWithPath(p).bookmarkDataWithOptionsIncludingResourceValuesForKeysRelativeToURLError(0, $(), $(), null).base64EncodedStringWithOptions(0).js }', join(volume, picture)], { encoding: 'utf8' }), 'base64');
  const look = { arrangeBy: 'none', backgroundColorBlue: 0.047, backgroundColorGreen: 0.047, backgroundColorRed: 0.047, backgroundImageAlias: alias(volume, name, picture), backgroundType: 2, gridOffsetX: 0, gridOffsetY: 0, gridSpacing: 40, iconSize: ICON, labelOnBottom: true, showIconPreview: false, showItemInfo: false, textSize: 13, viewOptionsVersion: 1 };
  const frame = { ContainerShowSidebar: false, ShowPathbar: false, ShowSidebar: false, ShowStatusBar: false, ShowTabView: false, ShowToolbar: false, SidebarWidth: 0, WindowBounds: `{{200, 200}, {${WIDTH}, ${HEIGHT + BAR}}}` };
  writeFileSync(join(volume, '.DS_Store'), store([
    ['.', 'bwsp', 'blob', plist(frame)], ['.', 'icvp', 'blob', plist(look)], ['.', 'pBBk', 'blob', bookmark], ['.', 'vSrn', 'long', 1],
    ['Applications', 'Iloc', 'blob', place(FOLDER)], ['Penguin.app', 'Iloc', 'blob', place(APP)],
  ]));
}

const u32 = (...n) => { const b = Buffer.alloc(4 * n.length); n.forEach((v, i) => b.writeUInt32BE(v >>> 0, 4 * i)); return b; };
const u16 = (...n) => { const b = Buffer.alloc(2 * n.length); n.forEach((v, i) => b.writeUInt16BE(v & 0xffff, 2 * i)); return b; };
const wide = (s) => Buffer.from(s, 'utf16le').swap16();
const place = ({ x, y }) => u32(x, y, 0xffffffff, 0xffff0000);

function plist(o) {
  const v = (x) => (Buffer.isBuffer(x) ? `<data>${x.toString('base64')}</data>` : typeof x === 'boolean' ? `<${x}/>` : typeof x === 'number' ? `<real>${x}</real>` : `<string>${x}</string>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${Object.entries(o).map(([k, x]) => `<key>${k}</key>${v(x)}`).join('')}</dict></plist>`;
  return execFileSync('plutil', ['-convert', 'binary1', '-o', '-', '-'], { input: xml });
}

/** An alias record, version 2: how icvp names the picture. */
function alias(volume, name, picture) {
  const parts = picture.split('/'), file = parts.at(-1), folder = parts.at(-2) ?? name, at = statSync(join(volume, picture)), top = statSync(volume), up = statSync(join(volume, ...parts.slice(0, -1)));
  const mac = (ms) => Math.floor(ms / 1000) + 2082844800, fine = (ms) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(mac(ms)) * 65536n); return b; };
  const text = (s, size) => { const b = Buffer.alloc(size); b[0] = b.write(s, 1, size - 1); return b; };
  const tag = (n, b) => Buffer.concat([u16(n, b.length), b, Buffer.alloc(b.length % 2)]), counted = (s) => Buffer.concat([u16(s.length), wide(s)]);
  const body = Buffer.concat([
    u16(0), text(name, 28), u32(mac(top.birthtimeMs)), Buffer.from('H+'), u16(5), u32(up.ino), text(file, 64), u32(at.ino, mac(at.birthtimeMs), 0, 0), u16(-1, -1), u32(0), u16(0), Buffer.alloc(10),
    tag(0, Buffer.from(folder)), tag(1, u32(up.ino)), tag(2, Buffer.from([name, ...parts].join(':'))), tag(14, counted(file)), tag(15, counted(name)), tag(16, fine(top.birthtimeMs)), tag(17, fine(at.birthtimeMs)), tag(18, Buffer.from(`/${picture}`)), tag(19, Buffer.from(`/Volumes/${name}`)), u16(-1, 0),
  ]);
  return Buffer.concat([u32(0), u16(body.length + 8, 2), body]);
}

/** The .DS_Store file: a small heap of blocks with one page of records, sorted by name and code. */
function store(records) {
  const rows = Buffer.concat(records.map(([name, code, type, value]) => Buffer.concat([u32(name.length), wide(name), Buffer.from(code + type), type === 'blob' ? Buffer.concat([u32(value.length), value]) : u32(value)])));
  const page = Buffer.alloc(4096), head = Buffer.concat([u32(0, records.length), rows]);
  if (head.length > page.length) throw new Error('The .DS_Store does not fit into one page');
  head.copy(page);
  // Three blocks: 0 the list of blocks, 1 the header of the tree, 2 the page. An address is its place with the power of its size in the last five bits.
  const free = Array.from({ length: 32 }, (_, p) => ((p >= 6 && p <= 10) || (p >= 13 && p <= 30) ? u32(1, 2 ** p) : u32(0)));
  const list = Buffer.alloc(2048); Buffer.concat([u32(3, 0, 2048 | 11, 32 | 5, 4096 | 12), Buffer.alloc(4 * 253), u32(1), Buffer.from('\x04DSDB'), u32(1), ...free]).copy(list);
  const out = Buffer.alloc(4 + 8192);
  Buffer.concat([u32(1), Buffer.from('Bud1'), u32(2048, 2048, 2048), Buffer.from('0000100c0000008700002000000000000', 'hex').subarray(0, 16)]).copy(out);
  u32(2, 0, records.length, 1, 4096).copy(out, 4 + 32); list.copy(out, 4 + 2048); page.copy(out, 4 + 4096);
  return out;
}
