// Finds personal data and secrets in text and swaps them for stand-ins such as ⟦IBAN·1⟧, and back.
// Values live in memory only. They are found again from the transcript after a restart.
import { isIPv6 } from 'node:net';
import { userInfo } from 'node:os';

type Hit = { start: number; end: number; type: string };
type Rule = { type: string; find: (text: string) => Iterable<Hit> };

const digits = (s: string) => s.replace(/\D/g, '');

function luhn(value: string) {
  let sum = 0;
  for (let i = 0; i < value.length; i++) {
    let n = +value[value.length - 1 - i]!;
    if (i % 2 && (n *= 2) > 9) n -= 9;
    sum += n;
  }
  return sum % 10 === 0;
}

function tckn(value: string) {
  const d = [...value].map(Number);
  const odd = d[0]! + d[2]! + d[4]! + d[6]! + d[8]!, even = d[1]! + d[3]! + d[5]! + d[7]!;
  return (((odd * 7 - even) % 10) + 10) % 10 === d[9] && (odd + even + d[9]!) % 10 === d[10];
}

const IBAN_LENGTH: Record<string, number> = { AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GE: 22, GR: 27, HR: 21, HU: 28, IE: 22, IL: 23, IS: 26, IT: 27, KW: 30, KZ: 20, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MT: 31, NL: 18, NO: 15, PK: 24, PL: 28, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27, TR: 26, UA: 29 };

function mod97(iban: string) {
  let rest = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) for (const n of String(parseInt(c, 36))) rest = (rest * 10 + +n) % 97;
  return rest === 1;
}

function* ibans(text: string): Iterable<Hit> {
  for (const m of text.matchAll(/(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?=[ -]?[A-Za-z0-9])/g)) {
    const need = IBAN_LENGTH[m[0].slice(0, 2).toUpperCase()];
    if (!need) continue;
    let value = '', i = m.index;
    for (; i < text.length && value.length < need; i++) {
      const c = text[i]!;
      if (/[A-Za-z0-9]/.test(c)) value += c;
      else if (!/[ -]/.test(c) || !/[A-Za-z0-9]/.test(text[i + 1] ?? '')) break;
    }
    if (value.length === need && !/[A-Za-z0-9]/.test(text[i] ?? '') && mod97(value.toUpperCase())) yield { start: m.index, end: i, type: 'IBAN' };
  }
}

const rule = (type: string, re: RegExp, ok: (match: string) => boolean = () => true): Rule => ({
  type,
  *find(text) {
    for (const m of text.matchAll(re)) {
      if (ok(m[0])) yield { start: m.index, end: m.index + m[0].length, type };
    }
  },
});

// `password = "…"`, `api_key: …`. Bare words such as `token: string` or `process.env.X` are code, not secrets.
const ASSIGNED = /(?:passw(?:or)?d|passphrase|parola|[şs]ifre|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s{0,3}[:=]\s{0,3}(?:"([^"\n]{6,200})"|'([^'\n]{6,200})'|([^\s"'`,;(){}<>[\]$]{8,200}))/gi;
function* assigned(text: string): Iterable<Hit> {
  for (const m of text.matchAll(ASSIGNED)) {
    const quoted = m[1] ?? m[2], value = quoted ?? m[3]!;
    if (/^(?:process|env|os|import|config|req|this)\b[.[]/.test(value) || value.includes('⟦') || (!quoted && !(/\d/.test(value) && /[a-z]/i.test(value)))) continue;
    const start = m.index + m[0].length - value.length - (quoted === undefined ? 0 : 1);
    yield { start, end: start + value.length, type: 'KEY' };
  }
}

// Order matters: an earlier rule wins where two overlap.
const RULES: Rule[] = [
  rule('KEY', /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|$)/g),
  rule('KEY', /(?<![\w-])eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/g),
  rule('KEY', /(?<![\w-])(?:sk-[\w-]{16,}|(?:sk|rk|pk)_(?:live|test)_\w{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abposr]-[\w-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{30,}|ya29\.[\w-]{20,}|npm_\w{30,}|hf_\w{20,}|SG\.[\w-]{16,}\.[\w-]{16,})/g),
  rule('KEY', /(?<=:\/\/[^\s:@/]{1,100}:)[^\s@/]{3,200}(?=@)/g),
  { type: 'KEY', find: assigned },
  { type: 'IBAN', find: ibans },
  rule('CARD', /(?<![\w.])[2-6]\d{3}(?:[ -]?\d){9,15}(?![\w])/g, (v) => { const d = digits(v); return d.length >= 13 && d.length <= 19 && luhn(d); }),
  rule('TCKN', /(?<![\w.])[1-9]\d{10}(?!\w)/g, tckn),
  rule('PHONE', /(?<![\w.])\+\d{1,3}[ .-]?(?:\(\d{1,4}\)|\d{1,4})(?:[ .-]?\d{2,4}){2,4}(?!\w)/g, (v) => { const n = digits(v).length; return n >= 8 && n <= 15; }),
  rule('PHONE', /(?<![\w.])(?:0 ?5\d{2}|\(0?5\d{2}\))[ -]?\d{3}[ -]?\d{2}[ -]?\d{2}(?!\w)/g),
  rule('PHONE', /(?<![\w.])5\d{2}[ -]\d{3}[ -]\d{2}[ -]\d{2}(?!\w)/g),
  rule('EMAIL', /(?<![\w.+-])[\w.+-]{1,64}@(?:[a-z0-9-]{1,63}\.){1,6}[a-z]{2,24}(?![\w-])/gi, (v) => !/^git@/i.test(v)),
  rule('IP', /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.]*\w)/g, (v) => v.split('.').every((n) => +n < 256 && String(+n) === n) && !/^(127\.|0\.0\.0\.0$|255\.)/.test(v)),
  rule('IP', /(?<![\w:.])[0-9a-f:]{6,39}(?![\w:])/gi, (v) => /\d/.test(v) && v.split(':').length > 3 && isIPv6(v)),
  rule('HOST', /(?<![\w.-])(?:[a-z0-9-]{1,63}\.){1,6}(?:internal|intranet|corp|lan|local)(?![\w(-]|\.\w)/gi, (v) => /[\d-]/.test(v) || /\.(internal|intranet|corp|lan)$/i.test(v)),
];

const STAND_IN = /⟦([A-Z]+)·(\d+)⟧/g;
const COMMON_USERS = new Set(['admin', 'administrator', 'ubuntu', 'debian', 'runner', 'vagrant', 'docker', 'nobody', 'guest', 'owner', 'codespace']);

export class Vault {
  #byValue = new Map<string, string>();
  #byToken = new Map<string, string>();
  #count = new Map<string, number>();
  #user: RegExp | undefined;
  /** Grows with every new value; masked copies made for an older version are stale. */
  version = 0;

  constructor(user = safeUser()) {
    if (user.length >= 4 && !COMMON_USERS.has(user.toLowerCase())) this.#user = new RegExp(`(?<![\\w])${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'g');
  }

  get size() { return this.#byValue.size; }

  #token(type: string, value: string) {
    let token = this.#byValue.get(value);
    if (!token) {
      const n = (this.#count.get(type) ?? 0) + 1;
      this.#count.set(type, n);
      token = `⟦${type}·${n}⟧`;
      this.#byValue.set(value, token);
      this.#byToken.set(token, value);
      this.version++;
    }
    return token;
  }

  mask(text: string): string {
    if (text.length < 4) return text;
    const hits: Hit[] = [];
    for (const r of RULES) for (const h of r.find(text)) if (!hits.some((x) => h.start < x.end && x.start < h.end)) hits.push(h);
    if (hits.length) {
      hits.sort((a, b) => a.start - b.start);
      let out = '', at = 0;
      for (const h of hits) { out += text.slice(at, h.start) + this.#token(h.type, text.slice(h.start, h.end)); at = h.end; }
      text = out + text.slice(at);
    }
    // A value found once is a value everywhere, also where no rule would catch it.
    for (const [value, token] of this.#byValue) if (value.length >= 6 && !token.startsWith('⟦USER') && text.includes(value)) text = text.replaceAll(value, () => token);
    if (this.#user) text = text.replace(this.#user, (m) => this.#token('USER', m));
    return text;
  }

  unmask(text: string): string {
    return text.includes('⟦') ? text.replace(STAND_IN, (token) => this.#byToken.get(token) ?? token) : text;
  }

  /** True if the text holds a real value that the model only knows by its stand-in. */
  holds(text: string): boolean {
    for (const [value, token] of this.#byValue) if (!token.startsWith('⟦USER') && text.includes(value)) return true;
    return false;
  }
}

function safeUser() { try { return userInfo().username; } catch { return ''; } }

/** Counts the different stand-ins in a text, by type. */
export function tally(text: string): Record<string, number> {
  const seen = new Set<string>(), out: Record<string, number> = {};
  for (const m of text.matchAll(STAND_IN)) if (!seen.has(m[0])) { seen.add(m[0]); out[m[1]!] = (out[m[1]!] ?? 0) + 1; }
  return out;
}
