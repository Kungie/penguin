// Markdown to elements. What a model writes is text and never becomes HTML.
import { call, h, isMac, native, own, t } from './kit.js';
import { blocks } from './blocks.js';
import { parse } from './marks.js';

const web = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
export const link = (url, text = url) => { const to = web(url); return to ? h('a', { href: to, title: to, onclick(e) { e.preventDefault(); void call('outside', { url: to }).catch(() => {}); } }, own(text)) : own(text); };

const INLINE = /(`+)([\s\S]+?)\1(?!`)|\*\*([^\n]+?)\*\*|(?<![\w*])\*([^\s*][^*\n]*?)\*(?!\w)|(?<!\w)_([^\s_][^_\n]*?)_(?!\w)|~~([^\n]+?)~~|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
function inline(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(own(text.slice(at, m.index)));
    at = m.index + m[0].length;
    if (m[2] !== undefined) out.push(h('code', own(m[2].trim())));
    else if (m[3] !== undefined) out.push(h('b', { style: 'font-weight:500' }, inline(m[3])));
    else if (m[4] ?? m[5]) out.push(...inline(m[4] ?? m[5]));
    else if (m[6]) out.push(h('s', own(m[6])));
    else if (m[7]) out.push(link(m[8], m[7]));
    else if (m[9]) out.push(link(m[9]));
  }
  if (at < text.length) out.push(own(text.slice(at)));
  return out;
}

/** A line that ends early was meant to end there. One that fills the width was only wrapped. */
const early = (l) => / {2}$|\\$/.test(l) || l.trim().length < 64;
function draw(b) {
  switch (b.type) {
    case 'code': return code(b.text, b.lang);
    case 'head': return h(`h${Math.min(3, b.level)}`, inline(b.text));
    case 'rule': return h('hr');
    case 'quote': return h('blockquote', b.kids.map(draw));
    case 'table': { const row = (cell, list) => h('tr', list.map((c, n) => h(b.right[n] ? `${cell}.num` : cell, inline(c)))); return h('div.wide', h('table', row('th', b.head), b.rows.map((r) => row('td', r)))); }
    case 'list': { let at = b.start; const roomy = b.items.some((x) => x.kids.length > 1 && x.kids.some((k, n) => n && k.type !== 'list'));
      return h(`${b.ordered ? 'ol' : 'ul'}${roomy ? '.roomy' : ''}`, { start: b.ordered && b.start !== 1 ? b.start : undefined, style: b.ordered && b.start + b.items.length > 10 ? '--in:2.3em' : undefined }, b.items.map((x) => { const jump = b.ordered && x.n > at; if (jump) at = x.n; at++; return h(x.box === null ? 'li' : `li.tick${x.box ? '.on' : ''}`, { value: jump ? x.n : undefined }, x.kids.map((k, n) => (!n && k.type === 'text' ? h('div', words(k.lines)) : draw(k)))); })); }
    default: return h('p', words(b.lines));
  }
}
const words = (lines) => lines.flatMap((l, n) => [n && (early(lines[n - 1]) ? h('br') : ' '), ...inline(l.trim().replace(/\\$/, ''))].filter(Boolean));
export const markdown = (text) => h('div.say', blocks(text.split('\n')).map(draw));

export const copy = (words) => (isMac ? native('copy', { text: words }) : navigator.clipboard.writeText(words));
/** Code in the font that colors it. Output and plain text stay in one tone. */
const PLAIN = /^(te?xt|plain|plaintext|output|out|log|console|markdown|md)$/;
export function code(words, lang = '') {
  const b = h('button.link.copy', { onclick() { void copy(words); b.textContent = t('Copied'); setTimeout(() => { b.textContent = t('Copy'); }, 1200); } }, 'Copy');
  return h(`div.code${PLAIN.test(lang) ? '.flat' : ''}`, { 'data-lang': lang || undefined }, lang && h('small.lang', own(lang)), h('pre', own(words)), b);
}

/** Lines with - and + in front, or a git diff. One child for each line that `parse` gives. */
export const diff = (text) => h('div.diff', parse(text).map((l) => (l.at ? h('div.at', own(l.text)) : h(l.sign ? `div.${l.sign === '+' ? 'add' : 'cut2'}` : 'div', { 'data-sign': l.sign }, own(l.text || ' ')))));
/** The changed part of an edit, without the lines both sides share at the ends. */
export function edits(list) {
  return list.map(({ oldText = '', newText = '' }) => {
    const a = oldText.split('\n'), b = newText.split('\n'); let from = 0, end = 0;
    while (from < a.length && from < b.length && a[from] === b[from]) from++;
    while (end < a.length - from && end < b.length - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const near = (l) => `  ${l}`, before = a.slice(Math.max(0, from - 2), from).map(near), after = a.slice(a.length - end, a.length - end + 2).map(near);
    return [...before, ...a.slice(from, a.length - end).map((l) => `- ${l}`), ...b.slice(from, b.length - end).map((l) => `+ ${l}`), ...after].join('\n');
  }).join('\n\n');
}
