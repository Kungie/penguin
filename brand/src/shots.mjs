// node brand/src/shots.mjs  →  brand/shots/*.png: pictures of the real app, 1440 by 900 at 2x.
// It runs with an empty home of its own, sends nothing to a model and shows no sessions that never happened.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url)), out = join(root, 'brand/shots'), KEY = 'pictures-of-the-app';
const home = realpathSync(mkdtempSync(join(tmpdir(), 'penguin-shots-'))), work = join(home, 'penguin'), own = join(home, '.penguin'), profile = join(home, 'chrome');
mkdirSync(work); mkdirSync(join(own, 'agent'), { recursive: true }); mkdirSync(out, { recursive: true });
// A key that is none, so that the list of models is the one a person sees after signing in.
writeFileSync(join(own, 'agent', 'models.json'), JSON.stringify({ providers: Object.fromEntries(['anthropic', 'openai', 'google'].map((p) => [p, { apiKey: 'none' }])) }));
writeFileSync(join(own, 'app.json'), JSON.stringify({ seen: ['setup', 'main', 'context', 'changes', 'browser', 'github', 'notes', 'usage', 'people', 'local', 'ledger', 'settings'], folders: [work], last: work }));

const until = (child, from, what) => new Promise((ok, no) => { let s = ''; child[from].on('data', (d) => { s += d; const m = what.exec(s); if (m) ok(m[0]); }); child.once('exit', () => no(new Error(s || 'ended'))); });
const node = spawn(process.execPath, [join(root, 'bin/penguin-app.mjs')], { env: { ...process.env, HOME: home, PENGUIN_HOME: own, PENGUIN_KEY: KEY }, stdio: ['ignore', 'pipe', 'inherit'] });
const browser = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  const [url, dev] = await Promise.all([until(node, 'stdout', /http:\S+/), until(browser, 'stderr', /ws:\/\/\S+/)]);
  const tab = (await (await fetch(`http://${new URL(dev).host}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok));
  let n = 0; const waits = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { m.error ? waits.get(m.id)[1](new Error(m.error.message)) : waits.get(m.id)[0](m.result); waits.delete(m.id); } });
  const send = (method, params = {}) => new Promise((ok, no) => { waits.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params })); });
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const js = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const $=(q)=>document.querySelector(q),call=async(n,a)=>(await fetch('/api/'+n,{method:'POST',headers:{'x-penguin':'${KEY}'},body:JSON.stringify(a)})).json();${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const shot = async (name) => { await pause(700); writeFileSync(join(out, `${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log(name); };
  const write = async (text) => { await js(`const t=$('.box textarea');t.focus();t.value='';t.dispatchEvent(new Event('input'))`); if (text) await send('Input.insertText', { text }); };
  const press = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code }); };

  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url }); await pause(2500);
  await js(`const b=await call('boot',{}),m=b.models.families[0].models.find((x)=>x.id==='claude-opus-5-5')??b.models.families[0].models[0];await call('model',{room:b.rooms.at(-1).meta.id,provider:m.provider,id:m.id});await call('effort',{room:b.rooms.at(-1).meta.id,effort:'medium'})`);
  await shot('app');
  await write('/'); await shot('commands'); await press('Escape', 27);
  await write('Alice is at alice.kaya@example.com and +90 532 000 00 00. IBAN TR33 0006 1005 1978 6457 8413 26.'); await shot('mask'); await write('');
  await js(`$('.pickbtn').click()`); await shot('models'); await press('Escape', 27);
  await js(`$('[data-panel=people]').click()`); await shot('agents');
  await js(`$('.gear').click();$('[data-page=permissions]').click()`); await shot('permissions');
  await js(`$('[data-page=profile]').click()`); await shot('profile'); await press('Escape', 27);
  await js(`$('[data-panel=context]').click();const r=(await call('boot',{})).rooms.at(-1).meta;await call('effort',{room:r.id,effort:r.efforts.at(-1)});await call('mode',{room:r.id,mode:'auto'})`); await pause(1200); await shot('max');
  ws.close();
} finally {
  const gone = [node, browser].map((p) => new Promise((ok) => (p.exitCode === null ? p.once('exit', ok) : ok())));
  node.kill(); browser.kill(); await Promise.all(gone); rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
