// The first start, and a short guide the first time each screen opens. ? shows it again.
import { $, call, fill, h } from './kit.js';
import { S, tell } from './state.js';
import { chooseFolder, notice } from './composer.js';
import { accounts, birds } from './pages.js';

const TOURS = {
  main: [['.box', 'Write here', 'Return sends, Shift Return starts a new line. / opens every command and @ finds a file.'], ['.seg', 'Where your words go', 'Mask swaps personal data for stand-ins before anything leaves this Mac. Cloud sends it as written. Local sends nothing.'], ['.rooms', 'Projects', 'Every folder is a project with its sessions under it. Click one to fold it. A light means a session works or waits for you.'], ['.tabs', 'The other half', 'The first one is yours to put together. Behind it: context, changes, a browser, GitHub, notes, usage, people, this machine and the ledger.'], ['.left .foot', 'You', 'Your penguin, and the settings next to it.']],
  mine: [['.pane', 'Overview', 'Small versions of the other panels. Edit chooses them and their order, and the left edge makes it wider.']],
  files: [['.papers', 'Context', 'The files that go with every request, yours and the project\'s. Change them here.']],
  schedule: [['.page main', 'Scheduled', 'A message, a folder and a time. Penguin runs it in a session of its own, for as long as it is open.']],
  devices: [['.page main', 'Devices', 'Your Macs, each with its sessions. A code pairs them once, then they talk to each other directly and encrypted.']],
  context: [['.arches, .meter.big', 'What the model sees', 'Penguins stand in rings against the cold, and so does the context. Rules and notes are the core and never move. Older turns stand outside and are folded first.']],
  changes: [['.pane', 'Changes', 'What is different from the last commit. A click opens the lines, a click on a line lets you comment. All comments go out as one message.']],
  browser: [['.addr', 'Browser', 'Look at what you build, next to the agent that builds it.']],
  github: [['.pane', 'GitHub', 'Open pull requests with their checks, and issues. It uses your own gh sign-in.']],
  notes: [['.pane', 'Notes', 'What the project remembers, as plain Markdown. Every model gets the core, so you can change models without starting over.']],
  usage: [['.pane', 'Usage', 'How full each account is, then tokens or price by model. Point at a day to see it.']],
  people: [['.pane', 'People and agents', 'An invite is for one person and can be taken back. A viewer reads, an editor also writes. What an editor asks for runs on their own account.']],
  local: [['.pane', 'This machine', 'Models that run here, and how much memory is left for them.']],
  ledger: [['.pane', 'Ledger', 'One line for every request that left this Mac. It holds types and counts, never the values.']],
  settings: [['.page nav', 'Settings', 'What each provider, agent, tool and friend may do. Everything counts from the next message.']],
};
let open = null;
export const guiding = () => !!open;
const see = (id) => { if (!S.seen.includes(id)) { S.seen.push(id); void call('seen', { id }).catch(() => {}); } };
const here = () => (['schedule', 'files', 'devices'].includes(S.page) ? S.page : S.page ? 'settings' : S.open && S.seen.includes('main') ? S.panel : 'main');

/** Shows the guide for what is on screen, if it was not seen yet or if you ask for it. */
export function guide(again) {
  const id = here();
  if (open || !TOURS[id] || (!again && S.seen.includes(id))) return;
  let at = 0; const steps = TOURS[id], spot = h('div.spot'), card = h('div.card', { role: 'dialog', 'aria-modal': 'true' });
  const close = () => { spot.remove(); card.remove(); open = null; see(id); window.removeEventListener('resize', show); tell('guided'); if (id === 'main') setTimeout(() => guide(), 300); };
  const step = (n) => { at += n; if (at < 0) at = 0; if (at >= steps.length) return close(); show(); };
  const show = () => {
    const [where, title, words] = steps[at], target = $(where);
    if (!target) return at < steps.length - 1 ? step(1) : close();
    const r = target.getBoundingClientRect(), pad = 6, x = Math.max(1, r.x - pad), y = Math.max(1, r.y - pad), w = Math.min(innerWidth - x - 1, r.width + 2 * pad), high = Math.min(innerHeight - y - 1, r.height + 2 * pad);
    spot.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${high}px`;
    fill(card, h('h1', title), h('p', words), h('div.btns', { style: 'align-items:center' }, h('button.btn.go', { onclick: () => step(1) }, at < steps.length - 1 ? 'Next' : 'Got it'), at < steps.length - 1 && h('button.link', { onclick: close }, 'Skip'), steps.length > 1 && h('span.dim', { style: 'margin-left:auto' }, `${at + 1} of ${steps.length}`)));
    const cw = 400, ch = card.offsetHeight || 180;
    let cx = x + w + 14, cy = y;
    if (cx + cw > innerWidth - 12) cx = x - cw - 14;
    if (cx < 12) { cx = Math.max(12, Math.min(innerWidth - cw - 12, x)); cy = y - ch - 14; if (cy < 12) cy = Math.min(innerHeight - ch - 12, y + high + 14); if (high > innerHeight * 0.7) cy = 90; }
    card.style.left = `${cx}px`; card.style.top = `${Math.max(12, Math.min(innerHeight - ch - 12, cy))}px`;
    card.querySelector('.go').focus();
  };
  open = { key(e) { if (e.key === 'Escape') close(); else if (e.key === 'Enter' || e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else return e.key.length === 1; return true; } };
  document.body.append(spot, card); show(); show(); window.addEventListener('resize', show);
  tell('guided');
}
export const guideKeys = (e) => (open ? open.key(e) : false);

/** The first start: who you are, a model, where data may go, and a folder. */
export function setup() {
  return new Promise((done) => {
    let at = 0; const veil = h('div.veil', { style: 'background:var(--bg)' }), card = h('div', { style: 'position:fixed;z-index:21;left:50%;top:12vh;width:560px;margin-left:-280px;max-height:80vh;overflow-y:auto' });
    const name = () => h('input.field', { value: S.settings.name === 'Me' ? '' : S.settings.name, placeholder: 'Your name', maxlength: 40, 'aria-label': 'Your name', style: 'margin-bottom:14px;width:100%', onchange(e) { const v = e.target.value.trim(); if (v) { S.settings.name = v; void call('set', { key: 'name', value: v }).catch(() => {}); } } });
    const LEVEL = [['Mask', 'mask', 'Personal data stays here. Emails, phone numbers, IBANs, ID and card numbers, keys and internal hosts become stand-ins. Names and free text do not.'], ['Cloud', 'cloud', 'Sent as written.'], ['Local', 'local', 'Nothing leaves this machine. Needs a model that runs here.']];
    const level = () => { const list = h('div'); const draw = () => fill(list, LEVEL.map(([l, c, why]) => h(`button.row${S.level === l ? '.on' : ''}`, { style: 'grid-template-columns:110px 1fr;align-items:start;padding:12px 16px', onclick: () => call('level', { level: l }).then(() => { S.level = l; draw(); }).catch((e) => notice(e.message)) }, h('span.name', h('i.sq', { c }), l), h('span', why)))); draw(); return list; };
    let folder = S.last; const where = h('div');
    const place = () => { fill(where, folder ? h('p.mono', { style: 'margin-bottom:12px' }, folder.replace(S.home, '~')) : null, h('button.btn', { async onclick() { const f = await chooseFolder().catch(() => null); if (f) { folder = f; draw(); } } }, folder ? 'Another folder' : 'Choose a folder')); return where; };
    const pages = [
      ['Who are you', 'Friends in a shared session see this name and this penguin.', () => [name(), birds()]],
      ['Sign in to a model', 'One is enough. The sign-in is with the provider itself and stays on this Mac. You can skip this and use a model that runs here.', () => accounts()],
      ['Where may your words go', 'You can change it at any time, right under the message.', level],
      ['Where do you work', 'The agent reads and changes files in this folder. It asks before it does anything else.', place],
    ];
    const draw = () => {
      const [title, words, body] = pages[at], last = at === pages.length - 1;
      fill(card, h('img', { src: 'wordmark.svg', alt: 'penguin', style: 'height:30px;margin-bottom:44px;display:block' }), h('h1', { style: 'font:500 1.6em/1.3 var(--text)' }, title), h('p.dim', { style: 'margin:6px 0 22px' }, words), body(),
        h('div.btns', { style: 'margin:28px 0;align-items:center' }, at > 0 && h('button.btn', { onclick() { at--; draw(); } }, 'Back'), h('button.btn.go', { disabled: last && !folder, onclick() { document.activeElement?.blur(); if (last) { veil.remove(); card.remove(); see('setup'); done(folder); } else { at++; draw(); } } }, last ? 'Start' : 'Continue'), h('span.dim', { style: 'margin-left:auto' }, `${at + 1} of ${pages.length}`)));
      card.scrollTop = 0; card.querySelector('input,.go')?.focus();
    };
    document.body.append(veil, card); draw();
  });
}
