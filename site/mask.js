// The detectors of Penguin's src/membrane/detect.ts and ids.ts, for this page. Same rules, same order.
// Left out: the user name, which a web page does not know.
(() => {
  'use strict';
  // National ID and tax numbers. Numbers of several countries look alike, so all of them share one name: ⟦ID·1⟧.
  // Two ways in: the form and check digits fit, or a word such as "SSN" stands right before it.
  const digits = (s) => s.replace(/\D/g, '');
  const sum = (d, weights) => weights.reduce((s, w, i) => s + w * +d[i], 0);
  const date = (month, day) => +month > 0 && +month < 13 && +day > 0 && +day < 32;

  function luhn(value) {
    let sum = 0;
    for (let i = 0; i < value.length; i++) {
      let n = +value[value.length - 1 - i];
      if (i % 2 && (n *= 2) > 9) n -= 9;
      sum += n;
    }
    return sum % 10 === 0;
  }

  function brazil(v) {
    const d = digits(v), check = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); return ((s * 10) % 11) % 10 === +d[n]; };
    return !/^(\d)\1+$/.test(d) && check(9) && check(10);
  }

  function germany(v) {
    const d = digits(v), often = [...'0123456789'].map((c) => d.slice(0, 10).split(c).length - 1).filter((n) => n > 1);
    if (often.length !== 1 || often[0] > 3) return false;
    let p = 10;
    for (let i = 0; i < 10; i++) p = (((+d[i] + p) % 10 || 10) * 2) % 11;
    return (11 - p) % 10 === +d[10];
  }

  function norway(v) {
    const d = digits(v);
    return date(String(+d.slice(2, 4) % 40), String(+d.slice(0, 2) % 40)) && sum(d, [3, 7, 6, 1, 8, 9, 4, 5, 2, 1]) % 11 === 0 && sum(d, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2, 1]) % 11 === 0;
  }

  function belgium(v) {
    const d = digits(v), first = +d.slice(0, 9), key = +d.slice(9);
    return +d.slice(2, 4) % 20 < 13 && +d.slice(4, 6) < 32 && (97 - (first % 97) === key || 97 - ((2e9 + first) % 97) === key);
  }

  function france(v) {
    const d = v.replace(/ /g, '').toUpperCase().replace('2A', '19').replace('2B', '18');
    return 97 - (+d.slice(0, 13) % 97) === +d.slice(13);
  }

  const ITALY_ODD = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
  function italy(v) {
    const c = v.replace(/ /g, '').toUpperCase(), value = (x) => (/\d/.test(x) ? +x : x.charCodeAt(0) - 65);
    let s = 0;
    for (let i = 0; i < 15; i++) s += i % 2 ? value(c[i]) : ITALY_ODD[value(c[i])];
    return s % 26 === value(c[15]);
  }

  function spain(v) {
    const c = v.replace(/[.-]/g, '').toUpperCase();
    return 'TRWAGMYFPDXBNJZSQVHLCKE'[+c.slice(0, -1).replace(/^[XYZ]/, (x) => String('XYZ'.indexOf(x))) % 23] === c.at(-1);
  }

  /** Sweden writes the year first and has a check digit. Denmark writes the day first and has none. */
  function nordic(v) {
    const d = digits(v), s = d.slice(-10);
    return (date(s.slice(2, 4), String(+s.slice(4, 6) % 60)) && luhn(s)) || (d.length === 10 && date(d.slice(2, 4), d.slice(0, 2)));
  }

  const TURN = [[1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]];
  /** Verhoeff's check digit, as in India. */
  function verhoeff(v) {
    let c = 0;
    [...digits(v)].reverse().forEach((x, i) => {
      const n = i % 8 ? TURN[i % 8 - 1][+x] : +x;
      c = c < 5 ? (n < 5 ? (c + n) % 5 : 5 + (c + n) % 5) : (n < 5 ? 5 + (c - n) % 5 : (c - n + 5) % 5);
    });
    return c === 0;
  }

  function singapore(v) {
    const c = v.toUpperCase(), r = (sum(c.slice(1), [2, 7, 6, 5, 4, 3, 2]) + (/[TG]/.test(c[0]) ? 4 : 0)) % 11;
    return c[0] === 'M' ? /[KLJNPQRTUWX]$/.test(c) : (/[ST]/.test(c[0]) ? 'JZIHGFEDCBA' : 'XWUTRQPNMLK')[r] === c[8];
  }

  const NOT_BEFORE = '(?<![A-Za-z0-9.+]|\\d-)', NOT_AFTER = '(?![A-Za-z0-9]|[.-]\\d)';
  const form = (re, ok = () => true) => [new RegExp(`${NOT_BEFORE}(?:${re.source})${NOT_AFTER}`, `g${re.flags}`), ok];

  const ID_FORMS = [
    form(/(?!000|666)\d{3}([- ])(?!00)\d\d\1(?!0000)\d{4}/, (v) => v[0] !== '9' || +v.slice(4, 6) >= 50), // United States
    form(/\d{3}([- ])\d{3}\1\d{3}/, (v) => luhn(digits(v)) && +digits(v) > 0), // Canada
    form(/(?!BG|GB|NK|KN|TN|NT|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d\d ?\d\d ?\d\d ?[A-D]/i), // United Kingdom, National Insurance
    form(/\d{3} \d{3} \d{4}/, (v) => sum(digits(v), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11 === 0), // United Kingdom, NHS
    form(/\d{3}\.?\d{3}\.?\d{3}-?\d\d/, brazil),
    form(/[A-Z][AEIOUX][A-Z]{2}\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[HMX][A-Z]{5}[A-Z\d]\d/i), // Mexico
    form(/[1-9]\d ?\d{3} ?\d{3} ?\d{3}/, germany),
    form(/[1-478] ?\d\d ?\d\d ?(?:\d\d|2[AB]) ?\d{3} ?\d{3} ?\d\d/i, france),
    form(/[A-Z]{3} ?[A-Z]{3} ?[\dL-NP-V]{2}[A-EHLMPRST][\dL-NP-V]{2} ?[A-Z][\dL-NP-V]{3}[A-Z]/i, italy),
    form(/(?:[XYZ]-?\d{7}|\d\d\.?\d{3}\.?\d{3})-?[A-HJ-NP-TV-Z]/i, spain),
    form(/\d{4}\.\d\d\.\d{3}/, (v) => sum(digits(v), [9, 8, 7, 6, 5, 4, 3, 2, -1]) % 11 === 0), // Netherlands
    form(/\d\d[. ]?\d\d[. ]?\d\d[- ]?\d{3}[. ]?\d\d/, belgium),
    form(/\d{11}/, (v) => date(String(+v.slice(2, 4) % 20), v.slice(4, 6)) && sum(v, [1, 3, 7, 9, 1, 3, 7, 9, 1, 3, 1]) % 10 === 0), // Poland
    form(/\d{6} ?\d{5}/, norway),
    form(/(?:19|20)?\d{6}[-+]\d{4}(?!-[\da-f]{4}-)/i, nordic),
    form(/\d{6}[-+A-FU-Y]\d{3}[\dA-FHJ-NPR-Y]/i, (v) => '0123456789ABCDEFHJKLMNPRSTUVWXY'[+(v.slice(0, 6) + v.slice(7, 10)) % 31] === v[10].toUpperCase()), // Finland
    form(/756\.?\d{4}\.?\d{4}\.?\d\d/, (v) => sum(digits(v), [1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1]) % 10 === 0), // Switzerland
    form(/(?<!\d{4}[- ])[2-9]\d{3}([- ])\d{4}\1\d{4}(?![- ]\d{4})/, verhoeff), // India, Aadhaar
    form(/[A-Z]{3}P[A-Z]\d{4}[A-Z]/), // India, PAN
    form(/[1-9]\d{5}(?:19|20)\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dX]/i, (v) => '10X98765432'[sum(v, [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]) % 11] === v[17].toUpperCase()), // China
    form(/\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])-[1-8]\d{6}/), // South Korea
    form(/[STFGM]\d{7}[A-Z]/i, singapore),
    // South Africa. Times in milliseconds start with 17 and can look the same.
    form(/(?!17)\d{6} ?\d{4} ?[01]\d\d/, (v) => date(v.slice(2, 4), v.slice(4, 6)) && luhn(digits(v))),
  ];

  const WORDS = 'ssn|itin|social[ _-]?(?:security|insurance)|nino|national[ _-]?(?:id|identity|identification|insurance)|identity[ _-]?card|nhs|bsn|burgerservice|sofi|tfn|tax[ _-]?(?:file|id|payer[ _-]?id)|steuer[ _-]?(?:id|nummer)|passport|aadha?ar|cpf|curp|cuil|rut|dni|nif|nir|codice[ _-]?fiscale|pesel|personnummer|f[øo]dselsnummer|cpr|cnp|nric|my[ _-]?number|マイナンバー';
  const AFTER = String.raw`(?:[ _-]?(?:number|nummer|num|no|nr|code|card)\.?)?(?:\\?["'])?(?:\s{0,3}(?:[:=#]|\bis\b)\s{0,3}|\s{1,3}|,)(?:\\?["'])?([A-Z]{0,3}\d(?:[ .-]?\d){5,17}[A-Z]?|(?=(?:[A-Z]{0,9}\d){4})[A-Z\d]{8,10})`;
  const NAMED = [new RegExp(`(?:${WORDS})${AFTER}${NOT_AFTER}`, 'gi'), new RegExp(`\\bSIN${AFTER}${NOT_AFTER}`, 'g')];

  /** Numbers without a form of their own, by the word before them: "SSN 078051120". */
  function* named(text) {
    for (const re of NAMED) for (const m of text.matchAll(re)) {
      if (/^\d{4}-\d\d-\d\d$/.test(m[1])) continue;
      const end = m.index + m[0].length;
      yield { start: end - m[1].length, end, type: 'ID' };
    }
  }

  function tckn(value) {
    const d = [...value].map(Number);
    const odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
    return (((odd * 7 - even) % 10) + 10) % 10 === d[9] && (odd + even + d[9]) % 10 === d[10];
  }

  const IBAN_LENGTH = { AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GE: 22, GR: 27, HR: 21, HU: 28, IE: 22, IL: 23, IS: 26, IT: 27, KW: 30, KZ: 20, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MT: 31, NL: 18, NO: 15, PK: 24, PL: 28, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27, TR: 26, UA: 29 };

  function mod97(iban) {
    let rest = 0;
    for (const c of iban.slice(4) + iban.slice(0, 4)) for (const n of String(parseInt(c, 36))) rest = (rest * 10 + +n) % 97;
    return rest === 1;
  }

  function* ibans(text) {
    for (const m of text.matchAll(/(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?=[ -]?[A-Za-z0-9])/g)) {
      const need = IBAN_LENGTH[m[0].slice(0, 2).toUpperCase()];
      if (!need) continue;
      let value = '', i = m.index;
      for (; i < text.length && value.length < need; i++) {
        const c = text[i];
        if (/[A-Za-z0-9]/.test(c)) value += c;
        else if (!/[ -]/.test(c) || !/[A-Za-z0-9]/.test(text[i + 1] ?? '')) break;
      }
      if (value.length === need && !/[A-Za-z0-9]/.test(text[i] ?? '') && mod97(value.toUpperCase())) yield { start: m.index, end: i, type: 'IBAN' };
    }
  }

  const isIPv6 = (v) => { try { return !!new URL(`http://[${v}]/`); } catch { return false; } };

  const rule = (type, re, ok = () => true) => function* (text) {
    for (const m of text.matchAll(re)) if (ok(m[0])) yield { start: m.index, end: m.index + m[0].length, type };
  };

  const ASSIGNED = /(?:passw(?:or)?d|passphrase|parola|[şs]ifre|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s{0,3}[:=]\s{0,3}(?:"([^"\n]{6,200})"|'([^'\n]{6,200})'|([^\s"'`,;(){}<>[\]$]{8,200}))/gi;
  function* assigned(text) {
    for (const m of text.matchAll(ASSIGNED)) {
      const quoted = m[1] ?? m[2], value = quoted ?? m[3];
      if (/^(?:process|env|os|import|config|req|this)\b[.[]/.test(value) || value.includes('⟦') || (!quoted && !(/\d/.test(value) && /[a-z]/i.test(value)))) continue;
      const start = m.index + m[0].length - value.length - (quoted === undefined ? 0 : 1);
      yield { start, end: start + value.length, type: 'KEY' };
    }
  }

  // Order matters: an earlier rule wins where two overlap.
  const RULES = [
    rule('KEY', /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|$)/g),
    rule('KEY', /(?<![\w-])eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/g),
    rule('KEY', /(?<![\w-])(?:sk-[\w-]{16,}|(?:sk|rk|pk)_(?:live|test)_\w{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abposr]-[\w-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{30,}|ya29\.[\w-]{20,}|npm_\w{30,}|hf_\w{20,}|SG\.[\w-]{16,}\.[\w-]{16,})/g),
    rule('KEY', /(?<=:\/\/[^\s:@/]{1,100}:)[^\s@/]{3,200}(?=@)/g),
    assigned,
    ibans,
    rule('CARD', /(?<![\w.])[2-6]\d{3}(?:[ -]?\d){9,15}(?![\w])/g, (v) => { const d = digits(v); return d.length >= 13 && d.length <= 19 && luhn(d); }),
    rule('TCKN', /(?<![\w.])[1-9]\d{10}(?!\w)/g, tckn),
    rule('PHONE', /(?<![\w.])\+\d{1,3}[ .-]?(?:\(\d{1,4}\)|\d{1,4})(?:[ .-]?\d{2,4}){2,4}(?!\w)/g, (v) => { const n = digits(v).length; return n >= 8 && n <= 15; }),
    rule('PHONE', /(?<![\w.])(?:0 ?5\d{2}|\(0?5\d{2}\))[ -]?\d{3}[ -]?\d{2}[ -]?\d{2}(?!\w)/g),
    rule('PHONE', /(?<![\w.])5\d{2}[ -]\d{3}[ -]\d{2}[ -]\d{2}(?!\w)/g),
    rule('EMAIL', /(?<![\w.+-])[\w.+-]{1,64}@(?:[a-z0-9-]{1,63}\.){1,6}[a-z]{2,24}(?![\w-])/gi, (v) => !/^git@/i.test(v)),
    rule('IP', /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.]*\w)/g, (v) => v.split('.').every((n) => +n < 256 && String(+n) === n) && !/^(127\.|0\.0\.0\.0$|255\.)/.test(v)),
    rule('IP', /(?<![\w:.])[0-9a-f:]{6,39}(?![\w:])/gi, (v) => /\d/.test(v) && v.split(':').length > 3 && isIPv6(v)),
    rule('HOST', /(?<![\w.-])(?:[a-z0-9-]{1,63}\.){1,6}(?:internal|intranet|corp|lan|local)(?![\w(-]|\.\w)/gi, (v) => /[\d-]/.test(v) || /\.(internal|intranet|corp|lan)$/i.test(v)),
    ...ID_FORMS.map(([re, ok]) => rule('ID', re, ok)),
    named,
  ];

  /** Splits a text into parts. A part with a `token` was found and is what the model gets in its place. */
  function parts(text) {
    if (text.length < 4) return [{ text }];
    const hits = [];
    for (const find of RULES) for (const h of find(text)) if (!hits.some((x) => h.start < x.end && x.start < h.end)) hits.push(h);
    hits.sort((a, b) => a.start - b.start);
    const tokens = new Map(), count = {};
    let out = [], at = 0;
    for (const h of hits) {
      const value = text.slice(h.start, h.end);
      if (!tokens.has(value)) tokens.set(value, `⟦${h.type}·${(count[h.type] = (count[h.type] ?? 0) + 1)}⟧`);
      if (h.start > at) out.push({ text: text.slice(at, h.start) });
      out.push({ text: value, token: tokens.get(value), type: h.type });
      at = h.end;
    }
    if (at < text.length) out.push({ text: text.slice(at) });
    // A value found once is a value everywhere, also where no rule would catch it.
    for (const [value, token] of tokens) if (value.length >= 6) out = out.flatMap((p) => {
      if (p.token || !p.text.includes(value)) return [p];
      return p.text.split(value).flatMap((t, i) => [...(i ? [{ text: value, token, type: token.slice(1, token.indexOf('·')) }] : []), ...(t ? [{ text: t }] : [])]);
    });
    return out;
  }

  window.PenguinMask = { parts };
})();
