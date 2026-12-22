// Markdown to elements. What a model writes is text and never becomes HTML.
import { call, h, isMac, native } from './kit.js';
import { parse } from './marks.js';

const web = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
export const link = (url, text = url) => { const to = web(url); return to ? h('a', { href: to, title: to, onclick(e) { e.preventDefault(); void call('outside', { url: to }).catch(() => {}); } }, text) : text; };

const INLINE = /(`+)([\s\S]+?)\1(?!`)|\*\*([^\n]+?)\*\*|(?<![\w*])\*([^\s*][^*\n]*?)\*(?!\w)|(?<!\w)_([^\s_][^_\n]*?)_(?!\w)|~~([^\n]+?)~~|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
function inline(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[2] !== undefined) out.push(h('code', m[2].trim()));
    else if (m[3] !== undefined) out.push(h('b', { style: 'font-weight:500' }, inline(m[3])));
    else if (m[4] ?? m[5]) out.push(...inline(m[4] ?? m[5]));
    else if (m[6]) out.push(h('s', m[6]));
    else if (m[7]) out.push(link(m[8], m[7]));
    else if (m[9]) out.push(link(m[9]));
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

export function markdown(text) {
  const root = h('div.say'), lines = text.split('\n');
  for (let i = 0; i < lines.length;) {
    const l = lines[i], fence = /^\s*(`{3,}|~{3,})/.exec(l);
    if (!l.trim()) { i++; continue; }
    if (fence) {
      const body = []; i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++; root.append(code(body.join('\n'))); continue;
    }
    const head = /^(#{1,6})\s+(.*)$/.exec(l);
    if (head) { root.append(h(`h${Math.min(3, head[1].length)}`, inline(head[2].replace(/\s#+$/, '')))); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { root.append(h('hr')); i++; continue; }
    if (/^\s*>/.test(l)) { const body = []; while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, '')); root.append(h('blockquote', [...markdown(body.join('\n')).childNodes])); continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const table = h('table', h('tr', cells(l).map((c) => h('th', inline(c))))); i += 2;
      while (i < lines.length && lines[i].includes('|')) table.append(h('tr', cells(lines[i++]).map((c) => h('td', inline(c)))));
      root.append(table); continue;
    }
    if (ITEM.test(l)) {
      const first = ITEM.exec(l), stack = [{ deep: first[1].length, el: h(/\d/.test(first[2]) ? 'ol' : 'ul', { start: /\d/.test(first[2]) ? parseInt(first[2]) : undefined }) }];
      root.append(stack[0].el);
      for (; i < lines.length; i++) {
        const m = ITEM.exec(lines[i]);
        if (!m) { if (/^\s+\S/.test(lines[i]) && !/^\s*```/.test(lines[i])) { stack.at(-1).el.lastChild?.append(' ', ...inline(lines[i].trim())); continue; } if (!lines[i].trim() && ITEM.test(lines[i + 1] ?? '')) continue; break; }
        while (stack.length > 1 && m[1].length < stack.at(-1).deep) stack.pop();
        if (m[1].length > stack.at(-1).deep + 1 && stack.at(-1).el.lastChild) { const el = h(/\d/.test(m[2]) ? 'ol' : 'ul'); stack.at(-1).el.lastChild.append(el); stack.push({ deep: m[1].length, el }); }
        const box = /^\[([ xX])\]\s+(.*)$/.exec(m[3]);
        stack.at(-1).el.append(h('li', box ? [box[1] === ' ' ? '☐ ' : '☑ ', inline(box[2])] : inline(m[3])));
      }
      continue;
    }
    const body = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(```|~~~|>|#{1,6}\s)/.test(lines[i]) && !(body.length && ITEM.test(lines[i]))) body.push(lines[i++]);
    if (!body.length) body.push(lines[i++]);
    const p = h('p'); body.forEach((b, n) => { if (n) p.append(/ {2}$/.test(body[n - 1]) ? h('br') : ' '); p.append(...inline(b.trim())); });
    root.append(p);
  }
  return root;
}

const copy = (words) => (isMac ? native('copy', { text: words }) : navigator.clipboard.writeText(words));
/** Code in the font that colors it. */
export function code(words) {
  const b = h('button.link.copy', { onclick() { void copy(words); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); } }, 'Copy');
  return h('div.code', h('pre', words), b);
}

/** Lines with - and + in front, or a git diff. One child for each line that `parse` gives. */
export const diff = (text) => h('div.diff', parse(text).map((l) => (l.at ? h('div.at', l.text) : h(l.sign ? `div.${l.sign === '+' ? 'add' : 'cut2'}` : 'div', { 'data-sign': l.sign }, l.text || ' '))));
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
