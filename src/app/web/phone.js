// The phone panel: a simulator or an Android phone, seen here and used with the mouse and the keyboard.
import { call, h, own } from './kit.js';
import { meta, S, tell } from './state.js';
import { addPic, addWords, say } from './composer.js';

let shown = null; const starting = new Set();
const act = (id, a) => call('phoneDo', { id, ...a });

export async function drawPhone(put, live) {
  const { tools, list } = await call('phones'); if (!live()) return;
  if (!tools.iphone && !tools.android) return put(h('h2', 'Phone'), h('p.dim', 'iPhone simulators come with Xcode, Android phones with adb'));
  const p = list.find((x) => x.id === shown && x.on);
  if (!p) {
    const row = (x) => h('div.head', h('button.file.grow', { async onclick() {
      shown = x.id; if (x.on) return tell('panel-again');
      starting.add(x.id); tell('panel-again'); try { await act(x.id, { action: 'start' }); } catch (e) { shown = null; say(e); } starting.delete(x.id); if (S.panel === 'phone') tell('panel-again');
    } }, h('span.grow.cut.ltr', own(x.name)), h('small', x.on ? 'On' : starting.has(x.id) ? 'Starting' : 'Off')));
    return put(h('h2', 'Phone'), list.length ? list.map(row) : h('p.dim', 'No phone is here yet. Make a simulator in Xcode, or connect an Android phone'));
  }
  const img = h('img', { alt: `The screen of ${p.name}`, draggable: 'false', tabindex: 0 }); let last = null, from = null, again = null;
  const soon = (ms = 120) => { clearTimeout(again); again = setTimeout(loop, ms); };
  async function loop() {
    if (!live() || !img.isConnected) return;
    if (!document.hidden) try { last = await call('phoneLook', { id: p.id }); img.src = `data:${last.type};base64,${last.data}`; } catch (e) { say(e); shown = null; return tell('panel-again'); }
    soon(900);
  }
  const run = (a) => act(p.id, a).then(() => soon(), say);
  const at = (e) => { const b = img.getBoundingClientRect(), k = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000); return { x: k((e.clientX - b.left) / b.width), y: k((e.clientY - b.top) / b.height) }; };
  if (p.taps) {
    img.classList.add('taps');
    img.onpointerdown = (e) => { from = at(e); img.setPointerCapture(e.pointerId); };
    img.onpointerup = (e) => { if (!from) return; const to = at(e), a = from; from = null; void run(Math.hypot(to.x - a.x, to.y - a.y) < 12 ? { action: 'tap', ...a } : { action: 'swipe', ...a, x2: to.x, y2: to.y }); };
  }
  const field = h('input.field', { placeholder: p.taps ? 'Type, or an address to open' : 'An address to open', 'aria-label': 'Text for the phone', spellcheck: 'false', onkeydown(e) { if (e.key !== 'Enter' || !field.value) return; const text = field.value; field.value = ''; void run({ action: !p.taps || /^[a-z][\w+.-]*:\S+$/i.test(text) ? 'open' : 'type', text }); } });
  put(h('h2.crumb', h('button.link', { onclick() { shown = null; tell('panel-again'); } }, 'Phone'), h('span.cut', own(p.name))), h('div.phone', img), field,
    !p.taps && h('p.dim', 'To tap and type here, install idb'),
    h('div.btns', p.taps && h('button.btn', { onclick: () => run({ action: 'home' }) }, 'Home'), p.kind === 'android' && h('button.btn', { onclick: () => run({ action: 'back' }) }, 'Back'),
      meta() && h('button.btn', { onclick() { if (last) { addPic(last.type, last.data); if (S.level !== 'Mask') addWords(`This is the screen of ${p.name}. `); } } }, 'To the prompt')));
  void loop();
}
