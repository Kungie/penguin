// National ID and tax numbers. Numbers of several countries look alike, so all of them share one name: ⟦ID·1⟧.
// Two ways in: the form and check digits fit, or a word such as "SSN" stands right before it.
const digits = (s: string) => s.replace(/\D/g, '');
const sum = (d: string, weights: number[]) => weights.reduce((s, w, i) => s + w * +d[i]!, 0);
const date = (month: string, day: string) => +month > 0 && +month < 13 && +day > 0 && +day < 32;

export function luhn(value: string) {
  let sum = 0;
  for (let i = 0; i < value.length; i++) {
    let n = +value[value.length - 1 - i]!;
    if (i % 2 && (n *= 2) > 9) n -= 9;
    sum += n;
  }
  return sum % 10 === 0;
}

function brazil(v: string) {
  const d = digits(v), check = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i]! * (n + 1 - i); return ((s * 10) % 11) % 10 === +d[n]!; };
  return !/^(\d)\1+$/.test(d) && check(9) && check(10);
}

function germany(v: string) {
  const d = digits(v), often = [...'0123456789'].map((c) => d.slice(0, 10).split(c).length - 1).filter((n) => n > 1);
  if (often.length !== 1 || often[0]! > 3) return false;
  let p = 10;
  for (let i = 0; i < 10; i++) p = (((+d[i]! + p) % 10 || 10) * 2) % 11;
  return (11 - p) % 10 === +d[10]!;
}

function norway(v: string) {
  const d = digits(v);
  return date(String(+d.slice(2, 4) % 40), String(+d.slice(0, 2) % 40)) && sum(d, [3, 7, 6, 1, 8, 9, 4, 5, 2, 1]) % 11 === 0 && sum(d, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2, 1]) % 11 === 0;
}

function belgium(v: string) {
  const d = digits(v), first = +d.slice(0, 9), key = +d.slice(9);
  return +d.slice(2, 4) % 20 < 13 && +d.slice(4, 6) < 32 && (97 - (first % 97) === key || 97 - ((2e9 + first) % 97) === key);
}

function france(v: string) {
  const d = v.replace(/ /g, '').toUpperCase().replace('2A', '19').replace('2B', '18');
  return 97 - (+d.slice(0, 13) % 97) === +d.slice(13);
}

const ITALY_ODD = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
function italy(v: string) {
  const c = v.replace(/ /g, '').toUpperCase(), value = (x: string) => (/\d/.test(x) ? +x : x.charCodeAt(0) - 65);
  let s = 0;
  for (let i = 0; i < 15; i++) s += i % 2 ? value(c[i]!) : ITALY_ODD[value(c[i]!)]!;
  return s % 26 === value(c[15]!);
}

function spain(v: string) {
  const c = v.replace(/[.-]/g, '').toUpperCase();
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[+c.slice(0, -1).replace(/^[XYZ]/, (x) => String('XYZ'.indexOf(x))) % 23] === c.at(-1);
}

/** Sweden writes the year first and has a check digit. Denmark writes the day first and has none. */
function nordic(v: string) {
  const d = digits(v), s = d.slice(-10);
  return (date(s.slice(2, 4), String(+s.slice(4, 6) % 60)) && luhn(s)) || (d.length === 10 && date(d.slice(2, 4), d.slice(0, 2)));
}

const TURN = [[1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]];
/** Verhoeff's check digit, as in India. */
function verhoeff(v: string) {
  let c = 0;
  [...digits(v)].reverse().forEach((x, i) => {
    const n = i % 8 ? TURN[i % 8 - 1]![+x]! : +x;
    c = c < 5 ? (n < 5 ? (c + n) % 5 : 5 + (c + n) % 5) : (n < 5 ? 5 + (c - n) % 5 : (c - n + 5) % 5);
  });
  return c === 0;
}

function singapore(v: string) {
  const c = v.toUpperCase(), r = (sum(c.slice(1), [2, 7, 6, 5, 4, 3, 2]) + (/[TG]/.test(c[0]!) ? 4 : 0)) % 11;
  return c[0] === 'M' ? /[KLJNPQRTUWX]$/.test(c) : (/[ST]/.test(c[0]!) ? 'JZIHGFEDCBA' : 'XWUTRQPNMLK')[r] === c[8];
}

const NOT_BEFORE = '(?<![A-Za-z0-9.+]|\\d-)', NOT_AFTER = '(?![A-Za-z0-9]|[.-]\\d)';
const form = (re: RegExp, ok: (match: string) => boolean = () => true): [RegExp, (match: string) => boolean] => [new RegExp(`${NOT_BEFORE}(?:${re.source})${NOT_AFTER}`, `g${re.flags}`), ok];

export const ID_FORMS = [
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
  form(/\d{6}[-+A-FU-Y]\d{3}[\dA-FHJ-NPR-Y]/i, (v) => '0123456789ABCDEFHJKLMNPRSTUVWXY'[+(v.slice(0, 6) + v.slice(7, 10)) % 31] === v[10]!.toUpperCase()), // Finland
  form(/756\.?\d{4}\.?\d{4}\.?\d\d/, (v) => sum(digits(v), [1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1]) % 10 === 0), // Switzerland
  form(/(?<!\d{4}[- ])[2-9]\d{3}([- ])\d{4}\1\d{4}(?![- ]\d{4})/, verhoeff), // India, Aadhaar
  form(/[A-Z]{3}P[A-Z]\d{4}[A-Z]/), // India, PAN
  form(/[1-9]\d{5}(?:19|20)\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dX]/i, (v) => '10X98765432'[sum(v, [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]) % 11] === v[17]!.toUpperCase()), // China
  form(/\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])-[1-8]\d{6}/), // South Korea
  form(/[STFGM]\d{7}[A-Z]/i, singapore),
  // South Africa. Times in milliseconds start with 17 and can look the same.
  form(/(?!17)\d{6} ?\d{4} ?[01]\d\d/, (v) => date(v.slice(2, 4), v.slice(4, 6)) && luhn(digits(v))),
];

const WORDS = 'ssn|itin|social[ _-]?(?:security|insurance)|nino|national[ _-]?(?:id|identity|identification|insurance)|identity[ _-]?card|nhs|bsn|burgerservice|sofi|tfn|tax[ _-]?(?:file|id|payer[ _-]?id)|steuer[ _-]?(?:id|nummer)|passport|aadha?ar|cpf|curp|cuil|rut|dni|nif|nir|codice[ _-]?fiscale|pesel|personnummer|f[øo]dselsnummer|cpr|cnp|nric|my[ _-]?number|マイナンバー';
const AFTER = String.raw`(?:[ _-]?(?:number|nummer|num|no|nr|code|card)\.?)?(?:\\?["'])?(?:\s{0,3}(?:[:=#]|\bis\b)\s{0,3}|\s{1,3}|,)(?:\\?["'])?([A-Z]{0,3}\d(?:[ .-]?\d){5,17}[A-Z]?|(?=(?:[A-Z]{0,9}\d){4})[A-Z\d]{8,10})`;
const NAMED = [new RegExp(`(?:${WORDS})${AFTER}${NOT_AFTER}`, 'gi'), new RegExp(`\\bSIN${AFTER}${NOT_AFTER}`, 'g')];

/** Numbers without a form of their own, by the word before them: "SSN 078051120". */
export function* named(text: string) {
  for (const re of NAMED) for (const m of text.matchAll(re)) {
    if (/^\d{4}-\d\d-\d\d$/.test(m[1]!)) continue;
    const end = m.index + m[0].length;
    yield { start: end - m[1]!.length, end, type: 'ID' };
  }
}
