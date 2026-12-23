// node brand/src/shots.mjs [name …]  →  brand/shots/*.png: pictures of the real app, 1440 by 900 at 2x. With names it writes only those.
// It runs with an empty home of its own on the example project of sample.mjs. No real model is asked and all personal data is invented.
import { spawn } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANTHROPIC_MODELS } from '@earendil-works/pi-ai/providers/anthropic.models';
import { DEEPSEEK_MODELS } from '@earendil-works/pi-ai/providers/deepseek.models';
import { GOOGLE_MODELS } from '@earendil-works/pi-ai/providers/google.models';
import { OPENAI_MODELS } from '@earendil-works/pi-ai/providers/openai.models';
import { named } from './mac.mjs';
import { PAST, second } from './past.mjs';
import { claude, FIRST, hub, project, SECOND, THIRD } from './sample.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url)), out = join(root, 'brand/shots'), KEY = 'pictures-of-the-app';
const home = realpathSync(mkdtempSync(join(tmpdir(), 'waddle-shots-'))), work = join(home, 'harbor'), other = join(home, 'tides'), own = join(home, '.waddle'), profile = join(home, 'chrome');
mkdirSync(work); mkdirSync(other); mkdirSync(join(own, 'agent'), { recursive: true }); mkdirSync(out, { recursive: true }); project(work); second(other);
const model = await claude();
// A key that is none, so that the list of models is the one a person sees after signing in. One model of each provider answers through the stand-in.
const here = ({ id, name, reasoning, input, cost, contextWindow, maxTokens, thinkingLevelMap }) => ({ id, name, reasoning, input, cost, contextWindow, maxTokens, thinkingLevelMap, api: 'anthropic-messages', baseUrl: model.url });
writeFileSync(join(own, 'agent', 'models.json'), JSON.stringify({ providers: {
  anthropic: { apiKey: 'none', baseUrl: model.url }, openai: { apiKey: 'none', models: [here(OPENAI_MODELS['gpt-6.2-sol'])] }, google: { apiKey: 'none', models: [here(GOOGLE_MODELS['gemini-pro-latest'])] },
} }));
writeFileSync(join(own, 'app.json'), JSON.stringify({ seen: ['setup', 'main', 'files', 'context', 'changes', 'browser', 'github', 'usage', 'people', 'local', 'settings', 'mine', 'schedule', 'terminal', 'phone', 'extensions', 'profile', 'inbox'], folders: [work, other], projects: [work, other], last: work,
  layout: { mine: ['steps', 'pulls', 'limits', 'context', 'changes', 'agents', 'local'], width: 340, left: true, near: 248, shut: [] }, pulls: true }));

// A shell in the pictures says where it is, not whose machine this is.
writeFileSync(join(home, '.zshrc'), "PROMPT='%1~ %# '\n");
writeFileSync(join(own, 'settings.json'), JSON.stringify({ name: 'Ada', tone: 'mask', bird: 'emperor', sound: 'off' }));
// Agents that have been at work for some weeks.
writeFileSync(join(own, 'levels.json'), JSON.stringify({ emperor: { xp: 7400, tasks: 212 }, macaroni: { xp: 4100, tasks: 131 }, rockhopper: { xp: 2150, tasks: 88 }, gentoo: { xp: 1300, tasks: 61 }, little: { xp: 520, tasks: 34 } }));

const until = (child, from, what) => new Promise((ok, no) => { let s = ''; child[from].on('data', (d) => { s += d; const m = what.exec(s); if (m) ok(m[0]); }); child.once('exit', () => no(new Error(s || 'ended'))); });
const node = spawn(process.execPath, [join(root, 'bin/waddle-app.mjs')], { env: { ...process.env, PATH: `${hub(join(home, 'hub'))}:${process.env.PATH}`, ...named('Studio'), HOME: home, WADDLE_HOME: own, WADDLE_KEY: KEY, SHELL: '/bin/zsh', ZDOTDIR: home }, stdio: ['ignore', 'pipe', 'inherit'] });
const browser = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  const [url, dev] = await Promise.all([until(node, 'stdout', /http:\S+/), until(browser, 'stderr', /ws:\/\/\S+/)]);
  const tab = (await (await fetch(`http://${new URL(dev).host}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok));
  let n = 0; const waits = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { m.error ? waits.get(m.id)[1](new Error(m.error.message)) : waits.get(m.id)[0](m.result); waits.delete(m.id); } });
  const send = (method, params = {}) => new Promise((ok, no) => { waits.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params })); });
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const js = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const $=(q)=>document.querySelector(q),call=async(n,a)=>(await fetch('/api/'+n,{method:'POST',headers:{'x-waddle':'${KEY}'},body:JSON.stringify(a)})).json();${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description}\n${code}`); return r.result.value; };
  const only = process.argv.slice(2), shot = async (name) => { await pause(700); if (only.length && !only.includes(name)) return; writeFileSync(join(out, `${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log(name); };
  const write = async (text) => { await js(`const t=$('.box textarea');t.focus();t.value='';t.dispatchEvent(new Event('input'))`); if (text) await send('Input.insertText', { text }); };
  const press = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code }); };

  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url }); await pause(2500);
  // `room` is the session in the window. The page keeps it, so ask the page's own modules.
  const id = () => js(`return (await import('/state.js')).S.current`), wait = async (what, code) => { for (let i = 0; i < 300; i++) { if (await js(code)) return; await pause(100); } throw new Error(`waited for ${what}: ${await js(`const {S}=await import('/state.js'),r=S.rooms.get(S.current);return JSON.stringify([r.meta,[...r.items.values()].slice(-5)])`)}`); };
  const state = `const {S}=await import('/state.js'),m=S.rooms.get(S.current)?.meta;`, api = (name, args) => js(`return call('${name}',${JSON.stringify(args)})`), panel = (p) => js(`$('[data-panel=${p}]').click()`), tell = (what, v) => js(`(await import('/state.js')).tell('${what}',${JSON.stringify(v)})`);
  const say = async (text) => { await write(text); await press('Enter', 13); };
  const done = `${state} return !m.busy&&S.rooms.get(S.current).items.size>1`, need = async (what, code) => { if (await js(code)) return true; console.log(`${what}: not in the app yet, no picture`); return false; };

  // What was there before: other projects, other models. The long one shows how a full context looks.
  let room;
  for (const p of PAST) {
    await tell('new', p.cwd === 'tides' ? other : work); await pause(700); room = await id();
    await api('model', { room, provider: p.model[0], id: p.model[1] }); await api('mode', { room, mode: 'auto' });
    for (const [i, ask] of p.asks.entries()) { await say(ask); await wait(ask, `${state} const you=[...S.rooms.get(S.current).items.values()].filter((i)=>i.kind==='you').length; return you>${i}`); await wait(ask, done); }
    if (!p.long) continue;
    await tell('jump'); await panel('context'); await shot('context');
  }

  // They all happened just now. Move each one back to its hour, as if they had come over some days, and let the window read them again.
  // The same for what they used. The stand-in answers at once, so give those answers the pace of a real model.
  const spent = join(own, 'usage.jsonl'); let used = readFileSync(spent, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  for (const file of globSync(join(own, 'agent', 'sessions', '**', '*.jsonl'))) {
    const text = readFileSync(file, 'utf8'), p = PAST.find((x) => text.includes(JSON.stringify(x.asks[0]))); if (!p) continue;
    const back = p.hours * 3_600_000, { id: session } = JSON.parse(text.slice(0, text.indexOf('\n')));
    used = used.map((r) => (r.session === session ? { ...r, at: r.at - back, ms: Math.round(r.out * 14) } : r));
    writeFileSync(file, text.replace(/"timestamp":(\d{13})/g, (_, t) => `"timestamp":${t - back}`).replace(/"timestamp":"(\d{4}-[^"]+Z)"/g, (_, t) => `"timestamp":"${new Date(Date.parse(t) - back).toISOString()}"`));
  }
  writeFileSync(spent, `${used.map((r) => JSON.stringify(r)).join('\n')}\n`);
  await send('Page.navigate', { url }); await pause(2500);

  await tell('new', work); await pause(900); room = await id(); const example = room; await panel('mine');
  await api('model', { room, provider: 'anthropic', id: 'claude-opus-5-6' }); await api('effort', { room, effort: 'high' }); await api('mode', { room, mode: 'auto' });
  await say(FIRST);
  await wait('two agents', `${state} return m.agents.filter((a)=>a.state==='works').length===2`); await pause(2500); await shot('session');
  await js(`$('.talk').scrollTop=0`); await shot('session-top');
  model.open('agents'); await wait('the end', `${state} return !m.busy&&S.rooms.get(S.current).items.size>5`); await tell('jump'); await panel('changes'); await pause(400); await js(`[...document.querySelectorAll('.file')].find((f)=>f.title==='src/login.js').click()`); await shot('answer');
  await panel('usage'); await shot('usage');
  await tell('new', work); await pause(900); room = await id(); await api('mode', { room, mode: 'ask' }); await say(SECOND);
  await wait('a question', `${state} return !!m.ask`); await panel('mine'); await shot('ask'); await press('Enter', 13); await wait('the end', `${state} return !m.busy`);
  await tell('new', work); await pause(900); await shot('app');
  await tell('go', example); await pause(700);
  await js(`$('.pickbtn[title=Attach]').click()`); await shot('attach'); await press('Escape', 27);
  await write('/'); await shot('commands'); await press('Escape', 27);
  await write('Alice is at alice@example.com and +1 202 555 0147. Card 4242 4242 4242 4242.'); await shot('mask'); await write('');
  // Six models of several providers, as a person with some accounts and Ollama would see them. Names, sizes and prices are those of the catalogue.
  const row = (provider, m) => ({ provider, id: m.id, name: m.name, window: m.contextWindow, in: m.cost.input, out: m.cost.output, local: false });
  const some = { claude: [row('anthropic', ANTHROPIC_MODELS['claude-opus-5-6']), row('anthropic', ANTHROPIC_MODELS['claude-sonnet-5-6'])], chatgpt: [row('openai', OPENAI_MODELS['gpt-6.2-sol'])], gemini: [row('google', GOOGLE_MODELS['gemini-4-argon'])] };
  await js(`const {S}=await import('/state.js'),some=${JSON.stringify(some)},f=window.fetch;window.fetch=(u,...a)=>String(u).endsWith('/api/local')?new Promise(()=>{}):f(u,...a);window.kept=S.models;S.models={families:S.models.families.map((f)=>({...f,models:some[f.id]})),local:[{provider:'local-11434',id:'qwen3:8b',name:'qwen3:8b',window:32768,local:true}],other:[${JSON.stringify(row('deepseek', DEEPSEEK_MODELS['deepseek-v4-pro']))}]};$('.pickbtn[title^=Model]').click()`);
  await shot('models'); await press('Escape', 27); await js(`(await import('/state.js')).S.models=window.kept`);
  await panel('people'); await shot('agents');
  await js(`$('.search').click()`); await send('Input.insertText', { text: 'cache' }); await pause(600);
  if (await need('Search in past sessions', `return !!$('.find .list b')`)) await shot('search'); await press('Escape', 27);
  await tell('page', 'files'); await pause(500); if (await need('Context page', `return !!$('.papers')`)) await shot('files');
  await tell('page', 'extensions'); await pause(1200); await shot('extensions');
  await tell('page', null); room = await id();
  if (await need('Agentic effort', `${state} return m.efforts.includes('agentic')`)) { await api('effort', { room, effort: 'agentic' }); await pause(600); await shot('agentic'); await api('effort', { room, effort: 'high' }); }
  await panel('mine'); await pause(900); await shot('overview');
  await tell('new', work); await pause(900);
  for (const t of [{ name: 'Morning check', prompt: 'Run the tests and tell me what broke since yesterday.', every: 'weekdays', at: '09:00' }, { name: 'Dependencies', prompt: 'Look for outdated or unsafe packages. Change nothing.', every: 'week', day: 1, at: '08:30', mode: 'plan' }, { name: 'Release notes', prompt: 'Write notes from the commits of this week.', every: 'week', day: 5, at: '17:00', on: false }]) await api('scheduleSave', { cwd: work, day: 1, mode: 'ask', late: true, on: true, ...t });
  await tell('page', 'schedule'); await shot('schedule');
  await tell('page', 'accounts'); await shot('accounts');
  await api('set', { key: 'theme', value: 'light' }); await tell('page', 'app'); await shot('light'); await api('set', { key: 'theme', value: 'dark' });
  await js(`$('[data-page=permissions]').click()`); await shot('permissions');
  await tell('page', 'profile'); await shot('profile'); await press('Escape', 27);
  // Two side by side: the session, and its terminal with the tests in it.
  await tell('go', example); await pause(700); await tell('jump'); await js(`waddle.menu('side');waddle.beside({id:'${example}',panel:'terminal'})`); await pause(3000);
  await js(`[...$('.beside iframe').contentDocument.querySelectorAll('.pane .file')].find((b)=>b.textContent.startsWith('npm test')||b.textContent.startsWith('test')).click()`); await pause(3000); await shot('beside');
  await js(`waddle.beside(null);waddle.menu('side')`); await pause(400);
  // A session on a branch of its own, ready to commit.
  await tell('branch'); await wait('the branch', `return (await import('/state.js')).S.current!=='${example}'`); await pause(900); room = await id(); await api('mode', { room, mode: 'auto' }); await say(THIRD);
  await wait('the greeting', `${state} return !m.busy&&S.rooms.get(S.current).items.size>4`); await panel('changes'); await pause(900); await js(`$('.pane .file')?.click();$('.commit input').focus()`); await send('Input.insertText', { text: 'Greet people by name' }); await shot('branch');
  await tell('go', example); await pause(700); await panel('context'); const top = await js(`${state} return m.efforts.at(-1)`); room = await id(); await api('effort', { room, effort: top }); await api('mode', { room, mode: 'auto' }); await api('level', { room, level: 'Cloud' }); await pause(1200); await shot('max');
  ws.close();
} finally {
  const gone = [node, browser].map((p) => new Promise((ok) => (p.exitCode === null ? p.once('exit', ok) : ok())));
  model.close(); node.kill(); browser.kill(); await Promise.all(gone); rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
