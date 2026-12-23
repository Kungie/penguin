// The mark and the wordmark. The mark sits on a 12-unit grid and is 60 units high.
// {i} = ink, {s} = shade, {.6} = ink at 60%.
import { WORDS } from './words.mjs';
const n2 = (x) => +x.toFixed(3);

// The letters are one typeface; a dot on an i is taken from the mark.
function word(id, tittle) {
  const w = WORDS[id], [x0, y0, x1, y1] = w.dot?.box ?? [], cx = (x0 + x1) / 2;
  let y = w.y, dot = w.dot ? `<path d="${w.dot.d}" fill="{d}"/>` : '';
  if (tittle && w.dot) { const t = tittle(cx, y0, y1, x1 - x0); dot = t.body; y = Math.min(y, t.top); }
  const h = w.y + w.h - y, wrap = (c) => `<g transform="translate(${n2(-w.x)} ${n2(-y)})"><path d="${w.letters}" fill="{i}"/>${dot.replaceAll('{d}', c)}</g>`;
  return { w: w.w, h: n2(h), font: w.font, two: wrap('{.5}'), one: wrap('{i}') };
}

const arch = { id: '01-arch', name: 'Arch',
  mark: { w: 48, h: 60,
    two: `<path d="M10 60V40A14 14 0 0 1 38 40V60Z" fill="{s}"/><path fill-rule="evenodd" d="M0 60V24A24 24 0 0 1 48 24V60H38V40A14 14 0 0 0 10 40V60ZM18 13H30L24 20Z" fill="{i}"/>`,
    one: `<path fill-rule="evenodd" d="M0 60V24A24 24 0 0 1 48 24V60H38V40A14 14 0 0 0 10 40V60ZM18 13H30L24 20Z" fill="{i}"/>` },
  word: word('01-arch', (cx, y0, y1, w) => { const a = w * .66, h = a * 1.16; y1 -= 3; return { top: y1 - h, body: `<path d="M${n2(cx - a)} ${n2(y1 - h)}H${n2(cx + a)}L${n2(cx)} ${n2(y1)}Z" fill="{d}"/>` }; }) };

export const MARKS = [arch];
const hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
export const mix = (a, b, t) => '#' + hex(a).map((v, k) => Math.round(v * t + hex(b)[k] * (1 - t)).toString(16).padStart(2, '0')).join('');
// flat: solid greys against a ground. clear: one ink at several opacities.
export const flat = (body, ink, bg, sh) => body.replaceAll('{i}', ink).replaceAll('{s}', mix(ink, bg, sh)).replace(/\{(\.\d+)\}/g, (_, o) => mix(ink, bg, +o));
export const clear = (body, ink, sh) => body.replaceAll('{i}', ink).replace(/fill="\{(s|\.\d+)\}"/g, (_, o) => `fill="${ink}" fill-opacity="${o === 's' ? sh : o}"`);
export const svg = ({ w, h }, body, { pad = 0, bg, W, H, px } = {}) => {
  const vw = W ?? w + pad * 2, vh = H ?? h + pad * 2, tx = (vw - w) / 2, ty = (vh - h) / 2, k = px ? px / vh : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n2(vw)} ${n2(vh)}" width="${n2(vw * k)}" height="${n2(vh * k)}">${bg ? `<rect width="${n2(vw)}" height="${n2(vh)}" fill="${bg}"/>` : ''}${tx || ty ? `<g transform="translate(${n2(tx)} ${n2(ty)})">${body}</g>` : body}</svg>`;
};
