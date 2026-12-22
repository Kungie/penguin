// The picture behind the icons in the window of the disk image: mac/disk.tiff, at one and two pixels per point.
// Where things stand is in mac/disk.mjs. Run it again after a change there: node brand/src/disk.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, FLOOR, FOLDER, HEIGHT, WIDTH } from '../../mac/disk.mjs';
import { chrome } from './chrome.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url)), font = readFileSync(join(root, 'src/app/web/fonts/outfit-latin-wght-normal.woff2')).toString('base64');
// The logo's own shape (48 by 60) as lines, standing on the floor with its belly around the folder.
const k = 5.25, x = (v) => FOLDER.x + (v - 24) * k, y = (v) => FLOOR + (v - 60) * k, r = (v) => v * k;
const lines = [`M${x(0)} ${FLOOR}V${y(24)}A${r(24)} ${r(24)} 0 0 1 ${x(48)} ${y(24)}V${FLOOR}`, `M${x(10)} ${FLOOR}V${y(40)}A${r(14)} ${r(14)} 0 0 1 ${x(38)} ${y(40)}V${FLOOR}`, `M${x(18)} ${y(13)}H${x(30)}L${x(24)} ${y(20)}Z`];
const from = APP.x + 72, to = x(0) - 28;
// Finder writes the names in black over a picture, light or dark mode. On #000 they are gone, and these stand above them.
const names = [[APP, 'Penguin'], [FOLDER, 'Applications']].map(([at, name]) => `<p style="left:${at.x - 80}px">${name}</p>`).join('');
const html = `<style>@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${font});font-weight:100 900}
body{margin:0;background:#000;font:400 14px/20px Outfit;color:#838383}svg{position:absolute;inset:0}div{position:absolute;left:40px;top:36px}p{position:absolute;margin:0;top:${FLOOR + 5}px;width:160px;text-align:center;color:#f1f1f1}b{display:block;font:500 24px/30px Outfit;color:#f1f1f1;margin-bottom:8px}</style>
<svg width="${WIDTH}" height="${HEIGHT}" fill="none"><g stroke="#313131">${lines.map((d) => `<path d="${d}"/>`).join('')}</g>
<path d="M${from} ${APP.y + 0.5}H${to - 6}" stroke="#838383"/><path d="M${to - 7} ${APP.y - 5.5}V${APP.y + 6.5}L${to} ${APP.y + 0.5}Z" fill="#f1f1f1"/></svg>
<div><b>Drag Penguin to Applications</b>The first time, macOS asks. Allow it in<br>System Settings, Privacy &amp; Security</div>${names}`;
const c = await chrome(), work = mkdtempSync(join(tmpdir(), 'penguin-disk-'));
try {
  const files = [1, 2].map((s) => join(work, `${s}.png`));
  for (const s of [1, 2]) { writeFileSync(files[s - 1], await c.shot(html, WIDTH, HEIGHT, s)); execFileSync('sips', ['-s', 'dpiWidth', 72 * s, '-s', 'dpiHeight', 72 * s, files[s - 1]], { stdio: 'ignore' }); }
  execFileSync('tiffutil', ['-cathidpicheck', ...files, '-out', join(work, 'both.tiff')], { stdio: 'ignore' });
  execFileSync('tiffutil', ['-lzw', join(work, 'both.tiff'), '-out', join(root, 'mac/disk.tiff')], { stdio: 'ignore' });
} finally { await c.close(); rmSync(work, { recursive: true, force: true }); }
