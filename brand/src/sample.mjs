// The example session in the pictures: a small project, and a stand-in for Claude that follows a script.
// Everything else in the pictures is real: the tools run, the tests run, the guard masks, the numbers are counted.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { PAST } from './past.mjs';

const FILES = {
  'package.json': '{\n  "name": "harbor",\n  "type": "module",\n  "scripts": { "test": "node --test" }\n}\n',
  'README.md': '# Harbor\n\nSign-in for a small booking site.\n',
  '.gitignore': '.waddle\n',
  'AGENTS.md': 'Plain Node, no dependencies.\nEvery change comes with a test.\nNever write a PIN to a log.\n',
  'src/users.js': `const users = new Map([['alice', { pin: '4821', name: 'Alice' }]]);\n\nexport const find = (name) => users.get(name);\n`,
  'src/login.js': `import { find } from './users.js';\n\n// Returns the user, or null when the PIN is wrong.\nexport function login(name, pin, ip) {\n  const user = find(name);\n  if (!user || user.pin !== pin) return null;\n  return { name: user.name, at: Date.now() };\n}\n`,
  'src/server.js': `import { createServer } from 'node:http';\nimport { login } from './login.js';\n\nexport const server = createServer((req, res) => {\n  const { searchParams: q } = new URL(req.url, 'http://harbor');\n  const user = login(q.get('name'), q.get('pin'), req.socket.remoteAddress);\n  res.writeHead(user ? 200 : 401).end(user?.name);\n});\n`,
  'test/login.test.js': `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { login } from '../src/login.js';\n\ntest('the right PIN signs in', () => assert.equal(login('alice', '4821', '::1').name, 'Alice'));\ntest('a wrong PIN does not', () => assert.equal(login('alice', '0000', '::1'), null));\n`,
};
export function project(dir) {
  const put = (files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); } };
  put(FILES);
  const git = (...a) => execFileSync('git', ['-c', 'user.name=Harbor', '-c', 'user.email=harbor@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, stdio: 'ignore' });
  git('init', '-b', 'main'); git('add', '.'); git('commit', '-m', 'Sign-in with a PIN'); git('checkout', '-b', 'limit-logins');
  put({ '.waddle/rookery/core.md': 'Harbor signs people in with a PIN. Plain Node, no dependencies.\nTests: npm test. Small files, one job each.\n', '.waddle/rookery/Decisions.md': 'PINs stay four digits. Protection comes from limits, not from length.\n' });
}

const LIMIT = `// Five wrong tries, then a pause of fifteen minutes.\nconst TRIES = 5, PAUSE = 15 * 60_000;\nconst wrong = new Map();\n\nexport function blocked(key, now = Date.now()) {\n  const w = wrong.get(key);\n  return !!w && w.count >= TRIES && now - w.last < PAUSE;\n}\n\nexport function miss(key, now = Date.now()) {\n  const w = wrong.get(key);\n  const fresh = !w || now - w.last >= PAUSE;\n  wrong.set(key, { count: fresh ? 1 : w.count + 1, last: now });\n}\n\nexport const clear = (key) => wrong.delete(key);\n`;
const TEST = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { login } from '../src/login.js';\n\ntest('the sixth try is refused, even with the right PIN', () => {\n  for (let i = 0; i < 5; i++) login('alice', '0000', '203.0.113.7');\n  assert.equal(login('alice', '4821', '203.0.113.7'), null);\n});\n`;
const steps = (n) => ({ tool: 'steps', args: { steps: ['Read the sign-in', 'Find who calls it', 'Add the limit', 'Test it', 'Document it'].map((text, i) => ({ text, state: i < n ? 'done' : i === n ? 'now' : 'todo' })) } });
const agent = (who, task) => ({ tool: 'agent', args: { who, task } });

export const FIRST = 'Limit wrong PINs on the sign-in. Someone tried 400 of them on alice@example.com from 203.0.113.7.';
/** What the stand-in says, by who is asked and how often. */
const SCRIPT = {
  main: [
    [{ think: 'login() already gets the address but never uses it. A counter per name and address fits there.' }, { text: 'There is no limit at all, so a four digit PIN falls in minutes. I read the code first.' }, steps(0), { tool: 'read', args: { path: 'src/login.js' } }, { tool: 'read', args: { path: 'src/users.js' } }],
    [steps(1), agent('gentoo', 'Find every place that calls login() and say what it passes as the address.')],
    [{ text: 'One caller, and it passes the address. The counter goes into a file of its own.' }, steps(2), { tool: 'write', args: { path: 'src/limit.js', content: LIMIT } }],
    [{ tool: 'edit', args: { path: 'src/login.js', edits: [{ oldText: "import { find } from './users.js';\n", newText: "import { blocked, clear, miss } from './limit.js';\nimport { find } from './users.js';\n" }, { oldText: "  const user = find(name);\n  if (!user || user.pin !== pin) return null;\n", newText: "  const key = `${name} ${ip}`, user = find(name);\n  if (blocked(key)) return null;\n  if (!user || user.pin !== pin) return miss(key), null;\n  clear(key);\n" }] } }],
    [steps(3), { tool: 'write', args: { path: 'test/limit.test.js', content: TEST } }],
    [{ text: 'Rockhopper tests it while Macaroni writes it down.' }, agent('rockhopper', 'Run the tests, then look for a way around the limit in src/limit.js.'), agent('macaroni', 'Add a short section about the limit to README.md.')],
    [steps(5), { tool: 'show', args: { title: 'The limit comes before the PIN check', why: 'A blocked address gets the same empty answer as a wrong PIN, so it cannot tell that it is blocked.', path: 'src/login.js', from: 5, to: 11 } }, { tool: 'show', args: { title: 'The pause ends by itself', why: 'The last wrong try is compared with the clock. A timer for each address would fill the memory during an attack.', path: 'src/limit.js', from: 5, to: 8 } }],
    [{ text: 'The sign-in now stops after **five wrong PINs** and waits fifteen minutes. All three tests pass.\n\nRockhopper found one gap: the count is per address, so many addresses still get five tries each. A second limit per name closes it, but lets a stranger lock alice@example.com out.' }],
  ],
  Gentoo: [[{ tool: 'grep', args: { pattern: 'login\\(', path: '.' } }], [{ text: 'One caller: `src/server.js:6`. It passes `req.socket.remoteAddress`. Behind a proxy that is the address of the proxy.' }]],
  Rockhopper: [[{ tool: 'bash', args: { command: 'npm test 2>&1 | tail -12' } }], [{ tool: 'read', args: { path: 'src/limit.js' } }], [{ hold: 'agents' }, { text: 'All 3 tests pass. One way around it: the key holds the address, so each new address gets five more tries. `src/limit.js:5`' }]],
  Macaroni: [[{ tool: 'read', args: { path: 'README.md' } }], [{ hold: 'agents' }, { tool: 'edit', args: { path: 'README.md', edits: [{ oldText: 'Sign-in for a small booking site.\n', newText: 'Sign-in for a small booking site.\n\n## Limit\n\nFive wrong PINs from one address, then a pause of fifteen minutes.\n' }] } }], [{ text: 'Added a section called Limit to `README.md`, two lines.' }]],
  ask: [[{ think: 'The proxy sets x-forwarded-for.' }, { text: 'Behind the proxy every visitor has the same address. The server has to read the one the proxy passes on.' }, { tool: 'edit', args: { path: 'src/server.js', edits: [{ oldText: "q.get('pin'), req.socket.remoteAddress);", newText: "q.get('pin'), req.headers['x-forwarded-for'] ?? req.socket.remoteAddress);" }] } }], [{ text: 'Done.' }]],
  greet: [[{ tool: 'read', args: { path: 'src/server.js' } }], [{ tool: 'edit', args: { path: 'src/server.js', edits: [{ oldText: 'end(user?.name);', newText: 'end(user && `Good to see you, ${user.name}.`);' }] } }], [{ tool: 'bash', args: { command: 'npm test 2>&1 | tail -8' } }], [{ text: 'The answer now greets people by name. A wrong PIN still gets an empty 401. Both tests pass.' }]],
};
export const SECOND = 'Use the address the proxy passes on', THIRD = 'Greet people by name after they sign in';

export async function claude() {
  const turns = new Map(), holds = new Map();
  let used = 0.31;
  const gate = (name) => { if (!holds.has(name)) { let open; holds.set(name, { wait: new Promise((ok) => { open = ok; }), open }); } return holds.get(name); };
  const server = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => { raw += d; });
    req.on('end', async () => {
      const body = JSON.parse(raw), system = JSON.stringify(body.system ?? ''), first = JSON.stringify(body.messages[0]), past = PAST.find((p) => first.includes(p.asks[0]));
      const who = /You are (Gentoo|Rockhopper|Macaroni), an agent/.exec(system)?.[1] ?? past?.asks[0] ?? (first.includes('proxy passes on') ? 'ask' : first.includes(THIRD) ? 'greet' : 'main');
      // A second look at the same turn, such as a retry, gets the same answer.
      const n = body.messages.filter((m) => m.role === 'assistant').length; turns.set(who, n);
      const script = past?.script ?? SCRIPT[who], blocks = script[Math.min(n, script.length - 1)], tokens = Math.ceil(raw.length / 4), limits = /^claude/.test(body.model); if (limits) used += 0.012;
      // Private values come as stand-ins. The script has the real ones, so it says them the way the model would: with the stand-in it was given.
      const mail = /⟦EMAIL·\d+⟧/.exec(JSON.stringify(body.messages))?.[0] ?? 'the user', say = (t) => t.replaceAll('alice@example.com', mail);
      for (const b of blocks) if (b.hold) await gate(b.hold).wait;
      const day = Math.floor(Date.now() / 1000);
      res.writeHead(200, { 'content-type': 'text/event-stream', ...(limits && { 'anthropic-ratelimit-unified-5h-utilization': used.toFixed(3), 'anthropic-ratelimit-unified-5h-reset': day + 2 * 3600 + 840, 'anthropic-ratelimit-unified-7d-utilization': (0.12 + used / 10).toFixed(3), 'anthropic-ratelimit-unified-7d-reset': day + 4 * 86400 }) });
      const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send('message_start', { message: { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: Math.ceil(tokens / 8), cache_read_input_tokens: Math.floor(tokens * 7 / 8), output_tokens: 1 } } });
      let i = 0, out = 0; const list = blocks.filter((b) => !b.hold);
      for (const b of list) {
        const text = b.think ?? say(b.text ?? JSON.stringify(b.args)), kind = b.think ? 'thinking' : b.tool ? 'tool_use' : 'text'; out += Math.ceil(text.length / 4);
        send('content_block_start', { index: i, content_block: kind === 'thinking' ? { type: kind, thinking: '', signature: '' } : kind === 'tool_use' ? { type: kind, id: `toolu_${who.replace(/\W/g, '')}${n}${i}`, name: b.tool, input: {} } : { type: kind, text: '' } });
        for (const piece of text.match(text.length > 9000 ? /[\s\S]{1,2000}/g : /[\s\S]{1,24}/g)) { send('content_block_delta', { index: i, delta: kind === 'thinking' ? { type: 'thinking_delta', thinking: piece } : kind === 'tool_use' ? { type: 'input_json_delta', partial_json: piece } : { type: 'text_delta', text: piece } }); await new Promise((ok) => setTimeout(ok, 6)); }
        if (kind === 'thinking') send('content_block_delta', { index: i, delta: { type: 'signature_delta', signature: `sig${who}${n}` } });
        send('content_block_stop', { index: i++ });
      }
      send('message_delta', { delta: { stop_reason: list.some((b) => b.tool) ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: out } });
      send('message_stop', {}); res.end();
    });
  });
  // This address reaches the same machine but does not count as local, so the guard treats it as a cloud.
  await new Promise((ok) => server.listen(0, '0.0.0.0', ok));
  return { url: `http://0.0.0.0:${server.address().port}`, open: (name) => gate(name).open(), turns, close() { server.closeAllConnections(); server.close(); } };
}

/** Stands in for `gh`: the pull requests of the example projects. Nothing asks GitHub. */
export function hub(dir) {
  const one = (number, title, state, plus, minus, more) => ({ number, title, state, headRefName: `change-${number}`, isDraft: false, isCrossRepository: false, additions: plus, deletions: minus, url: `https://github.com/example/harbor/pull/${number}`, author: { login: 'ada' }, updatedAt: '2026-01-01T00:00:00Z', ...more }), ok = { conclusion: 'SUCCESS' }, waits = { status: 'QUEUED' };
  const all = {
    'harbor-open': [one(12, 'Limit wrong PINs on the sign-in', 'OPEN', 55, 21, { headRefName: 'limit-logins', statusCheckRollup: [ok, waits, waits] }), one(11, 'A queue for bookings', 'OPEN', 140, 8, { isDraft: true, statusCheckRollup: [ok, ok, ok] })],
    'harbor-closed': [one(10, 'Sessions end after a day', 'MERGED', 32, 6), one(8, 'Longer PINs', 'CLOSED', 18, 4)],
    'tides-open': [one(5, 'Heights in five centimetre steps', 'OPEN', 24, 9, { headRefName: 'main', statusCheckRollup: [ok, ok] })], 'tides-closed': [],
  };
  mkdirSync(dir, { recursive: true }); for (const [name, list] of Object.entries(all)) writeFileSync(join(dir, name), JSON.stringify(list));
  writeFileSync(join(dir, 'gh'), `#!/bin/sh\nat=tides; case "$PWD" in *harbor*) at=harbor;; esac\ncase "$1" in\n  repo) echo "{\\"nameWithOwner\\":\\"example/$at\\",\\"url\\":\\"https://github.com/example/$at\\",\\"isPrivate\\":true}";;\n  issue) echo '[]';;\n  pr) cat "${dir}/$at-$4";;\nesac\n`, { mode: 0o755 });
  return dir;
}
