// The terminal panel: what is open, what the project can run, and one of them in full.
import { base, call, fill, h, isMac, later } from './kit.js';
import { meta, on, room, S, tell } from './state.js';
import { addWords, say } from './composer.js';
import { keyOf, tone, VT, widthOf } from './vt.js';

const views = new Map(); let shown = null; S.terms = []; S.plugins = []; S.trees = {};
const send = (id, data) => call('termType', { id, data }).catch(say);
const LINK = /https?:\/\/[^\s"'<>`\u2500-\u259f]+[^\s"'<>`.,;:!?)\]}\u2500-\u259f]/g, HERE = /https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0):\d+[^\s"'<>`]*/;

/** One terminal on the page. It keeps living while another panel is shown. */
class View {
  constructor(id) {
    this.id = id; this.vt = new VT(80, 24, { answer: (s) => this.ready && send(id, s) }); this.ready = false; this.queue = []; this.n = 0; this.stick = true;
    this.past = h('div'); this.now = h('div.now'); this.cursor = h('i.cursor'); this.probe = h('span.probe', 'M'.repeat(50));
    this.field = h('textarea', { 'aria-label': 'Terminal input', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', rows: 1 });
    this.box = h('div.scroll', this.past, this.now); this.el = h('div.term', this.box, this.probe, this.field); this.now.append(this.cursor);
    this.keys(); this.size = later(() => this.fit(), 60); this.watch = new ResizeObserver(() => { if (this.el.isConnected && this.el.clientWidth) this.size(); }); this.watch.observe(this.el);
    this.box.onscroll = () => { this.stick = this.box.scrollHeight - this.box.scrollTop - this.box.clientHeight < 12; };
    void this.load();
  }
  /** What was written before comes first; what arrives meanwhile waits, and nothing is written twice. */
  async load() {
    this.ready = false; const got = await call('termRead', { id: this.id }).catch(() => null); if (!got) return;
    this.vt.cols = got.cols; this.vt.rows = got.rows; this.vt.reset(); this.vt.write(got.past); this.n = got.n; this.ready = true; // questions in old text are not answered again
    for (const e of this.queue.splice(0)) this.hear(e); this.draw(); if (this.el.isConnected) this.fit();
  }
  hear(e) { if (!this.ready) return void this.queue.push(e); if (e.n <= this.n) return; this.n = e.n; this.vt.write(e.data); this.draw(); }
  draw() { this.frame ??= requestAnimationFrame(() => { this.frame = undefined; if (this.el.isConnected) this.paint(); }); }

  paint() {
    const t = this.vt; this.past.hidden = t.alt;
    if (!t.alt) this.sync(this.past, t.past); this.sync(this.now, t.lines, this.cursor);
    this.cursor.hidden = !t.shown || S.terms.find((x) => x.id === this.id)?.code !== undefined; this.cursor.style.transform = `translate(${t.x * (this.cw ?? 7)}px, ${t.y * 18}px)`; this.field.style.transform = `translate(${t.x * (this.cw ?? 7)}px, 0)`;
    if (this.stick) this.box.scrollTop = this.box.scrollHeight;
    if (!this.near) { const m = HERE.exec(t.lines.slice(0, t.rows).map((l) => t.text(l)).join('\n')); if (m) { this.near = m[0].replace('0.0.0.0', 'localhost').replace(/[.,;)\]]+$/, ''); this.found?.(this.near); } }
  }
  /** Brings the elements in line with the lines; only what changed is made again. */
  sync(box, list, last) {
    const n = () => box.childNodes.length - (last ? 1 : 0);
    while (n() && box.firstChild.l !== list[0]) box.firstChild.remove();
    while (n() > list.length || (n() && box.childNodes[n() - 1].l !== list[n() - 1])) box.childNodes[n() - 1].remove();
    const more = document.createDocumentFragment();
    for (let i = n(); i < list.length; i++) { const el = h('div'); el.l = list[i]; list[i].new = true; more.append(el); }
    if (last) last.before(more); else box.append(more);
    for (let el = last ? box.firstChild : box.lastChild; el && el !== last; el = last ? el.nextSibling : el.previousSibling) { if (el.l.new) { this.row(el); el.l.new = false; } else if (!last) break; }
  }
  row(el) {
    const l = el.l, kids = []; let run = '', at = l.a[0];
    const flush = () => { if (run) kids.push(this.piece(run, at)); run = ''; };
    for (let i = 0; i < l.c.length; i++) {
      const c = l.c[i], a = l.a[i]; if (c === '') continue;
      if (a !== at) { flush(); at = a; }
      if (c.charCodeAt(0) >= 0x2190) { flush(); const p = this.piece(c, a, true); p.style.width = `${(widthOf(c.codePointAt(0)) || 1) * (this.cw ?? 7)}px`; kids.push(p); } else run += c;
    }
    flush(); el.replaceChildren(...kids);
  }
  piece(text, a, cell) {
    let fg = tone(a.fg), bg = tone(a.bg); if (a.turn) [fg, bg] = [bg ?? 'bg', fg ?? 'ink'];
    if (!fg && !bg && !a.bold && !a.dim && !a.italic && !a.under && !a.strike && !cell) return document.createTextNode(text);
    const el = h(cell ? 'span.cell' : 'span', text), s = el.style, plain = ['panel', 'line'];
    if (bg) { const low = bg.endsWith('-low'); s.background = low ? `color-mix(in srgb, var(--${bg.slice(0, -4)}) 20%, var(--bg))` : `var(--${bg})`; if (!low && !plain.includes(bg)) fg = 'bg'; else if (plain.includes(fg)) fg = 'dim'; }
    else if (plain.includes(fg)) fg = 'dim';
    if (fg) s.color = `var(--${fg.replace('-low', '')})`; if (a.dim && (!fg || fg === 'ink')) s.color = 'var(--dim)'; else if (a.dim) s.opacity = '.6';
    if (a.bold) s.fontWeight = '600'; if (a.italic) s.fontStyle = 'italic'; if (a.under || a.strike) s.textDecoration = `${a.under ? 'underline' : ''} ${a.strike ? 'line-through' : ''}`;
    return el;
  }

  fit() {
    const w = this.probe.getBoundingClientRect().width / 50, style = getComputedStyle(this.box); if (!w || !this.ready) return;
    const cols = Math.max(20, Math.floor((this.box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) / w)), rows = Math.max(5, Math.floor((this.box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / 18));
    this.cw = w; this.el.style.setProperty('--cw', `${w}px`); if (cols !== this.vt.cols || rows !== this.vt.rows) { this.vt.resize(cols, rows); void call('termSize', { id: this.id, cols, rows }).catch(() => {}); } this.draw();
  }
  keys() {
    const f = this.field, type = (s) => { this.stick = true; void send(this.id, s); }; let busy = false;
    const hand = () => { if (f.value) type(f.value.replace(/\r?\n/g, '\r')); f.value = ''; };
    f.oncompositionstart = () => { busy = true; }; f.oncompositionend = () => { busy = false; hand(); }; f.oninput = () => { if (!busy) hand(); };
    f.onkeydown = (e) => {
      if (busy || e.isComposing) return;
      if (e.metaKey) { if (e.key === 'k') { e.preventDefault(); e.stopPropagation(); this.vt.past = []; type('\x0c'); } return; }
      if (e.ctrlKey && !isMac && e.shiftKey) return; const s = keyOf(e, this.vt.arrows); if (s !== undefined) { e.preventDefault(); type(s); } e.stopPropagation();
    };
    f.onpaste = (e) => { e.preventDefault(); const s = e.clipboardData.getData('text/plain').replace(/\r?\n/g, '\r'); if (s) type(this.vt.paste ? `\x1b[200~${s.replaceAll('\x1b', '')}\x1b[201~` : s); };
    f.onfocus = f.onblur = () => this.el.classList.toggle('live', document.activeElement === f);
    this.box.onmouseup = (e) => {
      if (String(getSelection())) return; f.focus({ preventScroll: true });
      const el = e.target.closest?.('.scroll > div > div'); if (!el?.l) return;
      const at = Math.floor((e.clientX - el.getBoundingClientRect().left) / (this.cw ?? 7)); let text = '', col = 0, place = 0; for (const c of el.l.c) { if (col++ === at) place = text.length; text += c; }
      for (const m of text.matchAll(LINK)) if (place >= m.index && place < m.index + m[0].length && at < el.l.c.length) this.follow?.(m[0]);
    };
    // A program that fills the screen gets the wheel as arrow keys.
    let turned = 0; this.box.addEventListener('wheel', (e) => { if (!this.vt.alt) return; e.preventDefault(); turned += e.deltaY; const n = Math.trunc(turned / 18); if (n) { turned -= n * 18; type(keyOf({ key: n > 0 ? 'ArrowDown' : 'ArrowUp' }, this.vt.arrows).repeat(Math.min(12, Math.abs(n)))); } }, { passive: false });
  }
  /** The words you marked, or what was said last. */
  words() { const s = String(getSelection()); return (s && this.el.contains(getSelection().anchorNode) ? s : this.vt.all.map((l) => this.vt.text(l)).join('\n').trimEnd().split('\n').slice(-40).join('\n')).trim(); }
  gone() { this.watch.disconnect(); this.el.remove(); }
}

export function hearTerms(e) {
  if (e.type === 'term') return void views.get(e.id)?.hear(e);
  S.terms = e.terms; for (const [id, v] of views) if (!S.terms.some((t) => t.id === id)) { v.gone(); views.delete(id); }
  if (shown && !S.terms.some((t) => t.id === shown)) shown = null;
  for (const v of views.values()) v.draw(); tell('terms');
}
/** After the connection was lost: what is open now, and what it says. */
export async function againTerms() { hearTerms({ type: 'terms', terms: await call('terms') }); for (const v of views.values()) void v.load(); }
export async function openTerm(a = {}) { try { const { id } = await call('termOpen', { room: S.current, ...a }); showTerm(id); } catch (e) { say(e); } }
export function showTerm(id) { shown = id; tell('panel', 'terminal'); }
const state = (t) => (t.code === undefined ? (t.run ? 'Running' : base(t.cwd)) : t.code ? `Ended with ${t.code}` : 'Done');

export async function drawTerminal(put, live, box, go) {
  const m = meta(); if (!m || room().visit) return put(h('h2', 'Terminal'), h('p.dim', 'The files are on the host\'s machine'));
  const t = S.terms.find((x) => x.id === shown); box.classList.toggle('full', !!t);
  if (!t) {
    const can = await call('actions', { room: S.current }).catch(() => []); if (!live()) return;
    const row = (name, note, run, end) => h('div.head', h('button.file.grow', { onclick: run }, h('span.grow.cut.ltr', name), h('small', note)), end);
    const bin = (x) => h('button.link', { 'aria-label': `Close ${x.name}`, onclick: () => call('termShut', { id: x.id }).catch(say) }, 'Close');
    return put(h('h2', 'Terminal'), S.terms.map((x) => row(x.name, state(x), () => showTerm(x.id), bin(x))), h('div.btns', h('button.btn', { onclick: () => openTerm() }, 'New shell')), can.length > 0 && [h('h2.next', 'This project'), can.map((a) => row(a.name, a.run, () => openTerm(a)))]);
  }
  let v = views.get(t.id); if (!v) views.set(t.id, v = new View(t.id));
  const near = h('span'); v.follow = go; v.found = (to) => fill(near, h('button.btn', { onclick: () => go(to) }, new URL(to).host)); if (v.near) v.found(v.near);
  const bar = h('div.btns', near, h('button.btn', { onclick() { const s = v.words(); if (s) addWords(`From the terminal, ${t.name}:\n\`\`\`\n${s}\n\`\`\``); } }, 'To the prompt'), t.code !== undefined && h('button.btn', { async onclick() { await call('termShut', { id: t.id }).catch(say); void openTerm({ name: t.name, run: t.run }); } }, 'Run again'), h('button.btn', { onclick: () => call('termShut', { id: t.id }).catch(say) }, 'Close'));
  const head = h('h2.crumb', h('button.link', { onclick() { shown = null; tell('panel-again'); } }, 'Terminal'), h('span.cut', { title: t.cwd }, t.name), h('span.dim', t.run ? state(t) : ''));
  const same = v.el.parentNode === box, held = same && v.el.contains(document.activeElement);
  if (same) { box.firstChild.replaceWith(head); box.lastChild.replaceWith(bar); } else { box.replaceChildren(head, v.el, bar); v.stick = true; }
  v.fit(); v.draw(); if (!same || held) v.field.focus({ preventScroll: true });
}
on('terms', () => { if (S.panel === 'terminal') tell('panel-again'); });
