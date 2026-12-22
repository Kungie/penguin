// The conversations that were there before the example session: another project, other models, and one long talk that fills a context.
// Only the questions and answers are scripted. The files are really written and read, and the app counts and folds them itself.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Large files, computed: berths, depths and a table of high water. No personal data and nothing that looks like it.
const PIERS = ['North', 'South', 'East', 'West', 'Inner', 'Outer'], range = (n) => Array.from({ length: n }, (_, i) => i);
const berth = (i) => ({ id: `${PIERS[i % 6][0]}${1 + Math.floor(i / 6)}`, pier: PIERS[i % 6], length: 6 + (i * 7) % 13, draft: 1.5 + (i % 5) / 4, power: i % 3 !== 0, water: i % 4 !== 0 });
const table = (n, from = 0) => `[\n${range(n).map((i) => `  ${JSON.stringify(berth(i + from))}`).join(',\n')}\n]\n`;
const high = (day, k) => Math.round((185 + day * 49 + k * 745) % 1440), hour = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const tides = (days, from = 0) => `day,first,second,height\n${range(days).map((d) => `${d + from + 1},${hour(high(d + from, 0))},${hour(high(d + from, 1))},${(3.1 + 1.4 * Math.sin((d + from) / 2.35)).toFixed(2)}`).join('\n')}\n`;
const cases = (n, what, from = 0) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { ${what} } from '../src/${what}.js';\n\n${range(n).map((i) => { const b = berth(i + from); return `test('${what} at ${b.id}, a boat of ${b.length} m', () => assert.equal(${what}('${b.id}', { length: ${b.length}, draft: ${b.draft} }).ok, true));`; }).join('\n')}\n`;
const chart = (n, from = 0) => `// One outline for each berth, in metres from the harbour light.\nexport const outlines = {\n${range(n).map((i) => { const b = berth(i + from), x = (i % 24) * 9, y = Math.floor(i / 24) * 22; return `  ${b.id}: 'M${x} ${y}h${b.draft * 2}v${b.length}h-${b.draft * 2}Z',`; }).join('\n')}\n};\n`;
const LOG = range(1400).map((i) => `${hour((i * 3) % 1440)} ${['plan', 'tide', 'berth', 'map'][i % 4]} ${berth(i % 300).id} ${12 + (i * 37) % 90} ms`).join('\n');

const FILES = {
  'package.json': '{\n  "name": "tides",\n  "type": "module",\n  "scripts": { "test": "node --test" }\n}\n',
  'README.md': '# Tides\n\nTells a boat when it can enter, and where it fits.\n',
  '.gitignore': '.penguin\nlog\n',
  'AGENTS.md': 'Metres and local time everywhere.\nNo dependency without a reason.\n',
  'src/enter.js': `// A boat can enter while there is half a metre of water under it.\nconst SPARE = 0.5;\n\nexport const enter = (depth, height, draft) => depth + height - draft >= SPARE;\n`,
  'test/enter.test.js': `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { enter } from '../src/enter.js';\n\ntest('enough water', () => assert.equal(enter(1.2, 3.1, 2), true));\ntest('too little', () => assert.equal(enter(1.2, 0.9, 2), false));\n`,
  'log/server.log': `${LOG}\n`,
  '.penguin/rookery/core.md': `Tides tells a boat when it can enter and where it fits. Plain Node, no dependencies. Tests: npm test.\nHeights are metres above chart datum. Times are local. A boat needs half a metre under it.\n\n## Berths\n\n${range(84).map((i) => { const b = berth(i); return `- ${b.id}: ${b.pier} pier, up to ${b.length} m, draft ${b.draft} m${b.power ? ', power' : ''}`; }).join('\n')}\n`,
  ...Object.fromEntries(['Decisions', 'Where the depths come from', 'How a berth is chosen', 'Spring and neap tides', 'What the map leaves out', 'Prices by season', 'Names of the piers', 'Rounding of heights', 'Clock changes', 'Old export format', 'Slow requests', 'Wind limits'].map((t) => [`.penguin/rookery/${t}.md`, `# ${t}\n\nSee core.md.\n`])),
};
export function second(dir) {
  for (const [f, text] of Object.entries(FILES)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  const git = (...a) => execFileSync('git', ['-c', 'user.name=Tides', '-c', 'user.email=tides@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, stdio: 'ignore' });
  git('init', '-b', 'main'); git('add', '.'); git('commit', '-m', 'When a boat can enter');
}

const write = (path, content) => ({ tool: 'write', args: { path, content } }), read = (path) => ({ tool: 'read', args: { path } }), run = (command) => ({ tool: 'bash', args: { command } });
/** One long talk: what is asked, what the model does, what it answers. */
const LONG = [
  ['Plan the berths for the whole season', [write('data/berths.json', table(860))], 'There are 860 berths in the list now, with length, draft, power and water.'],
  ['Now the high water for the year', [write('data/tides.csv', tides(366))], 'The table has two high waters a day and the height of the first.'],
  ['Check both files', [read('data/berths.json'), read('data/tides.csv')], 'Both files read back complete. No berth is listed twice.'],
  ['Draw the outlines for the map', [write('src/outlines.js', chart(860))], 'Each berth has an outline of its own, measured from the harbour light.'],
  ['Write tests for the berths', [write('test/fits.test.js', cases(420, 'fits'))], 'One test for each of the first 420 berths. The function comes next.'],
  ['What was slow yesterday?', [run('cat log/server.log')], 'The map takes longest. The cache is empty after each start, so the first visit pays for all of it.'],
  ['Add the berths of the second harbour', [write('data/berths-2.json', table(980, 860))], 'The second harbour has 980 berths, in the same form.'],
  ['And its outlines', [write('src/outlines-2.js', chart(980, 860))], 'The outlines of the second harbour are in a file of their own.'],
  ['Compare the two harbours', [read('data/berths-2.json'), read('data/berths.json')], 'The second harbour has more berths over 15 m. Power is as common in both.'],
  ['Tests for the second harbour too', [write('test/fits-2.test.js', cases(860, 'fits', 860))], 'The tests cover 860 berths of the second harbour.'],
  ['Continue the tides for seven years more', [write('data/tides-2.csv', tides(2557, 366))], 'The table goes on without a gap at the new year.'],
  ['Look at the log once more', [run('cat log/server.log'), read('data/tides-2.csv')], 'The slow requests are all first visits. A cache that is filled at the start would end that.'],
  ['Then write the function', [write('src/fits.js', `import { readFileSync } from 'node:fs';\n\nconst list = ['berths', 'berths-2'].flatMap((f) => JSON.parse(readFileSync(new URL(\`../data/\${f}.json\`, import.meta.url), 'utf8')));\nconst berths = new Map(list.reverse().map((b) => [b.id, b]));\n\n/** Whether a boat fits a berth. */\nexport function fits(id, boat) {\n  const b = berths.get(id);\n  return { ok: !!b && boat.length <= b.length && boat.draft <= b.draft };\n}\n`)], 'A boat fits when neither its length nor its draft is larger than the berth allows.'],
  ['Run the tests', [run('npm test 2>&1 | tail -9')], 'All tests pass, for both harbours.'],
];
export const PAST = [
  { cwd: 'tides', model: ['google', 'gemini-pro-latest'], hours: 74, asks: ['Why is the first visit to the map slow?'], script: [[read('src/enter.js')], [{ text: 'The cache is empty after a start. The first visit fills it, and every later one is fast.' }]] },
  { cwd: 'tides', model: ['anthropic', 'claude-opus-5-6'], hours: 49, asks: ['Round heights to five centimetres'], script: [[{ text: 'Rounding belongs in the display. The sum keeps the exact height, or a boat may get a berth too early.' }]] },
  { cwd: 'harbor', model: ['openai', 'gpt-6.2-sol'], hours: 27, asks: ['Which pages can a browser cache?'], script: [[read('src/server.js')], [{ text: 'None of them now. The start page can stay in the cache for an hour. The sign-in must never be kept.' }]] },
  { cwd: 'harbor', model: ['google', 'gemini-pro-latest'], hours: 5, asks: ['Write a short text for the sign-in page'], script: [[{ text: 'Sign in with your name and your PIN.\n\nForgot it? Ask at the harbour office.' }]] },
  { cwd: 'tides', model: ['openai', 'gpt-6.2-sol'], hours: 2, long: true, asks: LONG.map(([q]) => q), script: LONG.flatMap(([, tools, text]) => [tools, [{ text }]]) },
];
