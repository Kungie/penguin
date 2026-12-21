import { flat, mix } from './marks.mjs';
const FONT = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
// drawn at 32, scaled to 20 and 44; textLength keeps the width fixed whatever font is installed
export function badges(b) {
  const out = {};
  for (const [kind, text] of [['works-with', 'works with'], ['built-with', 'built with']])
    for (const [t, ink, bg] of [['light', b.inkL, b.white], ['dark', b.inkD, b.bg]]) {
      const H = 32, tw = text.length * 7.2, dim = mix(ink, bg, .62), line = mix(ink, bg, .24), rx = Math.min(b.rad, 16);
      const wh = 18, ww = b.word.w * wh / b.word.h;
      const word = (x, i) => `<g transform="translate(${x} ${(H - wh) / 2}) scale(${(wh / b.word.h).toFixed(4)})">${flat(b.word.one, i, bg, 1)}</g>`;
      const label = (x, f) => `<text x="${x}" y="20.200" font-family="${FONT}" font-size="12" textLength="${tw}" lengthAdjust="spacingAndGlyphs" fill="${f}">${text}</text>`;
      const styles = {
        frame: [12 + tw + 8 + ww + 12, (w) => `<rect x=".5" y=".5" width="${w - 1}" height="31" rx="${rx}" fill="${bg}" stroke="${line}"/>${label(12, dim)}${word(20 + tw, ink)}`],
        cells: [12 + tw + 12 + 12 + ww + 12, (w) => `<rect x=".5" y=".5" width="${w - 1}" height="31" rx="${rx}" fill="${bg}" stroke="${line}"/><path d="M${tw + 24} 0V32" stroke="${line}"/>${label(12, dim)}${word(36 + tw, ink)}`],
        solid: [12 + tw + 8 + ww + 12, (w) => `<rect width="${w}" height="32" rx="${rx}" fill="${ink}"/>${label(12, mix(bg, ink, .66))}${word(20 + tw, bg)}`],
        shields: [10 + tw + 10 + 10 + ww + 10, (w) => `<rect width="${w}" height="32" rx="5" fill="${mix(ink, bg, .16)}"/><path d="M${tw + 20} 0H${w - 5}a5 5 0 0 1 5 5V27a5 5 0 0 1-5 5H${tw + 20}Z" fill="${ink}"/>${label(10, ink)}${word(30 + tw, bg)}`],
      };
      for (const [s, [w0, draw]] of Object.entries(styles)) for (const h of s === 'shields' ? [20] : [20, 32, 44]) {
        const w = Math.ceil(w0);
        out[`${kind}-${s}-${t}-${h}`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 32" width="${Math.round(w * h / 32)}" height="${h}" role="img" aria-label="${text} Penguin">${draw(w)}</svg>`;
      }
    }
  return out;
}
