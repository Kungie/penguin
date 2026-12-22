// A second Penguin with a home of its own, for the picture of the Devices page. It works on the lighthouse project with the same stand-in model.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url)), KEY = 'pictures-of-the-app';
export const named = (name) => ({ MAC_NAME: name, NODE_OPTIONS: `--import=${new URL('./name.mjs', import.meta.url).href}` });
export async function otherMac(home, modelUrl, asks) {
  const at = join(home, 'other-mac'), own = join(at, '.penguin'), work = join(at, 'lighthouse');
  mkdirSync(join(own, 'agent'), { recursive: true }); mkdirSync(work); writeFileSync(join(work, 'README.md'), '# Lighthouse\n');
  writeFileSync(join(own, 'agent', 'models.json'), JSON.stringify({ providers: { anthropic: { apiKey: 'none', baseUrl: modelUrl } } }));
  const node = spawn(process.execPath, [join(root, 'bin/penguin-app.mjs')], { env: { ...process.env, ...named('Laptop'), HOME: at, PENGUIN_HOME: own, PENGUIN_KEY: KEY }, stdio: ['ignore', 'pipe', 'inherit'] });
  const gone = new Promise((ok) => node.once('exit', ok)), close = () => { node.kill(); return gone; };
  try {
    const url = await new Promise((ok, no) => { let s = ''; node.stdout.on('data', (d) => { const m = /http:\S+/.exec((s += d)); if (m) ok(m[0]); }); void gone.then(() => no(new Error(s || 'ended'))); });
    const call = async (name, args = {}) => { const r = await (await fetch(new URL(`/api/${name}`, url), { method: 'POST', headers: { 'x-penguin': KEY }, body: JSON.stringify(args) })).json(); if (r?.error) throw new Error(`${name}: ${r.error}`); return r; };
    for (const text of asks) {
      const { meta } = await call('new', { cwd: work }), room = meta.id;
      await call('model', { room, provider: 'anthropic', id: 'claude-opus-5-6' }); await call('mode', { room, mode: 'auto' }); await call('send', { room, text });
    }
    return { call, close };
  } catch (e) { await close(); throw e; }
}
