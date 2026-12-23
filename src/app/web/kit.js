// The small tools every screen uses: elements, icons, calls to the server, the window around us, and words for numbers.
import { LOGOS } from './logos.js';
export const $ = (q, from = document) => from.querySelector(q);
export const $$ = (q, from = document) => [...from.querySelectorAll(q)];

// The window's own words in your language. The English text is the key; `{0}` stands for what changes in it.
// The more of a text is fixed the earlier it is tried, and one that is nearly all `{0}` only fits short texts.
// What you, a model or a file wrote goes through `own` and is never touched.
export const spoken = document.documentElement.lang;
let words = null, shapes = [];
export const own = (text) => Object.assign(new String(text ?? ''), { own: true });
export async function speak(language) {
  const all = !language || language === 'en' ? null : await fetch(`lang/${language}.json`).then((r) => r.json()).catch(() => null);
  words = all && new Map(Object.entries(all).filter(([k]) => !k.includes('{0}')));
  const plain = (k) => k.replace(/\{\d\}/g, '').trim().length;
  shapes = all ? Object.entries(all).filter(([k]) => k.includes('{0}')).sort(([a], [b]) => plain(b) - plain(a)).map(([k, v]) => [new RegExp(`^${k.split(/\{\d\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`), v, plain(k) < 7 ? 40 : 400]) : [];
  document.documentElement.lang = all ? language : 'en';
}
export function t(text) {
  if (!words || text.length > 400 || !/[a-z]/i.test(text)) return text;
  const [, before, mid, after] = /^(\s*)([^]*?)(\s*)$/.exec(text), hit = words.get(mid); if (hit) return before + hit + after;
  for (const [shape, said, most] of shapes) { const m = mid.length <= most && shape.exec(mid); if (m) return before + said.replace(/\{(\d)\}/g, (_, n) => { const x = m[+n + 1] ?? ''; return words.get(x) ?? (x.length < 20 && /^\d+ [a-z]/.test(x) ? t(x) : x); }) + after; }
  return text;
}

// The server writes the language into the page. The words are here before the first element is made.
if (spoken !== 'en') await speak(spoken);

/** Parts are drawn anew while an animation runs. This keeps it going where it was, instead of from its start. */
export const steady = (el) => { for (const a of el.getAnimations({ subtree: true })) if (a.effect.getComputedTiming().iterations === Infinity) a.startTime = 0; return el; };

/** h('div.row.on', { onclick, title }, 'text', node). Text is always text, never HTML. */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (props && (props.nodeType || props.own || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (k.startsWith('aria-') && typeof v === 'boolean') { el.setAttribute(k, v); continue; }
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el[k] = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'c') continue;
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open') el[k] = v;
    else el.setAttribute(k, v === true ? '' : typeof v === 'string' && (k === 'title' || k === 'aria-label' || k === 'placeholder') ? t(v) : v);
  }
  if (props?.c) el.style.setProperty('--c', `var(--${props.c})`);
  return put(el, ...kids);
}
export function put(el, ...kids) { for (const k of kids.flat(9)) if (k !== undefined && k !== null && k !== false && k !== '') el.append(k.nodeType ? k : k.own ? String(k) : t(String(k))); return el; }
export const fill = (el, ...kids) => { el.replaceChildren(); return put(el, ...kids); };
const holder = document.createElement('template');
/** Only for markup written in this app. */
export const raw = (markup) => { holder.innerHTML = markup; return holder.content.firstElementChild.cloneNode(true); };

// Icons: 16 units, 1.2 px lines, square ends.
const PATHS = {
  open: 'M4.500 5v6M4.500 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 11V5.500H8M9.700 3.500l-2 2 2 2', draft: 'M4.500 5v6M4.500 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 11V9.700M11.500 7.900V6.300M11.500 4.500V2.900', merged: 'M4.500 5v6M4.500 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 11a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 5c0 2.700 2 4.500 5.500 4.500', closed: 'M4.500 5v6M4.500 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 11V7.500M9.700 2l3.600 3.600M13.300 2 9.700 5.600',
  plus: 'M8 3v10M3 8h10', up: 'M8 13V3.500M3.500 8 8 3.500 12.500 8', find: 'M7 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9ZM10.300 10.300 13.500 13.500', close: 'M3.500 3.500l9 9M12.500 3.500l-9 9',
  gear: 'M2 4.500h7M12 4.500h2M9 2.500h3v4H9ZM2 11.500h2M7 11.500h7M4 9.500h3v4H4Z', side: 'M2 3h12v10H2ZM10 3v10', share: 'M2 14V9.500a3.500 3.500 0 0 1 7 0V14M12 4v5M9.500 6.500h5',
  context: 'M2 14V8a6 6 0 0 1 12 0v6M5 14V9a3 3 0 0 1 6 0v5', changes: 'M5 3v6M2 6h6M2 13h6M11 3v10', browser: 'M2 3h12v10H2ZM2 6h12', github: 'M4.500 5v6M4.500 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 11V5.500H8M9.700 3.500l-2 2 2 2',
  notes: 'M3 2h7l3 3v9H3ZM5.500 7.500h5M5.500 10.500h5', usage: 'M3 14V9M8 14V3M13 14V6.500', people: 'M2 14V8.500a3 3 0 0 1 6 0V14M8 14V6a3 3 0 0 1 6 0v8', local: 'M4 4h8v8H4ZM6.500 1.500V4M9.500 1.500V4M6.500 12v2.500M9.500 12v2.500M1.500 6.500H4M1.500 9.500H4M12 6.500h2.500M12 9.500h2.500', ledger: 'M2 3.500h12M2 8h12M2 12.500h7',
  left: 'M2 3h12v10H2ZM6 3v10', mine: 'M2 2h5v5H2ZM9 2h5v8H9ZM2 9h5v5H2ZM9 12h5v2H9Z', clock: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 4.500V8l2.500 1.500', rise: 'M4 10l4-4 4 4', fall: 'M4 6l4 4 4-4', grip: 'M3 6h10M3 10h10',
  extensions: 'M2 2h5v5H2ZM2 9h5v5H2ZM9 9h5v5H9ZM11.500 2v5M9 4.500h5', inbox: 'M2 3h12v10H2ZM2 9h3.500v1.500h5V9H14', copy: 'M5.500 5.500h8v8h-8ZM10.500 5.500v-3h-8v8h3', reply: 'M6 4 2.500 7.500 6 11M2.500 7.500H10a3.500 3.500 0 0 1 3.500 3.500v1.500',
  pen: 'M3 13l.5-3L11 2.500 13.500 5 6 12.500Z', trash: 'M2.500 4.500h11M6 4.500V2.500h4v2M4 4.500l.5 9h7l.5-9',
  server: 'M2 3h12v4H2ZM2 9h12v4H2ZM4.500 5h1M4.500 11h1M9 5h2.500M9 11h2.500', photo: 'M2 3h12v10H2ZM2 11l3.500-3.500 3 3L10.500 8.500 14 12M10.500 5.500h1v1h-1Z', files: 'M2 3.500h4.500L8 5h6v8H2ZM2 7.500h12', more: 'M3 7.400h1.200v1.200H3ZM7.400 7.400h1.200v1.200H7.400ZM11.800 7.400H13v1.200h-1.200Z', clip: 'M13 7.500 7.800 12.700a3 3 0 0 1-4.300-4.300l5.700-5.600a2 2 0 0 1 2.900 2.900L6.500 11.200a1 1 0 0 1-1.400-1.400L10 5', folder: 'M2 3.500h4.500L8 5h6v8H2Z', file: 'M3.500 2h6L13 5.500V14H3.500ZM9.500 2v3.500H13', terminal: 'M2 3h12v10H2ZM4.500 6 6.500 8l-2 2M8 10.500h3.500', plugins: 'M5 1.500v4M11 1.500v4M3 5.500h10V8a5 5 0 0 1-10 0ZM8 13v2', phone: 'M4.500 1.500h7v13h-7ZM7 12.500h2', mic: 'M6 2.500h4V9H6ZM3.500 7.500V9A2.500 2.500 0 0 0 6 11.500h4A2.500 2.500 0 0 0 12.500 9V7.500M8 11.500v3', aim: 'M8 1.500v4M8 10.500v4M1.500 8h4M10.500 8h4', beside: 'M2 3h5v10H2ZM9 3h5v10H9Z', branch: 'M4.500 5v6M4.500 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM4.500 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 6a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM11.500 6v1.500h-7', pin: 'M5 2h6M6 2v5L4 9.500h8L10 7V2M8 9.500V14',
  check: 'M3 8.500 6.500 12 13 4.500', back: 'M9.500 3.500 5 8l4.500 4.500', next: 'M6.500 3.500 11 8l-4.500 4.500', again: 'M13 8a5 5 0 1 1-1.500-3.500M13 2v3h-3', out: 'M6 3H3v10h10v-3M9 2.500h4.500V7M13 3 7.500 8.500',
};
export const line = (name, size = 16) => raw(name === 'stop' ? `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="currentColor"><path d="M4 4h8v8H4Z"/></svg>` : `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="${PATHS[name]}"/></svg>`);
// Who answers: the provider's own mark, in its tone. A model on this machine and an unknown provider get a shape of ours.
const OURS = { local: 'M3 3.500h10v7H3ZM1 13h14', other: 'M8 2 14 8l-6 6-6-6Z' };
export const mark = (family, size = 14) => raw(`<svg class="mark" width="${size}" height="${size}" viewBox="0 0 ${LOGOS[family] ? '24 24' : '16 16'}" style="color:var(--${familyTone(family)})" aria-hidden="true">${LOGOS[family] ? `<path fill="currentColor" fill-rule="evenodd" d="${LOGOS[family]}"/>` : `<path stroke="currentColor" stroke-width="1.200" fill="none" d="${OURS[family] ?? OURS.other}"/>`}</svg>`);
export const sq = (c) => (c === 'agentic' ? h('i.sq.agentic') : h('i.sq', { c }));

// The server. Its key comes once, in the address, and stays in this window.
// `?only=` is a second view of the app inside the first one: one session, or one panel of it.
export const only = new URLSearchParams(location.search).get('only'), onlyPanel = new URLSearchParams(location.search).get('panel');
if (location.hash.length > 10) { sessionStorage.setItem('key', location.hash.slice(1)); history.replaceState(null, '', '/'); }
const key = sessionStorage.getItem('key') ?? '';
export async function call(name, args = {}) {
  const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'x-waddle': key, 'content-type': 'application/json' }, body: JSON.stringify(args) }).catch(() => { throw new Error('Waddle is not running'); });
  const out = r.status === 401 ? { error: 'This window has no key. Open Waddle again' } : await r.json();
  if (!r.ok) throw new Error(out?.error ?? 'That did not work');
  return out;
}
/** Reads events for as long as the window is open. `again` runs when the connection was lost and is back. */
export async function listen(on, again) {
  for (let first = true; ; first = false) {
    try {
      const r = await fetch('/api/events', { headers: { 'x-waddle': key } });
      if (!r.ok) throw new Error();
      if (!first) await again();
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let rest = ''; ;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split('\n'); rest = lines.pop();
        for (const l of lines) if (l) try { on(JSON.parse(l)); } catch (e) { console.error(e); }
      }
    } catch { /* try again */ }
    await new Promise((ok) => setTimeout(ok, 1000));
  }
}

// The Mac window, when there is one. It answers with a promise.
const mac = window === top ? window.webkit?.messageHandlers?.waddle : undefined;
export const isMac = !!mac;
export const native = (what, more = {}) => (mac ? mac.postMessage({ ...more, what }) : Promise.resolve(null));

// Words for numbers.
/** Context as the people who load models name it: 32k is 32,768. */
export const spanOf = (n) => (n % 1024 === 0 ? `${n / 1024}k` : count(n));
export const count = (n) => (n < 1000 ? `${Math.round(n)}` : n < 1e6 ? `${+(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k` : `${+(n / 1e6).toFixed(1)}M`);
export const money = (n) => (n === 0 ? '$0' : n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);
export const bytes = (n) => (n < 1000 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1000)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(1)} GB`);
export const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`; };
export const about = (ms) => (ms < 45e3 ? 'under a minute left' : ms < 3600e3 ? `about ${Math.max(1, Math.round(ms / 60e3))} min left` : `about ${+(ms / 3600e3).toFixed(1)} h left`);
export const ago = (at) => { const m = Math.round((Date.now() - at) / 60e3); return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
export const until = (at) => { const m = Math.max(1, Math.round((at - Date.now()) / 60e3)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : m < 2880 ? `1 day ${Math.floor((m - 1440) / 60)} h` : `${Math.round(m / 1440)} days`; };
export const base = (path) => path.split('/').filter(Boolean).at(-1) ?? '/';
export const SIGNAL = { Cloud: 'cloud', Mask: 'mask', Local: 'local' };
export const FAMILY = { claude: 'cloud', gemini: 'mask', chatgpt: 'local' };
export const familyTone = (f) => FAMILY[f] ?? (f === 'local' ? 'dim' : 'violet');
export const MODE = { plan: 'violet', ask: 'ink', auto: 'cloud', bypass: 'rose' };
export const EFFORT = { off: 'dim', minimal: 'dim', low: 'local', medium: 'mask', high: 'violet', xhigh: 'cloud', max: 'rose', agentic: 'agentic' };
export const cap = (s) => s && s[0].toUpperCase() + s.slice(1);
export const later = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
