// The filled context on the website: the arches and the counts of an example session. The share of each arch is right for its count.
// Same shapes as `arches` in src/app/web/side.js. It writes between the two marks in site/index.html; the words there are written by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url)), W = 299, H = 190;
const count = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n < 1000 ? `${Math.round(n)}` : `${+(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k`);
const arch = (k) => { const w = Math.max(6, W * k) - 1, hi = Math.max(6, H * k), x = (W - w) / 2, r = Math.min(w / 2, hi), f = (v) => +v.toFixed(2); return `M${f(x)} ${H}V${f(H - hi + r)}A${f(w / 2)} ${f(r)} 0 0 1 ${f(x + w)} ${f(H - hi + r)}V${H}Z`; };

const size = 1e6, rings = [['rules', 26e3], ['notes', 54e3], ['near', 310e3], ['far', 230e3]].map(([id, tokens]) => ({ id, tokens }));

export function huddle() {
  const used = rings.reduce((n, r) => n + r.tokens, 0), page = at('site/index.html');
  let sum = 0;
  const parts = rings.map((r) => { sum += r.tokens; return `    <path data-ring="${r.id}" d="${arch(Math.min(0.985, Math.sqrt(sum / size)))}"/>`; }).reverse();
  const svg = `<svg class="arches" viewBox="0 0 ${W} ${H + 1}" aria-hidden="true">\n${parts.join('\n')}\n    <path class="edge" d="${arch(0.998)}"/>\n  </svg>`;
  const say = { ...Object.fromEntries(rings.map((r) => [r.id, count(r.tokens)])), free: count(size - used), used: count(used), size: count(size) };
  let html = readFileSync(page, 'utf8').replace(/(<!-- huddle -->)[\s\S]*?(<!-- \/huddle -->)/, (_, a, b) => `${a}\n  ${svg}\n  ${b}`);
  for (const [k, v] of Object.entries(say)) html = html.replace(new RegExp(`(<span data-count="${k}">)[^<]*`), (_, a) => a + v);
  writeFileSync(page, html);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) huddle();
