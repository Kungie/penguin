// node brand/src/font-check.mjs
// Does the highlight font show every character as itself? Real source files are laid out in the theme Penguin uses,
// then every cell is compared with the official Geist Mono and must look most like the character that was typed.
import { readFileSync, readdirSync } from 'node:fs';
import { chrome } from './chrome.mjs';
const here = new URL('.', import.meta.url), font = readFileSync(new URL('../fonts/GeistMonoHighlight.woff2', here)).toString('base64');
const chars = [...Array(95)].map((_, i) => String.fromCharCode(32 + i)).concat([...'çğıöşüÇĞİÖŞÜ']);
const texts = { alphabet: chars.map((c) => ` ${c} `).join('').match(/.{1,90}/g).join('\n') };
for (const f of readdirSync(here)) if (f.endsWith('.mjs') && f !== 'words.mjs') readFileSync(new URL(f, here), 'utf8').split('\n').map((l) => l.slice(0, 200)).forEach((l, i) => { const k = `${f}:${Math.floor(i / 60) * 60 + 1}`; texts[k] = (texts[k] === undefined ? '' : texts[k] + '\n') + l; });
const W = 24, H = 56, c = await chrome(), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const css = 'margin:0;font-size:40px;line-height:56px;white-space:pre;font-kerning:none;-webkit-font-smoothing:antialiased;color:#000';
const draw = async (t, fam, head) => { const L = t.split('\n'), w = W * Math.max(...L.map((l) => l.length)), h = H * L.length;
  return 'data:image/png;base64,' + (await c.shot(`<!doctype html><meta charset="utf-8">${head}<pre style='${css};${fam}'>${esc(t)}</pre><style>body{margin:0;width:max-content}</style>`, w, h)).toString('base64'); };
const G = ['font-family:"Geist Mono"', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400&display=block">'];
const M = ['font-family:H;font-variation-settings:"THME" 6;font-palette:dark', `<style>@font-face{font-family:H;src:url(data:font/woff2;base64,${font}) format("woff2")}</style>`];
const ref = await draw(chars.join(''), ...G);
let cells = 0, bad = 0, worst = 0;
for (const [name, t] of Object.entries(texts)) {
  const img = await draw(t, ...M);
  const r = await c.run(`<!doctype html><meta charset="utf-8"><script>window.A=${JSON.stringify({ ref, img, t, chars, W, H }).replaceAll('<', '\\u003c')}</script>`, async function () {
    const { ref, img, t, chars, W, H } = window.A;
    const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
    const cell = (im, r, i) => { const v = []; for (let y = 0; y < H; y += 2) for (let a = 0; a < W; a += 2) { let s = 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += im.data[((r * H + y + q) * im.width + i * W + a + p) * 4 + 3] || 0; v.push(s / 1020); } return v; };
    const R = await load(ref), I = await load(img), refs = chars.map((_, i) => cell(R, 0, i)), wrong = {}; let n = 0, worst = 0, colors = new Set();
    for (let k = 0; k < I.data.length; k += 4) if (I.data[k + 3] === 255) colors.add(I.data.slice(k, k + 3).join());
    t.split('\n').forEach((l, r) => [...l].forEach((ch, i) => { if (!chars.includes(ch)) return; n++; const v = cell(I, r, i); let m = 1e9, b; refs.forEach((q, k) => { let s = 0; for (let j = 0; j < v.length; j++) s += (v[j] - q[j]) ** 2; if (s < m) { m = s; b = chars[k]; } }); if (b !== ch) wrong[`${ch} → ${b}`] = (wrong[`${ch} → ${b}`] || 0) + 1; worst = Math.max(worst, m); }));
    return { n, wrong, worst, colors: [...colors], gray: [...colors].every((c) => new Set(c.split(',')).size === 1) };
  });
  if (r.n < [...t].filter((x) => chars.includes(x)).length) throw new Error(`${name}: only ${r.n} cells read`);
  cells += r.n; worst = Math.max(worst, r.worst); const k = Object.keys(r.wrong); bad += k.length;
  if (k.length || !r.gray) console.log(name, r.wrong, r.gray ? '' : r.colors);
  if (name === 'alphabet' || name === 'marks.mjs:1') console.log(name, 'tones', r.colors.join(' '));
}
await c.close();
console.log(`${cells} cells, worst distance ${worst.toFixed(1)}: ${bad ? `${bad} kinds of mismatch` : 'every character is shown as itself'}`); process.exitCode = bad ? 1 : 0;
