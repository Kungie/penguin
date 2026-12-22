// A small terminal: reads what a program writes and keeps the lines as they stand on the screen. No page in here, term.js draws it.
const PLAIN = { fg: null, bg: null, bold: false, dim: false, italic: false, under: false, turn: false, strike: false };
/** Two cells for the signs of East Asia and for pictures, none for marks that sit on the letter before. */
export function widthOf(c) {
  if (c < 0x300) return 1;
  if (c <= 0x36f || (c >= 0x200b && c <= 0x200f) || (c >= 0x20d0 && c <= 0x20ff) || (c >= 0xfe00 && c <= 0xfe0f)) return 0;
  return (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf && c !== 0x303f) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f680 && c <= 0x1f6ff) || (c >= 0x1f900 && c <= 0x1f9ff) || (c >= 0x20000 && c <= 0x3fffd) ? 2 : 1;
}
const LINES = { j: '┘', k: '┐', l: '┌', m: '└', n: '┼', q: '─', t: '├', u: '┤', v: '┴', w: '┬', x: '│', a: '▒', '`': '◆', f: '°', g: '±', '~': '·' };

export class VT {
  constructor(cols = 80, rows = 24, { answer = () => {}, title = () => {}, keep = 2000 } = {}) {
    Object.assign(this, { cols, rows, answer, title, keep });
    this.reset();
  }
  reset() {
    this.past = []; this.lines = Array.from({ length: this.rows }, () => this.blank()); this.other = null;
    this.x = 0; this.y = 0; this.pen = PLAIN; this.top = 0; this.bottom = this.rows - 1; this.saved = null;
    this.shown = true; this.wrap = true; this.origin = false; this.arrows = false; this.paste = false; this.insert = false; this.drawn = false; this.late = false;
    this.rest = ''; this.lastChar = ' '; this.dropped = 0; this.tabs = null;
  }
  blank() { return { c: [], a: [], new: true }; } // short lines are blank to their end
  get alt() { return !!this.other; }

  /** Lines that scrolled away and lines on the screen. Each says with `new` that it has to be drawn. */
  get all() { return this.alt ? this.lines : [...this.past, ...this.lines]; }

  put(ch, w) {
    if (this.late && this.wrap) { this.lines[this.y].on = true; this.x = 0; this.down(); }
    this.late = false;
    if (w === 2 && this.x === this.cols - 1) { if (this.wrap) { this.lines[this.y].on = true; this.x = 0; this.down(); } else this.x--; }
    const l = this.lines[this.y];
    while (l.c.length < this.x) { l.c.push(' '); l.a.push(PLAIN); }
    if (this.insert) { l.c.splice(this.x, 0, ...Array(w).fill(' ')); l.a.splice(this.x, 0, ...Array(w).fill(PLAIN)); l.c.length = Math.min(l.c.length, this.cols); l.a.length = l.c.length; }
    // Half of a wide sign that is written over goes too.
    if (l.c[this.x] === '' && this.x) l.c[this.x - 1] = ' ';
    if (l.c[this.x + w] === '') l.c[this.x + w] = ' ';
    l.c[this.x] = ch; l.a[this.x] = this.pen; if (w === 2) { l.c[this.x + 1] = ''; l.a[this.x + 1] = this.pen; }
    l.new = true; this.x += w; if (this.x >= this.cols) { this.x = this.cols - 1; this.late = true; }
  }
  down() { if (this.y === this.bottom) this.scroll(1); else if (this.y < this.rows - 1) this.y++; }
  up() { if (this.y === this.top) this.scroll(-1); else if (this.y) this.y--; }
  scroll(n) {
    for (let i = 0; i < Math.min(Math.abs(n), this.rows); i++) {
      if (n > 0) { const [gone] = this.lines.splice(this.top, 1); this.lines.splice(this.bottom, 0, this.empty()); if (!this.top && !this.alt) { this.past.push(gone); if (this.past.length > this.keep) { this.past.shift(); this.dropped++; } } }
      else { this.lines.splice(this.bottom, 1); this.lines.splice(this.top, 0, this.empty()); }
    }
  }
  /** A new line carries the background that is set, as terminals do. */
  empty() { const l = this.blank(); if (this.pen.bg !== null) { l.c = Array(this.cols).fill(' '); l.a = Array(this.cols).fill({ ...PLAIN, bg: this.pen.bg }); } return l; }
  wipe(y, from, to) {
    const l = this.lines[y]; l.new = true;
    if (to >= this.cols && this.pen.bg === null) { l.c.length = Math.min(l.c.length, from); l.a.length = l.c.length; l.on = false; return; }
    const a = this.pen.bg === null ? PLAIN : { ...PLAIN, bg: this.pen.bg };
    while (l.c.length < from) { l.c.push(' '); l.a.push(PLAIN); }
    for (let i = from; i < Math.min(to, this.cols); i++) { l.c[i] = ' '; l.a[i] = a; }
  }

  write(data) {
    let s = this.rest + data, i = 0; this.rest = '';
    while (i < s.length) {
      const c = s.charCodeAt(i);
      if (c >= 32 && c !== 127) {
        const p = s.codePointAt(i); if (p >= 0xd800 && p <= 0xdbff && i === s.length - 1) { this.rest = s.slice(i); return; }
        let ch = String.fromCodePoint(p); i += ch.length;
        if (this.drawn && LINES[ch]) ch = LINES[ch];
        const w = widthOf(p);
        if (!w) { const l = this.lines[this.y]; let at = this.late ? this.x : this.x - 1; if (l.c[at] === '') at--; if (at >= 0 && l.c[at]) { l.c[at] += ch; l.new = true; } continue; }
        this.put(ch, w); this.lastChar = ch; continue;
      }
      if (c === 27) { const n = this.escape(s, i); if (!n) { this.rest = s.slice(i); if (this.rest.length > 1e5) this.rest = ''; return; } i = n; continue; }
      i++;
      if (c === 10 || c === 11 || c === 12) { this.late = false; this.down(); }
      else if (c === 13) { this.x = 0; this.late = false; }
      else if (c === 8) { if (this.x) this.x--; this.late = false; }
      else if (c === 9) { this.x = Math.min(this.cols - 1, (this.x >> 3) + 1 << 3); this.late = false; }
      else if (c === 14) this.drawn = true; else if (c === 15) this.drawn = false;
    }
  }
  /** One escape sequence from `i`; gives the place after it, or 0 while its end has not come yet. */
  escape(s, i) {
    const k = s[i + 1]; if (k === undefined) return 0;
    if (k === '[') {
      let j = i + 2; while (j < s.length && s.charCodeAt(j) >= 0x20 && s.charCodeAt(j) <= 0x3f) j++;
      if (j >= s.length) return 0;
      this.control(s.slice(i + 2, j), s[j]); return j + 1;
    }
    if (k === ']' || k === 'P' || k === '_' || k === '^' || k === 'X') {
      const m = /\x07|\x1b\\/g; m.lastIndex = i + 2; const e = m.exec(s); if (!e) return 0;
      if (k === ']') { const t = /^[02];(.*)$/s.exec(s.slice(i + 2, e.index)); if (t) this.title(t[1].replace(/[\x00-\x1f]/g, '').slice(0, 80)); }
      return e.index + e[0].length;
    }
    if ('()*+'.includes(k)) { if (s[i + 2] === undefined) return 0; if (k === '(') this.drawn = s[i + 2] === '0'; return i + 3; }
    if (k === '#' || k === ' ' || k === '%') return s[i + 2] === undefined ? 0 : i + 3;
    if (k === '7') this.store(); else if (k === '8') this.restore();
    else if (k === 'D') this.down(); else if (k === 'M') this.up(); else if (k === 'E') { this.x = 0; this.down(); }
    else if (k === 'c') { this.reset(); }
    this.late = false; return i + 2;
  }
  store() { this.saved = { x: this.x, y: this.y, pen: this.pen, drawn: this.drawn, origin: this.origin }; }
  restore() { Object.assign(this, this.saved ?? { x: 0, y: 0, pen: PLAIN, drawn: false, origin: false }); this.x = Math.min(this.x, this.cols - 1); this.y = Math.min(this.y, this.rows - 1); }

  control(given, end) {
    const sign = /^[?>=<!]/.test(given) ? given[0] : '', body = given.slice(sign.length), odd = /[ -/]/.test(body);
    const p = body.replace(/[ -/]/g, '').split(';').map((v) => (v === '' ? undefined : parseInt(v, 10))), n = Math.max(1, p[0] || 1);
    if (sign === '?' && (end === 'h' || end === 'l')) { for (const m of p) this.mode(m, end === 'h'); return; }
    if (end === 'm' && !sign) return this.color(body);
    if (end === 'c' && !sign) return this.answer('\x1b[?1;2c'); if (end === 'c' && sign === '>') return this.answer('\x1b[>0;1;0c');
    if (end === 'n' && !sign) { if (p[0] === 6) this.answer(`\x1b[${this.y + 1 - (this.origin ? this.top : 0)};${this.x + 1}R`); if (p[0] === 5) this.answer('\x1b[0n'); return; }
    if (end === 'p' && sign === '!') { this.pen = PLAIN; this.top = 0; this.bottom = this.rows - 1; this.origin = this.insert = false; this.wrap = this.shown = true; return; }
    if (sign || odd) return;
    const l = this.lines[this.y], clampY = (y) => Math.max(0, Math.min(this.rows - 1, y)), clampX = (x) => Math.max(0, Math.min(this.cols - 1, x));
    if (!'@bhl'.includes(end)) this.late = false;
    switch (end) {
      case 'A': this.y = Math.max(this.y >= this.top ? this.top : 0, this.y - n); break;
      case 'B': case 'e': this.y = Math.min(this.y <= this.bottom ? this.bottom : this.rows - 1, this.y + n); break;
      case 'C': case 'a': this.x = clampX(this.x + n); break;
      case 'D': this.x = clampX(this.x - n); break;
      case 'E': this.x = 0; this.y = clampY(this.y + n); break;
      case 'F': this.x = 0; this.y = clampY(this.y - n); break;
      case 'G': case '`': this.x = clampX(n - 1); break;
      case 'd': this.y = clampY(n - 1 + (this.origin ? this.top : 0)); break;
      case 'H': case 'f': this.y = clampY(n - 1 + (this.origin ? this.top : 0)); this.x = clampX((p[1] || 1) - 1); break;
      case 'I': this.x = Math.min(this.cols - 1, ((this.x >> 3) + n) << 3); break;
      case 'Z': this.x = Math.max(0, (Math.ceil(this.x / 8) - n) * 8); break;
      case 'J': {
        const k = p[0] || 0;
        if (k === 0) { this.wipe(this.y, this.x, this.cols); for (let y = this.y + 1; y < this.rows; y++) this.wipe(y, 0, this.cols); }
        if (k === 1) { for (let y = 0; y < this.y; y++) this.wipe(y, 0, this.cols); this.wipe(this.y, 0, this.x + 1); }
        if (k === 2) for (let y = 0; y < this.rows; y++) this.wipe(y, 0, this.cols);
        if (k === 3) { this.dropped += this.past.length; this.past = []; } break;
      }
      case 'K': { const k = p[0] || 0; this.wipe(this.y, k === 0 ? this.x : 0, k === 1 ? this.x + 1 : this.cols); break; }
      case 'X': this.wipe(this.y, this.x, Math.min(this.cols - (this.x + n >= this.cols ? 0 : 1), this.x + n)); break;
      case '@': case 'P': {
        while (l.c.length < this.x) { l.c.push(' '); l.a.push(PLAIN); }
        if (end === '@') { l.c.splice(this.x, 0, ...Array(Math.min(n, this.cols)).fill(' ')); l.a.splice(this.x, 0, ...Array(Math.min(n, this.cols)).fill(PLAIN)); l.c.length = Math.min(l.c.length, this.cols); l.a.length = l.c.length; }
        else { l.c.splice(this.x, n); l.a.splice(this.x, n); }
        l.new = true; break;
      }
      case 'L': case 'M':
        if (this.y < this.top || this.y > this.bottom) break;
        for (let i = 0; i < Math.min(n, this.rows); i++) if (end === 'L') { this.lines.splice(this.bottom, 1); this.lines.splice(this.y, 0, this.empty()); } else { this.lines.splice(this.y, 1); this.lines.splice(this.bottom, 0, this.empty()); }
        this.x = 0; break;
      case 'S': this.scroll(n); break;
      case 'T': this.scroll(-n); break;
      case 'b': for (let i = 0; i < Math.min(n, this.cols * this.rows); i++) this.put(this.lastChar, widthOf(this.lastChar.codePointAt(0)) || 1); break;
      case 'r': { const t = (p[0] || 1) - 1, b = Math.min(this.rows, p[1] || this.rows) - 1; if (t < b) { this.top = t; this.bottom = b; this.x = 0; this.y = this.origin ? t : 0; } break; }
      case 's': this.store(); break; case 'u': this.restore(); break;
      case 'h': case 'l': if (p.includes(4)) this.insert = end === 'h'; break;
    }
  }
  mode(m, on) {
    if (m === 1) this.arrows = on; else if (m === 6) { this.origin = on; this.x = 0; this.y = on ? this.top : 0; } else if (m === 7) this.wrap = on;
    else if (m === 25) this.shown = on; else if (m === 2004) this.paste = on; else if (m === 1048) { if (on) this.store(); else this.restore(); }
    else if (m === 47 || m === 1047 || m === 1049) {
      if (on === this.alt) return;
      if (on) { if (m === 1049) this.store(); this.other = { lines: this.lines, saved: this.saved }; this.lines = Array.from({ length: this.rows }, () => this.blank()); }
      else { this.lines = this.other.lines; this.saved = this.other.saved; this.other = null; this.fitLines(); if (m === 1049) this.restore(); for (const l of this.lines) l.new = true; }
      this.top = 0; this.bottom = this.rows - 1;
    }
  }
  color(body) {
    const p = body.split(';').flatMap((v) => (v.includes(':') ? [v] : [v === '' ? 0 : +v])); let a = this.pen;
    for (let i = 0; i < p.length; i++) {
      const v = p[i];
      if (typeof v === 'string') { const q = v.split(':'); if (q[0] === '4') a = { ...a, under: q[1] !== '0' }; else if (q[0] === '38' || q[0] === '48') { const c = q[1] === '5' ? +q[2] : q[1] === '2' ? q.slice(-3).map(Number) : null; a = { ...a, [q[0] === '38' ? 'fg' : 'bg']: c }; } continue; }
      if (v === 0) a = PLAIN;
      else if (v === 1) a = { ...a, bold: true }; else if (v === 2) a = { ...a, dim: true }; else if (v === 3) a = { ...a, italic: true }; else if (v === 4) a = { ...a, under: true };
      else if (v === 7) a = { ...a, turn: true }; else if (v === 9) a = { ...a, strike: true }; else if (v === 22) a = { ...a, bold: false, dim: false }; else if (v === 23) a = { ...a, italic: false };
      else if (v === 24) a = { ...a, under: false }; else if (v === 27) a = { ...a, turn: false }; else if (v === 29) a = { ...a, strike: false };
      else if (v >= 30 && v <= 37) a = { ...a, fg: v - 30 }; else if (v >= 40 && v <= 47) a = { ...a, bg: v - 40 }; else if (v >= 90 && v <= 97) a = { ...a, fg: v - 82 }; else if (v >= 100 && v <= 107) a = { ...a, bg: v - 92 };
      else if (v === 39) a = { ...a, fg: null }; else if (v === 49) a = { ...a, bg: null };
      else if (v === 38 || v === 48) { const to = v === 38 ? 'fg' : 'bg'; if (p[i + 1] === 5) { a = { ...a, [to]: p[i + 2] ?? null }; i += 2; } else if (p[i + 1] === 2) { a = { ...a, [to]: [p[i + 2] ?? 0, p[i + 3] ?? 0, p[i + 4] ?? 0] }; i += 4; } }
    }
    this.pen = a;
  }

  fitLines() {
    while (this.lines.length > this.rows) { if (this.lines.length - 1 > this.y && !this.lines.at(-1).c.length) this.lines.pop(); else { const gone = this.lines.shift(); if (!this.alt) this.past.push(gone); this.y = Math.max(0, this.y - 1); } }
    while (this.lines.length < this.rows) { if (!this.alt && this.past.length) { this.lines.unshift(this.past.pop()); this.y++; } else this.lines.push(this.blank()); }
  }
  /** Another size. Long lines are cut only when the program writes over them; it draws its own screen again. */
  resize(cols, rows) {
    if (cols === this.cols && rows === this.rows) return;
    this.cols = cols; this.rows = rows; this.fitLines(); this.top = 0; this.bottom = rows - 1; this.late = false;
    this.x = Math.min(this.x, cols - 1); this.y = Math.max(0, Math.min(this.y, rows - 1)); for (const l of this.lines) l.new = true;
  }
  /** The words of a line, without what is empty at its end. */
  text(l) { return l.c.join('').trimEnd(); }
}

/** What a key sends to the program. */
export function keyOf(e, arrows) {
  const mod = 1 + (e.shiftKey ? 1 : 0) + (e.altKey ? 2 : 0) + (e.ctrlKey ? 4 : 0), way = { ArrowUp: 'A', ArrowDown: 'B', ArrowRight: 'C', ArrowLeft: 'D', Home: 'H', End: 'F' }[e.key];
  if (way) { if (e.altKey && !e.ctrlKey && !e.shiftKey && 'CD'.includes(way)) return way === 'C' ? '\x1bf' : '\x1bb'; return mod > 1 ? `\x1b[1;${mod}${way}` : arrows ? `\x1bO${way}` : `\x1b[${way}`; }
  const far = { Insert: 2, Delete: 3, PageUp: 5, PageDown: 6, F5: 15, F6: 17, F7: 18, F8: 19, F9: 20, F10: 21, F11: 23, F12: 24 }[e.key]; if (far) return `\x1b[${far}${mod > 1 ? `;${mod}` : ''}~`;
  const f = { F1: 'P', F2: 'Q', F3: 'R', F4: 'S' }[e.key]; if (f) return `\x1bO${f}`;
  if (e.key === 'Enter') return e.altKey ? '\x1b\r' : '\r'; if (e.key === 'Backspace') return e.altKey ? '\x1b\x7f' : e.ctrlKey ? '\x08' : '\x7f'; if (e.key === 'Tab') return e.shiftKey ? '\x1b[Z' : '\t'; if (e.key === 'Escape') return '\x1b';
  if (e.ctrlKey && !e.altKey && e.key.length === 1) { const c = e.key.toLowerCase().charCodeAt(0); if (c >= 97 && c <= 122) return String.fromCharCode(c - 96); return { ' ': '\x00', '@': '\x00', '[': '\x1b', '\\': '\x1c', ']': '\x1d', '^': '\x1e', '_': '\x1f', '/': '\x1f' }[e.key]; }
  return undefined; // the letters come through the field, so that accents and other keyboards work
}

/** The colors of a program in the colors of Penguin: the nearest signal, or a grey. */
const SIXTEEN = ['panel', 'rose', 'local', 'cloud', 'mask', 'violet', 'mask', 'ink', 'dim', 'rose', 'local', 'cloud', 'mask', 'violet', 'mask', 'ink'];
export function tone(c) {
  if (c === null) return null;
  if (typeof c === 'number') { if (c < 16) return SIXTEEN[c]; if (c > 231) { const g = (c - 232) * 10 + 8; c = [g, g, g]; } else { const n = c - 16, v = (k) => (k ? k * 40 + 55 : 0); c = [v(Math.floor(n / 36)), v(Math.floor(n / 6) % 6), v(n % 6)]; } }
  const [r, g, b] = c, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
  if (d < 28 || d / hi < 0.18) return hi < 45 ? 'panel' : hi < 80 ? 'line' : hi < 175 ? 'dim' : 'ink';
  const hue = ((hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  const name = hue < 18 || hue >= 320 ? 'rose' : hue < 68 ? 'cloud' : hue < 172 ? 'local' : hue < 250 ? 'mask' : 'violet';
  return hi < 100 ? `${name}-low` : name;
}
