// Levels, as others see them: the number in a small box under the bird. Every ten levels the box gets a richer frame.
import { h, raw } from './kit.js';
import { on, S } from './state.js';
import { icon, speciesOf } from './species.js';

const NAMES = ['Hatchling', 'Fledgling', 'Swimmer', 'Diver', 'Deep diver', 'Legend'];
/** 0 to 5: which frame a level has earned. */
const tier = (level) => Math.min(5, Math.floor((level || 0) / 10));
export const rank = (level) => NAMES[tier(level)];
/** Your own agents' level, or nothing when levels are hidden. */
export const mine = (bird) => (S.settings.levels ? S.levels?.[bird]?.level ?? 0 : 0);
const box = (level, own) => h(`span.lvl.r${tier(level)}`, { title: `Level ${level}  ${rank(level)}`, 'data-own': own }, h('span', String(level)));
/** A bird, and its level under it. `own` keeps the number current while you work. */
export const badge = (bird, size, { level = 0, tone, own } = {}) => h('span.rank', { style: `--c:var(--${tone ?? speciesOf(bird).tone})` }, raw(icon(bird, size, tone)), level ? box(level, own ? bird : null) : null);
export const myBadge = (bird, size, tone) => badge(bird, size, { level: mine(bird), tone, own: true });
on('levels', () => { for (const x of document.querySelectorAll('.lvl[data-own]')) { const l = mine(x.dataset.own); if (l && x.textContent !== String(l)) x.replaceWith(box(l, x.dataset.own)); } });
