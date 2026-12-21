// node brand/src/font-clean.mjs <input.ttf>  →  brand/fonts/GeistMonoHighlight.woff2
// Rebuilds a font from an allowlist of tables. Drops every hinting program, so nothing in the file executes
// except the browser's own shaping, and refuses fonts that carry SVG, bitmaps or anything unexpected.
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';

const KEEP = ['COLR', 'CPAL', 'GDEF', 'GPOS', 'GSUB', 'OS/2', 'STAT', 'cmap', 'fvar', 'glyf', 'gvar', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post'];
const DROP = ['cvt ', 'fpgm', 'prep', 'gasp', 'meta'];   // hinting programs and metadata
const TAGS = 'cmap,head,hhea,hmtx,maxp,name,OS/2,post,cvt ,fpgm,glyf,loca,prep,CFF ,VORG,EBDT,EBLC,gasp,hdmx,kern,LTSH,PCLT,VDMX,vhea,vmtx,BASE,GDEF,GPOS,GSUB,EBSC,JSTF,MATH,CBDT,CBLC,COLR,CPAL,SVG ,sbix,acnt,avar,bdat,bloc,bsln,cvar,fdsc,feat,fmtx,fvar,gvar,hsty,just,lcar,mort,morx,opbd,prop,trak,Zapf,Silf,Glat,Gloc,Feat,Sill'.split(',');

const src = readFileSync(process.argv[2]);
if (src.readUInt32BE(0) !== 0x00010000) throw new Error('not a plain TrueType file');
const T = {};
for (let i = 0, n = src.readUInt16BE(4); i < n; i++) {
  const o = 12 + i * 16, tag = src.toString('latin1', o, o + 4), off = src.readUInt32BE(o + 8), len = src.readUInt32BE(o + 12);
  if (off + len > src.length) throw new Error(`${tag} runs past the end`);
  if (KEEP.includes(tag)) T[tag] = Buffer.from(src.subarray(off, off + len)); else if (!DROP.includes(tag)) throw new Error(`unexpected table ${tag}`);
}
for (const t of KEEP) if (!T[t]) throw new Error(`missing ${t}`);

// glyf: cut the instruction bytes out of every glyph
const long = T.head.readInt16BE(50), N = T.maxp.readUInt16BE(4), at = (g) => long ? T.loca.readUInt32BE(g * 4) : T.loca.readUInt16BE(g * 2) * 2;
const parts = [], loca = Buffer.alloc((N + 1) * 4); let pos = 0, cut = 0;
for (let g = 0; g < N; g++) {
  loca.writeUInt32BE(pos, g * 4);
  let b = T.glyf.subarray(at(g), at(g + 1)); if (!b.length) continue;
  const nc = b.readInt16BE(0);
  if (nc >= 0) { const p = 10 + nc * 2, k = b.readUInt16BE(p); cut += k; b = Buffer.concat([b.subarray(0, p), Buffer.from([0, 0]), b.subarray(p + 2 + k)]); }
  else { b = Buffer.from(b); let p = 10, f; do { f = b.readUInt16BE(p); if (b.readUInt16BE(p + 2) >= N) throw new Error('bad component'); b.writeUInt16BE(f & ~0x0100, p); p += 4 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 64 ? 4 : f & 128 ? 8 : 0); } while (f & 32); cut += b.length - p; b = b.subarray(0, p); }
  const pad = (4 - b.length % 4) % 4; parts.push(b, Buffer.alloc(pad)); pos += b.length + pad;
}
loca.writeUInt32BE(pos, N * 4); T.glyf = Buffer.concat(parts); T.loca = loca; T.head.writeInt16BE(1, 50);
for (let o = 14; o <= 26; o += 2) T.maxp.writeUInt16BE(o === 14 ? 1 : 0, o);   // no zones, stack or storage left to describe

const tags = Object.keys(T).sort((a, b) => a < b ? -1 : 1), sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) { let v = 0; for (let k = 0; k < 4; k++) v = v * 256 + (b[i + k] ?? 0); s = (s + v) >>> 0; } return s; };
T.head.writeUInt32BE(0, 8);
const e = Math.floor(Math.log2(tags.length)), hd = Buffer.alloc(12 + tags.length * 16); hd.writeUInt32BE(0x00010000, 0); hd.writeUInt16BE(tags.length, 4); hd.writeUInt16BE(16 << e, 6); hd.writeUInt16BE(e, 8); hd.writeUInt16BE(tags.length * 16 - (16 << e), 10);
let off = hd.length; tags.forEach((t, i) => { const o = 12 + i * 16; hd.write(t, o, 'latin1'); hd.writeUInt32BE(sum(T[t]), o + 4); hd.writeUInt32BE(off, o + 8); hd.writeUInt32BE(T[t].length, o + 12); off += (T[t].length + 3) & ~3; });
const body = () => Buffer.concat([hd, ...tags.flatMap((t) => [T[t], Buffer.alloc((4 - T[t].length % 4) % 4)])]);
T.head.writeUInt32BE((0xB1B0AFBA - sum(body())) >>> 0, 8);

// woff2 container, tables stored untransformed
const b128 = (n) => { const o = [n & 127]; while ((n = Math.floor(n / 128))) o.unshift((n & 127) | 128); return Buffer.from(o); };
const order = tags.filter((t) => t !== 'loca').flatMap((t) => t === 'glyf' ? ['glyf', 'loca'] : [t]);
const dir = Buffer.concat(order.map((t) => { const k = TAGS.indexOf(t); return Buffer.concat([Buffer.from([(k < 0 ? 63 : k) | (t === 'glyf' || t === 'loca' ? 0xC0 : 0)]), k < 0 ? Buffer.from(t, 'latin1') : Buffer.alloc(0), b128(T[t].length)]); }));
const raw = Buffer.concat(order.map((t) => T[t]));
const z = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
const h = Buffer.alloc(48), len = 48 + dir.length + z.length, total = (len + 3) & ~3;
h.write('wOF2', 0); h.writeUInt32BE(0x00010000, 4); h.writeUInt32BE(total, 8); h.writeUInt16BE(order.length, 12); h.writeUInt32BE(off, 16); h.writeUInt32BE(z.length, 20); h.writeUInt16BE(1, 24);
const out = Buffer.concat([h, dir, z, Buffer.alloc(total - len)]);
writeFileSync(new URL('../fonts/GeistMonoHighlight.woff2', import.meta.url), out);
const sha = (b) => createHash('sha256').update(b).digest('hex');
console.log(`in   ${src.length} bytes  sha256 ${sha(src)}\nout  ${out.length} bytes  sha256 ${sha(out)}\nremoved ${cut} bytes of glyph programs and ${DROP.join(' ')}; ${N} glyphs kept`);
