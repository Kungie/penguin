// Levels, as others see them: the number in a small box under the bird. Every ten levels the box gets a richer frame.
import { h, raw, t } from './kit.js';
import { on, S } from './state.js';
import { icon, speciesOf } from './species.js';

const NAMES = ['Hatchling', 'Fledgling', 'Swimmer', 'Diver', 'Deep diver', 'Legend'];
/** 0 to 5: which frame a level has earned. */
const tier = (level) => Math.min(5, Math.floor((level || 0) / 10));
export const rank = (level) => NAMES[tier(level)];
/** The level of one of your agents, or of `you`. Nothing when it is hidden. */
export const mine = (id) => (S.settings.levels && (id !== 'you' || S.settings['levels.you']) ? S.levels?.[id]?.level ?? 0 : 0);
export const toneOf = (id) => (id === 'you' ? S.settings.tone ?? 'ink' : speciesOf(id).tone);
const box = (level, own) => h(`span.lvl.r${tier(level)}`, { title: `Level ${level}  ${rank(level)}`, 'data-own': own }, h('span', String(level)));
/** A bird, and its level under it. `own` keeps the number current while you work. */
export const badge = (bird, size, { level = 0, tone, own } = {}) => h('span.rank', { style: `--c:var(--${tone ?? speciesOf(bird).tone})` }, raw(icon(bird, size, tone)), level ? box(level, own === true ? bird : own ?? null) : null);
/** Your own level alone, in your tone. */
export const myLevel = () => mine('you') > 0 && h('span', { style: `display:inline-flex;flex:none;--c:var(--${toneOf('you')})` }, box(mine('you'), 'you'));
/** You, as you stand in the chat and before friends. */
export const me = (size) => badge(S.settings.bird ?? 'emperor', size, { level: mine('you'), tone: toneOf('you'), own: 'you' });
/** The way to the next level: a line that fills, and how much of it is done. */
export const way = (id, words) => { const l = S.levels?.[id]; return l && h('div.way', { 'data-way': id, title: l.next ? `${l.at} of ${l.next} to level ${l.level + 1}` : 'The last level' }, h('i', { style: `--c:var(--${toneOf(id)})` }, h('u', { style: `width:${l.next ? l.at / l.next * 100 : 100}%` })), words && h('span.dim', rank(l.level))); };
export const myBadge = (bird, size, tone) => badge(bird, size, { level: mine(bird), tone, own: true });
on('levels', () => {
  for (const x of document.querySelectorAll('.way[data-way]')) { const l = S.levels[x.dataset.way], u = x.querySelector('u'); if (!l || !u) continue; u.style.width = `${l.next ? l.at / l.next * 100 : 100}%`; x.title = t(l.next ? `${l.at} of ${l.next} to level ${l.level + 1}` : 'The last level'); const s = x.querySelector('span'); if (s) s.textContent = t(rank(l.level)); }
  for (const x of document.querySelectorAll('.lvl[data-own]')) { const l = mine(x.dataset.own); if (l && x.textContent !== String(l)) x.replaceWith(box(l, x.dataset.own)); }
});
