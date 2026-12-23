// Effects for the extremes, and three things a penguin hides. All of it stops with "Reduce motion".
import { $, h, raw } from './kit.js';
import { S } from './state.js';
import { notice } from './composer.js';
import { rank, toneOf } from './ranks.js';
import { icon, SPECIES, speciesOf } from './species.js';

export const still = () => S.settings.motion === true || matchMedia('(prefers-reduced-motion: reduce)').matches;

// Snow: 90 small squares, 30 times a second, and nothing at all while the window is hidden.
let flakes = null, timer = 0;
export function snow(want) {
  want = want && !still();
  if (want === !!flakes) return;
  const c = $('#fx'), g = c.getContext('2d');
  if (!want) { clearInterval(timer); flakes = null; g.clearRect(0, 0, c.width, c.height); c.width = c.height = 1; return; }
  const fit = () => { c.width = innerWidth; c.height = innerHeight; };
  const ink = getComputedStyle(document.body).color;
  fit(); flakes = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), size: Math.random() < 0.25 ? 3 : 2, speed: 0.0008 + Math.random() * 0.0016, sway: Math.random() * 7 }));
  timer = setInterval(() => {
    if (document.hidden) return;
    if (c.width !== innerWidth || c.height !== innerHeight) fit();
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = ink;
    const t = Date.now() / 1400;
    for (const f of flakes) { f.y += f.speed; if (f.y > 1) { f.y = -0.01; f.x = Math.random(); } g.globalAlpha = f.size === 3 ? 0.4 : 0.22; g.fillRect(Math.round(f.x * c.width + Math.sin(t + f.sway) * 9), Math.round(f.y * c.height), f.size, f.size); }
  }, 33);
}

/** A line runs over the composer in the tone of what was just chosen. */
export function sweep(tone) {
  if (still()) return;
  const el = h('i', { style: `position:absolute;left:-1px;top:-1px;height:1px;width:calc(100% + 2px);background:var(--${tone});transform-origin:0 0` });
  $('.box').append(el);
  el.animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.55 }, { transform: 'scaleX(1)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => el.remove();
}

/** Squares fly off an agent that reached a level. A new frame gets three times as many, and a line in words. */
export function levelUp(id, level) {
  const el = [...document.querySelectorAll(`${id === 'you' ? '.you .lvl[data-own="you"]' : `.agent[data-bird="${id}"] .lvl`}`)].at(-1), big = level % 10 === 0;
  if (big) notice(id === 'you' ? `You reached level ${level}: ${rank(level)}` : `${speciesOf(id).name} reached level ${level}: ${rank(level)}`, toneOf(id));
  if (!el || still()) return;
  const r = el.getBoundingClientRect(), tones = level === 50 ? ['cloud', 'rose', 'violet', 'mask', 'local'] : [toneOf(id)];
  for (let i = 0, n = big ? 36 : 12; i < n; i++) {
    const a = i / n * Math.PI * 2, far = (big ? 54 : 30) * (0.7 + Math.random() * 0.6), size = i % 3 ? 3 : 5;
    const s = h('i', { style: `position:fixed;left:${r.x + r.width / 2 - 2}px;top:${r.y + r.height / 2 - 2}px;width:${size}px;height:${size}px;background:var(--${tones[i % tones.length]});pointer-events:none;z-index:31` });
    document.body.append(s);
    s.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.round(Math.cos(a) * far)}px,${Math.round(Math.sin(a) * far)}px)`, opacity: 1, offset: 0.6 }, { transform: `translate(${Math.round(Math.cos(a) * far * 1.1)}px,${Math.round(Math.sin(a) * far + 26)}px)`, opacity: 0 }], { duration: (big ? 1300 : 800) + Math.random() * 300, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => s.remove();
  }
}

const bird = (id, size, css, tone = 'ink') => { const el = raw(icon(id, size)); el.style.cssText = `position:absolute;color:var(--${tone});pointer-events:none;z-index:4;${css}`; return el; };

/** 1. "noot noot": a penguin crosses the composer on its belly. */
function slide() {
  const box = $('.box'), el = bird('emperor', 40, 'bottom:100%;left:0');
  box.append(el);
  if (still()) return setTimeout(() => el.remove(), 1200);
  const w = box.clientWidth;
  el.animate([{ transform: 'translate(-10px,0)' }, { transform: `translate(${w * 0.12}px,0) rotate(-6deg)`, offset: 0.14 }, { transform: `translate(${w * 0.2}px,9px) rotate(90deg)`, offset: 0.24, easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: `translate(${w - 62}px,9px) rotate(90deg)`, offset: 0.78 }, { transform: `translate(${w - 50}px,0) rotate(0deg)`, offset: 0.88 }, { transform: `translate(${w - 40}px,0)`, opacity: 1, offset: 0.96 }, { transform: `translate(${w - 40}px,0)`, opacity: 0 }], { duration: 3000 }).onfinish = () => el.remove();
}
/** 2. The march: all five species, one behind the other, along the bottom of the window. */
export function march() {
  if ($('.march')) return;
  const el = h('div.march', { style: 'position:fixed;left:0;bottom:0;display:flex;gap:26px;align-items:flex-end;z-index:31;pointer-events:none;color:var(--ink)' });
  Object.keys(SPECIES).forEach((id, i) => { const b = raw(icon(id, id === 'little' ? 30 : 46)); b.style.transformOrigin = '50% 100%'; el.append(b); if (!still()) b.animate([{ transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }], { duration: 300, direction: 'alternate', iterations: Infinity, delay: -i * 90, easing: 'ease-in-out' }); });
  document.body.append(el);
  if (still()) return setTimeout(() => el.remove(), 2500);
  el.animate([{ transform: `translateX(-${el.offsetWidth + 20}px)` }, { transform: `translateX(${innerWidth + 20}px)` }], { duration: 9000 + innerWidth * 3 }).onfinish = () => el.remove();
}
/** 3. Seven clicks on the wordmark: an egg, and what is in it. */
let clicks = 0, last = 0, egging = false;
export function peck(brand) {
  clicks = Date.now() - last < 900 ? clicks + 1 : 1; last = Date.now();
  if (clicks < 7 || egging) return;
  clicks = 0; egging = true;
  const nest = h('div', { style: `position:absolute;left:calc(100% + 40px);bottom:-9px;width:30px;height:36px;z-index:4;pointer-events:none` }), egg = raw('<svg width="30" height="36" viewBox="0 0 30 36" fill="currentColor"><g class="top"><path d="M15 2C8 2 3 12 3 20l5-3 4 4 4-4 4 4 4-4 3 3C27 12 22 2 15 2Z"/></g><path d="M3 21c0 8 5 13 12 13s12-5 12-13l-3-3-4 4-4-4-4 4-4-4Z"/></svg>');
  nest.append(egg); brand.append(nest);
  const chick = bird('little', 26, 'left:2px;bottom:0', 'mask'), done = () => { nest.remove(); egging = false; };
  if (still()) { egg.replaceWith(chick); return setTimeout(done, 2500); }
  egg.animate([0, -8, 8, -8, 8, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 500, iterations: 3 }).onfinish = () => {
    egg.querySelector('.top').animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(3px,-9px) rotate(24deg)', opacity: 0 }], { duration: 420, fill: 'forwards' });
    nest.prepend(chick); chick.animate([{ transform: 'translateY(8px)' }, { transform: 'translateY(-4px)' }, { transform: 'none' }], { duration: 420 });
    setTimeout(() => { egg.remove(); chick.style.transformOrigin = '50% 100%'; const hop = chick.animate([{ transform: 'rotate(-7deg)' }, { transform: 'rotate(7deg)' }], { duration: 240, direction: 'alternate', iterations: 12 }); hop.onfinish = () => { chick.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).onfinish = done; }; }, 600);
  };
}
const CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let keyed = 0;
export const konami = (e) => { keyed = e.key === CODE[keyed] ? keyed + 1 : e.key === CODE[0] ? 1 : 0; if (keyed === CODE.length) { keyed = 0; march(); } };
export function egg(words) {
  if (/^noot[ -]?noot[.!]*$/i.test(words)) return slide(), true;
  if (words === '/march') return march(), true;
  return false;
}
