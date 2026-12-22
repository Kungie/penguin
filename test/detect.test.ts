import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { tally, Vault } from '../src/membrane/detect.ts';

// Every value here is made up or a published test value.
const PRIVATE: [string, string][] = [
  ['EMAIL', 'alice.kaya@example.com'],
  ['IBAN', 'TR33 0006 1005 1978 6457 8413 26'],
  ['IBAN', 'tr330006100519786457841326'],
  ['IBAN', 'DE89 3704 0044 0532 0130 00'],
  ['TCKN', '10000000146'],
  ['CARD', '4242 4242 4242 4242'],
  ['PHONE', '+90 532 000 00 00'],
  ['PHONE', '0532 000 00 00'],
  ['PHONE', '532 000 00 00'],
  ['IP', '203.0.113.7'],
  ['IP', '2001:db8::8a2e:370:7334'],
  ['HOST', 'db-prod-2.internal'],
  ['KEY', 'sk-ant-api03-AAAABBBBCCCCDDDD1234'],
  ['KEY', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'],
  ['KEY', 'AKIAIOSFODNN7EXAMPLE'],
  ['USER', 'testuser'],
  // Published examples of each country, or made up with a check digit that fits.
  ['ID', '078-05-1120'], ['ID', '078 05 1120'], ['ID', '912-70-1234'], // United States
  ['ID', '046 454 286'], ['ID', '046-454-286'], // Canada
  ['ID', 'AB 12 34 56 C'], ['ID', 'ab123456c'], ['ID', '943 476 5919'], // United Kingdom
  ['ID', '529.982.247-25'], ['ID', '52998224725'], // Brazil
  ['ID', 'HEGG560427MVZRRL04'], // Mexico
  ['ID', '86 095 742 719'], ['ID', '86095742719'], // Germany
  ['ID', '2 55 08 14 168 025 38'], ['ID', '185057800608491'], // France
  ['ID', 'RSSMRA85T10A562S'], ['ID', 'RSS MRA 85T10 A562S'], // Italy
  ['ID', '12345678Z'], ['ID', '12.345.678-Z'], ['ID', 'X1234567L'], // Spain
  ['ID', '1112.22.333'], // Netherlands
  ['ID', '85.07.30-033.28'], ['ID', '85073003328'], // Belgium
  ['ID', '44051401359'], // Poland
  ['ID', '01019010046'], ['ID', '010190 10046'], // Norway
  ['ID', '811218-9876'], ['ID', '19811218-9876'], // Sweden
  ['ID', '010190-1234'], // Denmark
  ['ID', '131052-308T'], // Finland
  ['ID', '756.9217.0769.85'], ['ID', '7569217076985'], // Switzerland
  ['ID', '2341 2341 2346'], ['ID', 'ABCPE1234F'], // India
  ['ID', '11010519491231002X'], // China
  ['ID', '900101-1234567'], // South Korea
  ['ID', 'S1234567D'], // Singapore
  ['ID', '8001015009087'], // South Africa
];

test('finds each kind and gives it back unchanged', () => {
  for (const [type, value] of PRIVATE) {
    const vault = new Vault('testuser');
    for (const text of [value, `a ${value} b`, `"${value}"`, `(${value}),`, `x: ${value}.`, `${value}\n`]) {
      const masked = vault.mask(text);
      assert.ok(!masked.includes(value), `${type} left in: ${masked}`);
      assert.deepEqual(Object.keys(tally(masked)), [type], masked);
      assert.equal(vault.unmask(masked), text);
      assert.equal(vault.mask(masked), masked, 'masking twice changes nothing');
    }
  }
});

test('finds secrets by the name they are assigned to', () => {
  const vault = new Vault('');
  for (const [text, secret] of [['password = "correct horse"', 'correct horse'], ['API_KEY=abc123def456', 'abc123def456'], ['{"token":"q1w2e3r4"}', 'q1w2e3r4'], ['postgres://app:hunter2@db/x', 'hunter2'], ['şifre: kedi12345', 'kedi12345']] as const) {
    const masked = vault.mask(text);
    assert.ok(!masked.includes(secret), masked);
    assert.equal(vault.unmask(masked), text);
  }
});

test('finds other ID numbers by the word before them', () => {
  const vault = new Vault('');
  for (const [text, id] of [
    ['SSN 078051120', '078051120'], ['ssn: 078051120', '078051120'], ['"ssn":"078051120"', '078051120'], ['{\\"customerSsn\\":\\"078051120\\"}', '078051120'], ['user_ssn = 078051120', '078051120'],
    ['SIN 046454286', '046454286'], ['BSN: 111222333', '111222333'], ['TFN 123 456 782', '123 456 782'], ['passport no. AB1234567', 'AB1234567'],
    ['Passport number: C01X00T47', 'C01X00T47'], ['national_id=99887766', '99887766'], ['CPF 111.222.333-44', '111.222.333-44'], ['Tax ID: 12-3456789', '12-3456789'], ['ssn\n078051120', '078051120'],
  ] as const) {
    const masked = vault.mask(text);
    assert.ok(!masked.includes(id), masked);
    assert.deepEqual(Object.keys(tally(masked)), ['ID'], masked);
    assert.equal(vault.unmask(masked), text);
  }
});

test('the website finds the same as the app', () => {
  const page = { window: {} as any, URL };
  runInNewContext(readFileSync(new URL('../site/mask.js', import.meta.url), 'utf8'), page);
  for (const [type, value] of [...PRIVATE, ['ID', 'SSN 078051120'], ['ID', 'SIN 046454286']]) {
    if (type === 'USER') continue;
    const text = `a ${value} b`;
    const shown = page.window.PenguinMask.parts(text).map((p: any) => p.token ?? p.text).join('');
    assert.equal(shown, new Vault('').mask(text));
  }
});

test('finds hosts in addresses and private keys', () => {
  const vault = new Vault('');
  assert.equal(vault.mask('https://git.corp/x'), 'https://⟦HOST·1⟧/x');
  const pem = '-----BEGIN RSA PRIVATE KEY-----\nMIIE\nabc\n-----END RSA PRIVATE KEY-----';
  assert.equal(vault.mask(`k\n${pem}\nz`), 'k\n⟦KEY·1⟧\nz');
});

test('leaves ordinary code alone', () => {
  const vault = new Vault('testuser');
  for (const text of [
    'const token: string = readToken();', 'password: process.env.DB_PASSWORD', 'npm i pkg@1.2.3', 'git clone git@github.com:a/b.git',
    'http://127.0.0.1:3000 and 0.0.0.0', 'Date.now() // 1766361600000', 'std::vector<int> a::b', '12:30:45', 'sha 4e90120abc', 'id 10000000147',
    'TR99 0006 1005 1978 6457 8413 26', '4242 4242 4242 4241', '.env.local', 'settings.local.json', 'secret(ctx)', 'import x from "./internal/y"', 'v1.2.3.4.5',
    '000-12-3456', '078-05-112', '1-078-05-1120-9', '2024-12-22', '20:30 2024-01-15', '123 456 789', '100 000 000', '1704067200000', '1712010000000', '52998224724', '86095742710', '0.86095742719',
    '550e8400-e29b-41d4-a716-446655440000', 'ssn: string', 'classname 123456', 'basin 123456', 'SELECT ssn FROM users', 'ssn_length = 9', 'passport 0.7.0', '"passport": "^0.7.0"', 'passport 2030-01-01', '#12345678', '12345678', '192.168', 'ORDER-12345678',
  ]) assert.equal(vault.mask(text), text);
});

test('a value found once is masked everywhere', () => {
  const vault = new Vault('');
  vault.mask('password = "kestrel-blue"');
  assert.equal(vault.mask('log: kestrel-blue'), 'log: ⟦KEY·1⟧');
  assert.ok(vault.holds('echo kestrel-blue'));
});

test('stays fast on large and hostile input', () => {
  const vault = new Vault('testuser');
  for (const text of ['a'.repeat(1e6), 'a.'.repeat(5e5), '1 '.repeat(5e5), 'token='.repeat(1e5), '-'.repeat(1e6), 'A1'.repeat(5e5), ':'.repeat(1e6), '+1 23 '.repeat(1e5), 'http://a:'.repeat(1e5), 'ssn '.repeat(2e5), 'ssn: 12 '.repeat(1e5), '123-45-678 '.repeat(1e5), '86095742710 '.repeat(1e5), 'AB12 '.repeat(2e5), '-----BEGIN PRIVATE KEY-----'.repeat(2e4)]) {
    const start = performance.now();
    vault.mask(text);
    const ms = performance.now() - start;
    // Hostile input would take minutes. The rest is room for slow build machines.
    assert.ok(ms < 5000, `${text.slice(0, 12)}… took ${Math.round(ms)} ms`);
  }
});
