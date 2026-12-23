// Extensions: a catalogue to add from, what is added, and hooks. Nothing here is on before you switch it on.
import { call, fill, h, own, sq, t } from './kit.js';
import { on, S, tell } from './state.js';
import { notice, say } from './composer.js';
import { toggle } from './side.js';
import { link } from './text.js';

const SHELVES = { discover: 'Discover', added: 'Added', hooks: 'Hooks' }, OFTEN = ['github', 'playwright', 'context7', 'figma', 'linear', 'sentry', 'notion', 'supabase'];
let shelf = null, words = '', open = null, market = null, fixing = false, again = () => {};
export const leaveExtensions = () => { shelf = null; words = ''; open = null; };
const row = (...kids) => h('div', { style: 'display:flex;gap:18px;align-items:center' }, kids);
const way = (s) => s.url ?? [s.command, ...(s.args ?? [])].join(' ');
const store = (s) => { notice('Connecting', 'mask'); return call('saveMcp', s).then(() => { notice(''); again(); }, (e) => { say(e); again(); }); };
const fix = (s) => async (e) => { fixing = true; e.target.disabled = true; e.target.textContent = t(s.needs === 'signin' ? 'Waits for the browser' : 'Connecting'); try { await call('mcpFix', { name: s.name, room: S.current }); } catch (x) { say(x); } fixing = false; again(); };
const mend = (s) => s.needs && h('button.link', { onclick: fix(s) }, s.needs === 'signin' ? 'Sign in' : 'Try again');
const stands = (s) => s.needs && h('p.stands', { title: s.wrong || null }, sq(s.needs === 'signin' ? 'cloud' : 'rose'), s.needs === 'signin' ? 'Needs a sign-in' : s.name === 'figma' ? 'No answer. Open Figma and switch on its MCP server' : 'No answer');

/** One thing to add. A click on it says who made it and what it would run or reach. */
function offer(o, servers) {
  const has = servers.find((s) => s.name === o.name);
  return h('div.offer', h('div.set', h('button.grow', { 'aria-expanded': String(open === o.name), onclick() { open = open === o.name ? null : o.name; again(); } }, h('div.cut', own(o.title), h('small', own(o.by))), h('p.cut', o.about)), has ? mend(has) || h('span.dim', 'Added') : h('button.btn', { 'aria-label': `Add ${o.title}`, onclick: () => store({ name: o.name }) }, 'Add')),
    open === o.name && h('div.more', h('p.brings', h('span', o.url ? 'Reaches' : 'Runs'), h('code', way(o))), o.account && h('p.brings', h('span', 'Account'), 'Signs in with your own'), h('p.brings', h('span', 'Site'), link(o.site, o.site.replace('https://', '')))));
}
function discover(servers) {
  const list = h('div'), find = (o) => `${o.title} ${o.by} ${o.about} ${o.group}`.toLowerCase().includes(words.trim().toLowerCase());
  const draw = () => {
    const hits = market.filter(find), part = (name, of) => of.length > 0 && [h('h4', name), h('div.offers', of.map((o) => offer(o, servers)))];
    if (words.trim()) return fill(list, hits.length ? h('div.offers', { style: 'margin-top:20px' }, hits.map((o) => offer(o, servers))) : h('p.dim', { style: 'margin-top:20px' }, 'Nothing found. Add your own under Added.'));
    const rest = market.filter((o) => !OFTEN.includes(o.name));
    fill(list, part('Often used', OFTEN.map((n) => market.find((o) => o.name === n)).filter(Boolean)), [...new Set(rest.map((o) => o.group))].map((g) => part(g, rest.filter((o) => o.group === g))));
  };
  draw();
  return [h('input.field', { type: 'search', value: words, placeholder: 'Find an extension', 'aria-label': 'Find an extension', spellcheck: 'false', style: 'margin-top:20px', oninput(e) { words = e.target.value; draw(); } }), list, h('p.dim', { style: 'margin-top:22px' }, 'A server sees what the agent sends it, with the real values. That is why each one asks first.')];
}
async function added(servers) {
  const list = await call('plugins'), skills = await call('skills', S.current ? { room: S.current } : { cwd: S.last ?? undefined }).catch(() => ({ list: [], own: [] })), run = (what, a) => { notice('Changing', 'mask'); return call(what, a).then((l) => { notice(''); S.plugins = l; tell('plugins'); again(); }, (e) => { say(e); again(); }); };
  // What it can run is said in full before it is switched on.
  const brings = (p) => [...p.commands.map((c) => ['Command', `/${c.name}`]), ...p.panels.map((x) => ['Panel', x.name]), ...p.hooks.map((x) => ['Runs', x.run]), ...p.mcp.map((s) => ['Server', way(s)])];
  const name = h('input.field', { placeholder: 'Name', style: 'width:160px' }), to = h('input.field', { placeholder: 'https:// address, or a command', spellcheck: 'false' }), at = () => to.value.trim();
  const from = h('input.field', { placeholder: 'Folder, or https:// git address', spellcheck: 'false', onkeydown(e) { if (e.key === 'Enter') add(); } }), add = () => { if (from.value.trim()) run('pluginAdd', { from: from.value }); };
  return [h('h4', 'Servers'), servers.length ? servers.map((s) => h('div.set', h('div.grow', own(s.title ?? s.name), h('p.cut', { title: way(s) }, s.about), stands(s)), row(mend(s), h('button.link', { onclick: () => store({ name: s.name, remove: true }) }, 'Remove'), toggle(s.on, (on) => store({ name: s.name, on }), s.title ?? s.name)))) : h('p.dim', 'None yet'),
    h('div.adds', name, to, h('button.btn', { onclick: () => store({ name: name.value.trim(), ...(/^https?:/.test(at()) ? { url: at() } : { command: at() }) }) }, 'Add')),
    h('h4', 'Plugins'), list.length ? list.map((p) => h('div.set', h('div.grow', own(p.name), h('p', own(p.wrong ?? p.about)), brings(p).map(([k, v]) => h('p.brings', h('span', k), h('code', own(v))))), row(h('button.link', { onclick: () => run('pluginRemove', { name: p.name }) }, 'Remove'), toggle(p.on, (on) => run('pluginSet', { name: p.name, on }), p.name)))) : h('p.dim', 'None yet'),
    h('div.adds', from, h('button.btn', { onclick: add }, 'Add')), h('p.dim', { style: 'margin-top:14px' }, 'A new plugin is off. What it runs has your rights on this Mac.'),
    h('h4', 'Skills'), skills.list.length > 0 && h('div.set', h('div.grow', 'Use the skills of this project', h('p', 'Instructions from .agents/skills and .claude/skills, read when a task fits')), toggle(skills.on, (on) => call('trust', { room: S.current, on }).catch(say), t('Use the skills of this project'))),
    [...skills.list, ...skills.own].map((s) => h('div.set', h('div.grow', own(s.name), h('p.cut', { title: s.about }, own(s.about))), h('span'))), !skills.list.length && !skills.own.length && h('p.dim', 'None yet')];
}
async function hooks() {
  const list = await call('hooks'), keep = (l) => call('saveHooks', { hooks: l }).then(again, (e) => { say(e); again(); }), WHEN = { start: 'When a session starts', before: 'Before a tool', after: 'After a tool', done: 'When it is done' };
  const f = { name: h('input.field', { placeholder: 'Name' }), when: h('select', Object.entries(WHEN).map(([v, l]) => h('option', { value: v }, t(l)))), tools: h('input.field', { placeholder: 'Tools, or empty for all: edit write bash' }), run: h('textarea.field', { rows: 3, placeholder: 'Command. $WADDLE_FILE, $WADDLE_COMMAND and $WADDLE_TOOL are set', style: 'font-family:var(--mono);font-size:.93em;resize:vertical' }) };
  f.when.value = 'after';
  return [h('div', { style: 'margin-top:14px' }, list.map((x) => h('div.set', h('div.grow', x.ready ? x.name : own(x.name), h('p.cut', { title: x.run }, h('span', WHEN[x.when]), '  ', own(x.tools))), row(!x.ready && h('button.link', { onclick: () => keep(list.filter((y) => y !== x)) }, 'Remove'), toggle(x.on, (on) => keep(list.map((y) => (y === x ? { ...y, on } : y))), x.name))))),
    h('h4', 'New hook'), h('div', { style: 'display:grid;gap:8px;margin-top:8px' }, h('div', { style: 'display:flex;gap:8px' }, f.name, h('span.pick', f.when)), f.tools, f.run, h('div', h('button.btn', { onclick: () => keep([...list, { name: f.name.value, when: f.when.value, tools: f.tools.value, run: f.run.value, on: true }]) }, 'Add'))),
    h('p.dim', { style: 'margin-top:14px' }, 'Exit code 2 before a tool stops it. Hooks live in your own folder, never in a project.')];
}
export async function drawExtensions(redraw) {
  again = redraw;
  const servers = await call('mcp'); market ??= await call('market');
  shelf ??= servers.some((s) => s.needs) ? 'added' : 'discover';
  return [h('div.ways', { role: 'tablist' }, Object.entries(SHELVES).map(([id, name]) => h(`button.link${id === shelf ? '.on' : ''}`, { role: 'tab', 'aria-selected': String(id === shelf), onclick() { shelf = id; again(); } }, name))), await { discover, added, hooks }[shelf](servers)];
}
on('servers', () => { if (S.page === 'extensions' && !fixing && !document.querySelector('.page')?.contains(document.activeElement)) again(); });
