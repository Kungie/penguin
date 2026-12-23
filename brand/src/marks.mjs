// The five marks and wordmarks. Marks sit on a 12-unit grid and are 60 units high.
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
const EGG = 'M8 0C12.300 0 16 6.700 16 12A8 8 0 0 1 0 12C0 6.700 3.700 0 8 0Z'; // 16 × 20

const arch = { id: '01-arch', name: 'Arch',
  mark: { w: 48, h: 60,
    two: `<path d="M10 60V40A14 14 0 0 1 38 40V60Z" fill="{s}"/><path fill-rule="evenodd" d="M0 60V24A24 24 0 0 1 48 24V60H38V40A14 14 0 0 0 10 40V60ZM18 13H30L24 20Z" fill="{i}"/>`,
    one: `<path fill-rule="evenodd" d="M0 60V24A24 24 0 0 1 48 24V60H38V40A14 14 0 0 0 10 40V60ZM18 13H30L24 20Z" fill="{i}"/>` },
  word: word('01-arch', (cx, y0, y1, w) => { const a = w * .66, h = a * 1.16; y1 -= 3; return { top: y1 - h, body: `<path d="M${n2(cx - a)} ${n2(y1 - h)}H${n2(cx + a)}L${n2(cx)} ${n2(y1)}Z" fill="{d}"/>` }; }) };

const P = 'M0 60V20A20 20 0 0 1 20 0H40L60 20H40A20 20 0 0 1 20 40V60ZM20 14A6 6 0 1 0 20 26A6 6 0 1 0 20 14Z';
const beak = { id: '02-beak', name: 'Beak',
  mark: { w: 60, h: 60,
    two: `<path d="M20 40A20 20 0 0 1 40 60H20Z" fill="{s}"/><path fill-rule="evenodd" d="${P}" fill="{i}"/>`,
    one: `<path fill-rule="evenodd" d="${P}" fill="{i}"/>` },
  word: word('02-beak') };

const BACK = 'M7 17A14 14 0 0 1 34 10L48 16.500H34C22 25 18 42 22 60H0C0 44 7 34 7 17ZM21.500 10.500a2.300 2.300 0 1 0 .01 0Z', BELLY = 'M34 20C47 28 47 48 38 60H26C22 44 25 29 34 20Z';
const emperor = { id: '03-emperor', name: 'Emperor',
  mark: { w: 48, h: 60,
    two: `<path d="${BELLY}" fill="{s}"/><path fill-rule="evenodd" d="${BACK}" fill="{i}"/>`,
    one: `<path fill-rule="evenodd" d="${BACK}" fill="{i}"/>` },
  word: word('03-emperor') };

const A = 'M0 60V18A18 18 0 0 1 18 0A18 18 0 0 1 31 5.600A30 30 0 0 0 20 30V60Z', B = 'M24 60V32A20 20 0 0 1 44 12A20 20 0 0 1 53 14.100A30 30 0 0 0 44 36V60Z', C = 'M48 60V36A12 12 0 0 1 72 36V60Z';
const huddle = { id: '04-huddle', name: 'Huddle',
  mark: { w: 72, h: 60,
    two: `<path d="${A}" fill="{s}"/><path d="${B}" fill="{.6}"/><path d="${C}" fill="{i}"/>`,
    one: `<path d="${A}${B}${C}" fill="{i}"/>` },
  word: word('04-huddle') };

const CURL = 'M36 60H24A24 24 0 0 1 0 36V20A20 20 0 0 1 20 0H42L60 14H40A24 24 0 0 0 14 38A22 22 0 0 0 36 60Z';
const brood = { id: '05-brood', name: 'Brood',
  mark: { w: 60, h: 60,
    two: `<path transform="translate(20 19) scale(2.05)" d="${EGG}" fill="{s}"/><path d="${CURL}" fill="{i}"/>`,
    one: `<path d="${CURL}" fill="{i}"/>` },
  word: word('05-brood', (cx, y0, y1, w) => { const k = w * 1.02 / 16; y1 -= 4; return { top: y1 - 20 * k, body: `<path transform="translate(${n2(cx - 8 * k)} ${n2(y1 - 20 * k)}) scale(${n2(k)})" d="${EGG}" fill="{d}"/>` }; }) };

export const MARKS = [arch, beak, emperor, huddle, brood];
const hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
export const mix = (a, b, t) => '#' + hex(a).map((v, k) => Math.round(v * t + hex(b)[k] * (1 - t)).toString(16).padStart(2, '0')).join('');
// flat: solid greys against a ground. clear: one ink at several opacities.
export const flat = (body, ink, bg, sh) => body.replaceAll('{i}', ink).replaceAll('{s}', mix(ink, bg, sh)).replace(/\{(\.\d+)\}/g, (_, o) => mix(ink, bg, +o));
export const clear = (body, ink, sh) => body.replaceAll('{i}', ink).replace(/fill="\{(s|\.\d+)\}"/g, (_, o) => `fill="${ink}" fill-opacity="${o === 's' ? sh : o}"`);
export const svg = ({ w, h }, body, { pad = 0, bg, W, H, px } = {}) => {
  const vw = W ?? w + pad * 2, vh = H ?? h + pad * 2, tx = (vw - w) / 2, ty = (vh - h) / 2, k = px ? px / vh : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n2(vw)} ${n2(vh)}" width="${n2(vw * k)}" height="${n2(vh * k)}">${bg ? `<rect width="${n2(vw)}" height="${n2(vh)}" fill="${bg}"/>` : ''}${tx || ty ? `<g transform="translate(${n2(tx)} ${n2(ty)})">${body}</g>` : body}</svg>`;
};
