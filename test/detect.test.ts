import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  for (const text of ['a'.repeat(1e6), 'a.'.repeat(5e5), '1 '.repeat(5e5), 'token='.repeat(1e5), '-'.repeat(1e6), 'A1'.repeat(5e5), ':'.repeat(1e6), '+1 23 '.repeat(1e5), 'http://a:'.repeat(1e5), '-----BEGIN PRIVATE KEY-----'.repeat(2e4)]) {
    const start = performance.now();
    vault.mask(text);
    const ms = performance.now() - start;
    assert.ok(ms < 1500, `${text.slice(0, 12)}… took ${Math.round(ms)} ms`);
  }
});
