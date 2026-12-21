// Minimal headless-Chrome driver: HTML in, PNG out. No dependencies.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BIN = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export async function chrome() {
  const dir = mkdtempSync(join(tmpdir(), 'penguin-'));
  const p = spawn(BIN, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok) => { let s = ''; p.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
  const ws = new WebSocket(url); await new Promise((ok) => ws.addEventListener('open', ok));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } });
  let sid; const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, sessionId: sid })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await send('Page.enable');
  const { frameTree } = await send('Page.getFrameTree');
  return {
    async shot(html, width, height, scale = 1) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
      await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
      await send('Runtime.evaluate', { expression: `(async()=>{await Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.sheet?1:new Promise(r=>{l.onload=l.onerror=r})));document.body.offsetHeight;await document.fonts.ready})()`, awaitPromise: true });
      return Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    },
    async run(html, fn) {
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
      const r = await send('Runtime.evaluate', { expression: `(${fn})()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async close() { ws.close(); p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); },
  };
}
