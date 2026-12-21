// node brand/src/build.mjs  →  brand/<id>/{index.html,assets,screens,penguin-<id>.zip}
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BRANDS } from './brands.mjs';
import { flat, clear, svg, mix } from './marks.mjs';
import { screen, SCREENS } from './screens.mjs';
import { chrome } from './chrome.mjs';
import { page } from './page.mjs';
import { badges } from './badges.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const skipPng = process.argv.includes('--html');
const c = skipPng ? null : await chrome();

for (const b of BRANDS) {
  const dir = `${root}${b.id}`, A = {};
  if (!skipPng) rmSync(dir, { recursive: true, force: true });
  mkdirSync(`${dir}/assets/badges`, { recursive: true }); mkdirSync(`${dir}/screens`, { recursive: true });
  const themes = { light: [b.inkL, b.white, b.shL], dark: [b.inkD, b.bg, b.shD] };
  const png = {};
  const add = (name, body, h) => { A[name] = body; if (h) png[name] = h; };
  for (const [t, [ink, bg, sh]] of Object.entries(themes)) {
    add(`logo-${t}`, svg(b.mark, flat(b.mark.two, ink, bg, sh)), 960);
    add(`logo-simple-${t}`, svg(b.mark, clear(b.mark.one, ink, sh)), 960);
    add(`logo-square-${t}`, svg(b.mark, flat(b.mark.two, ink, bg, sh), { bg, W: 108, H: 108 }), 1024);
    add(`logo-transparent-${t}`, svg(b.mark, clear(b.mark.two, ink, sh)), 960);
    add(`avatar-${t}`, svg(b.mark, flat(b.mark.two, ink, bg, sh), { bg, W: 132, H: 132 }), 1024);
    add(`wordmark-${t}`, svg(b.word, flat(b.word.two, ink, bg, sh)), 480);
    add(`wordmark-simple-${t}`, svg(b.word, clear(b.word.one, ink, sh)), 480);
    add(`wordmark-transparent-${t}`, svg(b.word, clear(b.word.two, ink, sh)), 480);
  }
  for (const [n, s] of Object.entries(A)) {
    if (!n.startsWith('avatar')) writeFileSync(`${dir}/assets/${n}.svg`, s);
    if (c && png[n]) {
      const [, w, h] = s.match(/viewBox="0 0 (\S+) (\S+)"/).map(Number), H = png[n], W = Math.round(w * H / h);
      writeFileSync(`${dir}/assets/${n}.png`, await c.shot(`<!doctype html><style>*{margin:0}svg{display:block;width:${W}px;height:${H}px}</style>${s}`, W, H));
    }
  }
  const B = badges(b);
  for (const [n, s] of Object.entries(B)) writeFileSync(`${dir}/assets/badges/${n}.svg`, s);
  if (c) for (const [k] of SCREENS) writeFileSync(`${dir}/screens/${k}.png`, await c.shot(screen(b, k), 1440, 900, 2));
  const short = b.id.slice(3);
  writeFileSync(`${dir}/index.html`, page(b, A, B, BRANDS));
  rmSync(`${dir}/penguin-${short}.zip`, { force: true });
  execFileSync('zip', ['-qrX', `penguin-${short}.zip`, 'assets', 'screens'], { cwd: dir });
  console.log(b.id, Object.keys(A).length, 'assets', Object.keys(B).length, 'badges');
}
await c?.close();
writeFileSync(`${root}../index.html`, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Penguin</title><style>
*{box-sizing:border-box;margin:0}body{background:#0c0c0c;color:#f1f1f1;min-height:100vh;display:grid;grid-template-columns:repeat(5,1fr);color-scheme:dark}
a{display:grid;grid-template-rows:1fr auto;padding:32px;border-left:1px solid #232323;color:inherit;transition:background .2s}a:first-child{border:0}a:hover,a:focus-visible{background:#171717;outline:0}
svg{display:block;max-width:100%}a>svg:first-child{height:auto;width:clamp(56px,8vw,120px);align-self:center;justify-self:center}a>svg:last-child{height:auto;width:min(100%,150px)}
@media(max-width:800px){body{grid-template-columns:1fr;grid-auto-rows:minmax(120px,1fr)}a{grid-template:none;grid-template-columns:88px 1fr;gap:24px;align-items:center;border:0;border-top:1px solid #232323;padding:20px 28px}a>svg:first-child{width:auto;height:64px;justify-self:start}}
</style></head><body>${BRANDS.map((b) => `<a href="brand/${b.id}/index.html" aria-label="${b.name}">${svg(b.mark, flat(b.mark.two, b.inkD, '#0c0c0c', b.shD), { px: 120 })}${svg(b.word, flat(b.word.two, b.inkD, '#0c0c0c', b.shD), { px: 36 })}</a>`).join('')}</body></html>
`);
