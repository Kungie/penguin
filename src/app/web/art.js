// The empty session: an emperor penguin in the snow, drawn with letters. It is worked out here, frame by frame, from a few rounded shapes and one light.
// Nothing runs while the window is hidden, while there is a conversation, or with "Reduce motion".
import { h } from './kit.js';
import { still } from './fx.js';

const RAMP = ' .\':;~=+*xoX#%@', SHADES = [.2, .38, .58, .8, 1], FPS = 14, SIZE = 9.5;
const { sin, cos, min, max, hypot, abs, floor, PI } = Math;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = (v) => v * v * (3 - 2 * v), mix = (a, b, t) => a + (b - a) * t;
const blend = (a, b, k) => { const t = max(k - abs(a - b), 0) / k; return min(a, b) - t * t * k * .25; };
const egg = (x, y, z, a, b, c) => { const n = hypot(x / a, y / b, z / c); return n < 1e-4 ? -min(a, b, c) : n * (n - 1) / hypot(x / (a * a), y / (b * b), z / (c * c)); };
const noise = (x, y) => { const n = sin(x * 127.1 + y * 311.7) * 43758.5453; return n - floor(n); };

const canvas = h('canvas.art', { 'aria-hidden': 'true' });
let timer = 0, born = 0, cols = 0, rows = 0, cw = 5, ch = 10, flakes = [], shown = '';
// Where the pointer is, from -1 to 1. The head follows it slowly.
let aimX = 0, aimY = 0, lookX = 0, lookY = 0, moved = -1e9;
addEventListener('pointermove', (e) => { if (!timer) return; const r = canvas.getBoundingClientRect(); aimX = clamp((e.clientX - r.left - r.width / 2) / 420, -1, 1); aimY = clamp((r.top + r.height * .35 - e.clientY) / 420, -1, 1); moved = performance.now(); }, { passive: true });

// The pose of this moment, read by `body` for every point.
const P = { hs: 0, hc: 1, ns: 0, nc: 1, fs: 0, fc: 1, breath: 0 };
let part = 0;
/** How far a point is from the bird. `part`: 0 body, 1 head, 2 beak, 3 flipper, 4 foot. */
function body(x, y, z) {
  const sx = abs(x);
  let d = blend(egg(x, y + .08, z, .47 + P.breath, .76, .43 + P.breath), egg(x, y - .42, z - .02, .33, .42, .31), .22); part = 0;
  // The head turns on the neck, and nods.
  const hx = x * P.hc - z * P.hs, hz0 = x * P.hs + z * P.hc, hy0 = y - .9, hy = hy0 * P.nc - hz0 * P.ns, hz = hy0 * P.ns + hz0 * P.nc;
  const head = egg(hx, hy - .04, hz - .03, .235, .225, .265); if (head < d) part = 1; d = blend(d, head, .2);
  const t = clamp((hz - .2) / .38), beak = hypot(hx, hy - .03 + t * t * .07, hz - .2 - t * .38) - mix(.062, .014, t); if (beak < d) { d = beak; part = 2; }
  // A flipper hangs from the shoulder and lifts away from the side.
  const ax = sx - .39, ay = y - .4, fx = ax * P.fc + ay * P.fs, fy = -ax * P.fs + ay * P.fc, wing = egg(fx - .04, fy + .43, z + .02, .062, .5, .17); if (wing < d) { d = wing; part = 3; }
  const foot = egg(sx - .2, y + .85, z - .2, .14, .06, .25); if (foot < d) { d = foot; part = 4; }
  const tail = egg(x, y + .76, z + .42, .11, .07, .2); if (tail < d) { d = tail; part = 0; }
  return d;
}
/** How light the bird is here: white in front, a patch behind the ear, black everywhere else. */
function coat(x, y, z) {
  if (part === 2) return .62; if (part === 4) return .3; if (part === 3) return .1;
  const hx = abs(x * P.hc - z * P.hs), hz = x * P.hs + z * P.hc;
  if (y > .7) { const up = (y - .7) / .3, wide = .035 + .06 * sin(clamp(up) * PI * .8 + .4); return hx > .1 && up < 1 && abs(hz - .1 + up * .12) < wide ? mix(.95, .6, up) : .07; }
  const edge = z - .1 + abs(x) * .12 - max(0, y - .3) * .16; return mix(.08, 1, ease(clamp(edge * 9 + .5)));
}

function frame(now) {
  const g = canvas.getContext('2d'), t = now / 1000, light = document.documentElement.dataset.theme === 'light', calm = still();
  const idle = now - moved > 4000, wantX = idle ? sin(t * .37) * .75 + sin(t * .91) * .2 : aimX, wantY = idle ? sin(t * .53) * .25 : aimY;
  lookX += (wantX - lookX) * .12; lookY += (wantY - lookY) * .12;
  const turn = calm ? .55 : .3 * sin(t * .21) + lookX * .3 + .18, hs = calm ? .1 : lookX * .85, nod = calm ? 0 : -lookY * .3;
  // Every eleven seconds it stretches its flippers.
  const beat = t % 11, flap = calm || beat > 1.9 ? 0 : sin(beat / 1.9 * PI) * (.75 + .25 * sin(beat * 15));
  P.hs = sin(hs); P.hc = cos(hs); P.ns = sin(nod); P.nc = cos(nod); P.fs = sin(.1 + flap * 1.05); P.fc = cos(.1 + flap * 1.05); P.breath = calm ? 0 : sin(t * 1.7) * .008;
  const sway = calm ? 0 : sin(t * .9) * .025, ts = sin(turn), tc = cos(turn), ws = sin(sway), wc = cos(sway);
  const tall = rows * ch * .88, unit = tall / 2.12, midX = cols * cw / 2, midY = rows * ch * .5 + unit * .06, floorY = midY + unit * .91;
  const lit = Array.from({ length: SHADES.length }, () => new Array(rows)), cells = new Float32Array(cols * rows);
  const near = calm ? 1 : ease(clamp((now - born) / 1500));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const px = ((c + .5) * cw - midX) / unit, py = (midY - (r + .5) * ch) / unit; let v = 0, hit = false;
    if (abs(px) < 1.05 && py > -1 && py < 1.24) {
      let z = 1.1;
      for (let i = 0; i < 26 && z > -1; i++) {
        const X0 = px * wc - py * ws, Y = px * ws + py * wc, X = X0 * tc - z * ts, Z = X0 * ts + z * tc, d = body(X, Y, Z);
        if (d < .008) {
          const what = part, e = .02, nx = body(X + e, Y, Z) - d, ny = body(X, Y + e, Z) - d, nz = body(X, Y, Z + e) - d, n = hypot(nx, ny, nz) || 1; part = what;
          // Back to the room: the light stands still while the bird turns.
          const wx = (nx * tc + nz * ts) / n, wy = ny / n, wz = (-nx * ts + nz * tc) / n, face = clamp(wz);
          const sun = clamp(wx * -.52 + wy * .5 + wz * .69), rim = (1 - face) ** 2.4, tone = coat(X, Y, Z);
          v = tone * (.16 + sun * .92) + rim * (.34 + .3 * clamp(wx * .8 + wy * .5)) + (tone < .2 ? sun ** 10 * .3 : 0);
          const hx = X * P.hc - Z * P.hs, hz = X * P.hs + Z * P.hc; if (what === 1 && abs(abs(hx) - .165) < .026 && abs(Y - 1) < .024 && hz > .12) v = t % 5.3 < .14 && !calm ? .1 : .95;
          v = clamp(v, .07, 1); hit = true; if (light) v = clamp(1.04 - v * .95, .1, 1); break;
        }
        z -= max(d * .86, .012);
      }
    }
    if (!hit) {
      // Snow on the ground: a pool of light under the bird, with its shadow in it.
      const y = ((r + .5) * ch - floorY) / unit;
      if (y > -.12) { const far = hypot(px * .5, y * 1.8), dark = hypot((px - .3) * 1.35, (y - .03) * 5); v = clamp(1 - far) ** 2 * (.55 + .5 * noise(c, r)) * clamp((y + .12) * 7) * (light ? .6 : .72); v *= light ? 1 + clamp(1 - dark) : 1 - clamp(1 - dark) * .85; if (v < .07) v = 0; }
    }
    cells[r * cols + c] = v;
  }
  for (const f of flakes) {
    if (!calm) { f.y += f.v; f.x += (.05 + sin(t * .6 + f.s) * .09) * f.v * 9; if (f.y >= rows) { f.y = -1; f.x = noise(f.s, t) * cols; } if (f.x >= cols) f.x -= cols; if (f.x < 0) f.x += cols; }
    const at = floor(f.y) * cols + floor(f.x); if (f.y >= 0 && cells[at] !== undefined && (f.near ? cells[at] < .5 : !cells[at])) cells[at] = f.near ? .56 : .2;
  }
  for (let r = 0; r < rows; r++) {
    const line = SHADES.map(() => '');
    for (let c = 0; c < cols; c++) {
      let v = cells[r * cols + c]; if (near < 1 && noise(c + 7, r + 3) > near * 1.05) v = v && noise(c, r + floor(t * 12)) > .93 ? .2 : 0;
      const s = min(SHADES.length - 1, floor(v * SHADES.length)), k = v ? RAMP[min(RAMP.length - 1, 1 + floor(clamp(v + (noise(c * 1.3, r * 1.7) - .5) * .05) * (RAMP.length - 1.01)))] : ' ';
      for (let i = 0; i < SHADES.length; i++) line[i] += i === s ? k : ' ';
    }
    line.forEach((l, i) => { lit[i][r] = l; });
  }
  g.clearRect(0, 0, cols * cw, rows * ch); g.fillStyle = getComputedStyle(canvas).color; g.textBaseline = 'middle';
  lit.forEach((lines, i) => { g.globalAlpha = SHADES[i]; lines.forEach((l, r) => { if (l.trim()) g.fillText(l, 0, (r + .5) * ch); }); });
}

function fit() {
  const w = canvas.clientWidth, tall = canvas.clientHeight, dpr = min(2, devicePixelRatio || 1), size = `${w}x${tall}x${dpr}`; if (size === shown) return w > 0 && tall > 90;
  shown = size; if (!w || tall < 90) return false;
  canvas.width = w * dpr; canvas.height = tall * dpr; const g = canvas.getContext('2d'); g.scale(dpr, dpr); g.font = `${SIZE}px "Reddit Mono", ui-monospace, Menlo, monospace`;
  cw = g.measureText('MMMMMMMMMM').width / 10; ch = SIZE * 1.02; cols = Math.ceil(w / cw); rows = floor(tall / ch);
  flakes = Array.from({ length: Math.round(cols * rows / 70) }, (_, i) => ({ x: noise(i, 1) * cols, y: noise(i, 2) * rows, v: i % 4 ? .1 + noise(i, 3) * .08 : .24 + noise(i, 3) * .1, near: !(i % 4), s: i }));
  return true;
}
const step = () => { if (!document.hidden && canvas.isConnected && fit()) frame(performance.now()); };
/** Starts with the empty session and stops with the first message. */
export function art(on) {
  if (!on) { clearInterval(timer); timer = 0; if (shown) { canvas.width = canvas.height = 1; shown = ''; } return canvas; }
  if (timer) return canvas;
  born = performance.now(); timer = setInterval(() => { if (still()) { const was = shown; if (fit() && shown !== was) frame(9000); } else step(); }, 1000 / FPS);
  void document.fonts.load(`${SIZE}px "Reddit Mono"`).then(() => { shown = ''; }); return canvas;
}
