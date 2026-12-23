// Turns the name in an open-licensed (OFL) typeface into plain paths → words.mjs. Run only to change a typeface.
// The font is read in memory; nothing but the outlines is kept. With an id it changes only that one: node brand/src/outline.mjs 01-arch
import { writeFileSync } from 'node:fs';
const FONTS = { '01-arch': ['Outfit', 600, -.012, 'waddle'], '02-beak': ['Red Hat Display', 700, -.015], '03-emperor': ['Questrial', 400, -.012], '04-huddle': ['Geist Mono', 600, -.05], '05-brood': ['Unbounded', 500, -.02] };
const r1 = (v) => +v.toFixed(2);

function parse(buf) {
  const d = new DataView(buf), T = {};
  for (let i = 0, n = d.getUint16(4); i < n; i++) { const o = 12 + i * 16; T[String.fromCharCode(...new Uint8Array(buf, o, 4))] = d.getUint32(o + 8); }
  const em = d.getUint16(T.head + 18), long = d.getInt16(T.head + 50), nh = d.getUint16(T.hhea + 34);
  const loca = (g) => T.glyf + (long ? d.getUint32(T.loca + g * 4) : d.getUint16(T.loca + g * 2) * 2);
  let sub; for (let i = 0; i < d.getUint16(T.cmap + 2); i++) { const o = T.cmap + d.getUint32(T.cmap + 8 + i * 8); if (d.getUint16(o) === 4) sub = o; }
  const gid = (ch) => { const c = ch.codePointAt(0), n = d.getUint16(sub + 6) / 2; for (let i = 0; i < n; i++) if (d.getUint16(sub + 14 + i * 2) >= c) {
    const s = sub + 16 + n * 2 + i * 2, st = d.getUint16(s), dl = d.getInt16(s + n * 2), ro = s + n * 4, off = d.getUint16(ro);
    if (st > c) return 0; return off ? (d.getUint16(ro + off + (c - st) * 2) + dl) & 65535 : (c + dl) & 65535; } return 0; };
  const contours = (g) => {
    let p = loca(g); if (p === loca(g + 1)) return [];
    const nc = d.getInt16(p); p += 10;
    if (nc < 0) { const out = []; let fl; do {
      fl = d.getUint16(p); const c = d.getUint16(p + 2); p += 4; let x, y; if (fl & 1) { x = d.getInt16(p); y = d.getInt16(p + 2); p += 4; } else { x = d.getInt8(p); y = d.getInt8(p + 1); p += 2; }
      let a = 1, b = 0, e = 0, f = 1; const F = () => { const v = d.getInt16(p) / 16384; p += 2; return v; };
      if (fl & 8) a = f = F(); else if (fl & 64) { a = F(); f = F(); } else if (fl & 128) { a = F(); b = F(); e = F(); f = F(); }
      out.push(...contours(c).map((k) => k.map((q) => ({ x: a * q.x + e * q.y + x, y: b * q.x + f * q.y + y, on: q.on })))); } while (fl & 32); return out; }
    const ends = [...Array(nc)].map((_, i) => d.getUint16(p + i * 2)); p += nc * 2; p += 2 + d.getUint16(p);
    const N = ends.at(-1) + 1, fs = []; while (fs.length < N) { const f = d.getUint8(p++); fs.push(f); if (f & 8) for (let k = d.getUint8(p++); k--;) fs.push(f); }
    const ax = (s, m) => { let v = 0; return fs.map((f) => { if (f & s) { const q = d.getUint8(p++); v += f & m ? q : -q; } else if (!(f & m)) { v += d.getInt16(p); p += 2; } return v; }); };
    const X = ax(2, 16), Y = ax(4, 32); let s = 0; return ends.map((e) => { const c = []; for (; s <= e; s++) c.push({ x: X[s], y: Y[s], on: fs[s] & 1 }); return c; });
  };
  return { em, glyph: (ch) => { const g = gid(ch); return { adv: d.getUint16(T.hmtx + Math.min(g, nh - 1) * 4), cs: contours(g) }; } };
}
const path = (c, f) => { const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: 1 }), pts = []; c.forEach((q, i) => { const n = c[(i + 1) % c.length]; pts.push(q); if (!q.on && !n.on) pts.push(mid(q, n)); });
  while (!pts[0].on) pts.push(pts.shift()); const P = (q) => f(q).map(r1).join(' '); let s = `M${P(pts[0])}`; for (let i = 1; i < pts.length; i++) s += pts[i].on ? `L${P(pts[i])}` : `Q${P(pts[i])} ${P(pts[++i] ?? pts[0])}`; return s + 'Z'; };

const only = process.argv[2], out = only ? { ...(await import('./words.mjs')).WORDS } : {};
for (const [id, [fam, w, track, word = 'penguin']] of Object.entries(FONTS).filter(([id]) => !only || id === only)) {
  const q = `https://fonts.googleapis.com/css2?family=${fam.replaceAll(' ', '+')}${w === 400 ? '' : `:wght@${w}`}`;
  const css = await (await fetch(q, { headers: { 'user-agent': 'node' } })).text();
  const font = parse(await (await fetch(css.match(/url\((\S+?\.ttf)\)/)[1])).arrayBuffer());
  const gl = [...word].map(font.glyph), xh = Math.max(...gl[word.search(/[na]/)].cs.flat().map((p) => p.y)), k = 60 / xh; // x-height = 60
  let x = 0; const letters = []; let dot, l = 1e9, r = -1e9, t = 1e9, b = -1e9;
  gl.forEach((g, i) => { const f = (p) => [(p.x + x) * k, (xh - p.y) * k]; let s = '';
    for (const c of g.cs) { const pts = c.map(f), bx = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
      l = Math.min(l, bx[0]); r = Math.max(r, bx[2]); t = Math.min(t, bx[1]); b = Math.max(b, bx[3]);
      if (word[i] === 'i' && bx[3] <= 0) dot = { d: path(c, f), box: bx.map(r1) }; else s += path(c, f); }
    letters.push(s); x += g.adv + track * font.em; });
  out[id] = { font: fam, x: r1(l), y: r1(t), w: r1(r - l), h: r1(b - t), letters: letters.join(''), dot };
  console.log(id, fam, out[id].w, out[id].h, dot?.box);
}
writeFileSync(new URL('words.mjs', import.meta.url), `// Generated by outline.mjs. x-height is 60 units.\nexport const WORDS = ${JSON.stringify(out, null, 1)};\n`);
