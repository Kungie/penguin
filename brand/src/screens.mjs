// The harness, empty. No sessions, no prompts: what you see on first launch.
import { readFileSync } from 'node:fs';
import { flat, svg } from './marks.mjs';

// The code view uses Geist Mono Highlight: the font itself colors the code, theme 6 is grey only. It shows a real file from this repo.
const FONT = `@font-face{font-family:"Geist Mono Highlight";src:url(data:font/woff2;base64,${readFileSync(new URL('../fonts/GeistMonoHighlight.woff2', import.meta.url)).toString('base64')}) format("woff2")}`;
const FILE = 'brand/src/marks.mjs', SOURCE = readFileSync(new URL('marks.mjs', import.meta.url), 'utf8').split('\n');
const from = SOURCE.findIndex((l) => l.startsWith('const hex')), LINES = SOURCE.slice(from, from + 14);

const COMMANDS = [['/plan', 'Plan before editing'], ['/rewind', 'Back to a checkpoint'], ['/compact', 'Fold old turns into notes'], ['/model', 'Switch model'], ['/mask', 'Cloud, mask or local'], ['/tasks', 'Background work'], ['/ledger', 'What left this machine'], ['/login', 'Sign in with a subscription']];
const MODELS = [['Claude', 'subscription'], ['ChatGPT', 'subscription'], ['Gemini', 'subscription'], ['Local', 'on this machine']];
export const SCREENS = [['terminal', 'Terminal'], ['code', 'Code'], ['commands', 'Commands'], ['models', 'Models'], ['desktop', 'Desktop']];

export function screen(b, kind) {
  const L = (px) => svg(b.mark, flat(b.mark.two, b.inkD, b.bg, b.shD), { px });
  const W = (px) => svg(b.word, flat(b.word.two, b.inkD, b.bg, b.shD), { px });
  const list = (rows) => `<div class="list">${rows.map(([a, c], i) => `<div${i ? '' : ' class="on"'}><b>${a}</b><span>${c}</span></div>`).join('')}</div>`;
  const pick = kind === 'commands' ? list(COMMANDS) : kind === 'models' ? list(MODELS) : kind === 'code' ? `<div class="file"><div class="path">${FILE}</div><pre>${LINES.join('\n').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre></div>` : '';
  const typed = { commands: '/', models: '/model' }[kind] || '';
  const prompt = `<div class="prompt"><i class="sig"></i><span>${typed}</span><i class="cur"></i></div>`;
  const st = ['~/penguin', 'Claude', 'mask', 'ask', '0%'];
  const status = `<div class="status">${st.map((x) => `<span>${x}</span>`).join('')}</div>`;
  const cells = `<div class="cells">${[['Folder', st[0]], ['Model', st[1]], ['Privacy', st[2]], ['Mode', st[3]], ['Context', st[4]]].map(([k, v]) => `<div><small>${k}</small>${v}</div>`).join('')}</div>`;

  const icon = (d) => `<svg class="ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="${d}"/></svg>`;
  const composer = `<div class="box"><div class="prompt"><span>${typed}</span><i class="cur"></i></div><div class="bar"><span>Claude</span><span>ask</span><div class="seg"><i>Cloud</i><i class="on">Mask</i><i>Local</i></div><div class="send">${icon('M10 16V4M5 9l5-5 5 5')}</div></div></div>`;

  const term = {
    '01-arch': `<div class="art">${W(pick ? 48 : 132)}</div><div class="sp"></div>${pick}${composer}<div class="status"><span>${st[0]}</span><span>${st[4]}</span></div>`,
    '02-beak': `<div class="art">${pick ? L(96) : L(420)}</div><div class="side">${pick || W(92)}</div>${prompt}${status}`,
    '03-emperor': `${cells}<div class="field">${pick || L(300)}</div>${prompt}`,
    '04-huddle': `<div class="mid">${L(pick ? 56 : 128)}${prompt}${pick}</div>${status}`,
    '05-brood': `${prompt}${pick || '<div class="sp"></div>'}<div class="art">${pick ? '' : `<div class="full">${W(276)}</div>`}</div>${status}`,
  }[b.id];

  const desk = `<aside><div class="dots"><i></i><i></i><i></i></div><div class="nav"><div class="on">${icon('M10 4v12M4 10h12')}New session</div><div>${icon('M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4ZM13 13l4 4')}Search</div><div>${icon('M3 6h5l2 2h7v8H3Z')}Projects</div></div><div class="foot">${b.id === '02-beak' || b.id === '05-brood' ? L(34) : W(28)}</div></aside>
<section><div class="hero">${b.id === '05-brood' || b.id === '02-beak' ? W(b.id === '05-brood' ? 128 : 132) : L(b.id === '03-emperor' ? 200 : 132)}</div><div class="comp"><div class="in"><i class="cur"></i></div><div class="bar"><span>Claude</span><span>ask</span><div class="seg"><i>Cloud</i><i class="on">Mask</i><i>Local</i></div><div class="send">${icon('M10 16V4M5 9l5-5 5 5')}</div></div></div></section>`;

  return `<!doctype html><meta charset="utf-8">${b.fonts}<style>${kind === 'code' ? FONT : ''}
*{box-sizing:border-box;margin:0}html,body{width:1440px;height:900px;overflow:hidden}
body{background:${b.bg};color:${b.inkD};font:400 21px/1.5 ${b.mono};--l:color-mix(in srgb,${b.inkD} 16%,${b.bg});--d:color-mix(in srgb,${b.inkD} 52%,${b.bg});--p:color-mix(in srgb,${b.inkD} 6%,${b.bg});--ink:${b.inkD};--bg:${b.bg}}
svg{display:block}i,b{font-style:normal;font-weight:400}
.t{height:900px;padding:64px 72px 52px;display:flex;flex-direction:column}.sp{flex:1}
.prompt{display:flex;align-items:center;gap:0;height:72px}.cur{display:block;width:12px;height:27px;background:var(--ink)}.sig{display:none}
.status{display:flex;gap:44px;color:var(--d);font-size:18px}.status span:last-child{margin-left:auto}.status span:nth-child(3){color:var(--ink)}
.list div{display:grid;grid-template-columns:240px 1fr;padding:9px 0;color:var(--d)}.list b{color:var(--ink)}.list .on{color:var(--ink)}
.file{min-width:0;overflow:hidden}.path{font-size:18px;color:var(--d);margin-bottom:22px}pre{margin:0;font:400 19px/1.75 "Geist Mono Highlight",monospace;font-kerning:none;font-variation-settings:"THME" 6;font-palette:dark;color:var(--ink);overflow:hidden;-webkit-mask:linear-gradient(90deg,#000 88%,transparent)}
.beak .side:has(.file){grid-column:1/-1;width:100%;min-width:0}.beak:has(.file){grid-template-columns:minmax(0,1fr) auto;padding-top:56px}.emperor .field:has(.file){align-items:center;padding:0 32px}.emperor .file{width:100%}.huddle .file{width:100%;margin-bottom:0;order:-1}.huddle .mid:has(.file)>svg{display:none}.huddle .mid:has(.file) .prompt{margin-top:44px;width:100%}.brood .file{flex:1;margin-top:20px}
/* 01 */
.arch .box{border:1px solid var(--l);padding:14px 24px 20px;margin:44px 0 24px}.arch .prompt{height:62px;margin-bottom:22px}.arch .status span:nth-child(n){color:var(--d)}.arch .list div{padding:10px 24px}.arch .list .on{background:var(--p)}
/* 02 */
.beak{display:grid;grid-template-columns:1fr auto;grid-template-rows:1fr auto auto;padding:72px}.beak .art{align-self:start}.beak .side{align-self:end;padding-bottom:36px}.beak .prompt,.beak .status{grid-column:1/-1}.beak .prompt{border-top:1px solid var(--l);height:104px}.beak .list{width:640px}.beak .list div{border-top:1px solid var(--l);padding:12px 0}.beak .list div:first-child{border:0}.beak .list .on b::before{content:"";display:inline-block;width:0;height:0;border:8px solid transparent;border-left-color:var(--ink);border-right:0;margin-right:14px}
/* 03 */
.emperor{padding:0}.emperor .cells{display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr;border-bottom:1px solid var(--l)}.emperor .cells div{padding:26px 32px 28px;border-left:1px solid var(--l)}.emperor .cells div:first-child{border:0}.emperor small{display:block;font-size:16px;color:var(--d);margin-bottom:4px}.emperor .field{flex:1;display:flex;align-items:flex-end;padding:0 32px 48px}.emperor .field .list{width:100%;margin:0 -32px -48px;width:calc(100% + 64px)}.emperor .list div{border-top:1px solid var(--l);padding:13px 32px;grid-template-columns:calc((100% + 64px)/3 - 32px) 1fr}.emperor .list .on{background:var(--ink);color:var(--bg)}.emperor .list .on b{color:var(--bg)}.emperor .prompt{border-top:1px solid var(--l);height:112px;padding:0 32px}
/* 04 */
.huddle .mid{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center}.huddle .prompt{width:640px;height:76px;border-radius:38px;background:var(--p);padding:0 34px;margin-top:64px}.huddle .cur{width:2px;height:28px;margin-left:2px}.huddle .list{width:640px;margin-top:18px}.huddle .list div{grid-template-columns:190px 1fr;padding:8px 34px;border-radius:24px}.huddle .list .on{background:var(--p)}.huddle .status{justify-content:center}.huddle .status span:last-child{margin:0}
/* 05 */
.brood{padding:56px 64px 48px}.brood .prompt{font-size:40px;height:80px;letter-spacing:-.04em}.brood .cur{width:26px;height:52px;margin-left:4px}.brood .list{flex:1;margin-top:28px;font-size:23px;letter-spacing:-.03em}.brood .list div{padding:11px 0;grid-template-columns:320px 1fr}.brood .full{width:1312px}.brood .full svg{width:100%;height:auto}.brood .status{margin-top:52px;font-size:16px;letter-spacing:-.03em}
/* desktop */
.d{display:grid;grid-template-columns:300px 1fr;height:900px;font-family:${b.text};font-size:21px}aside{border-right:1px solid var(--l);padding:26px 18px 30px;display:flex;flex-direction:column}.dots{display:flex;gap:9px;padding:0 10px 38px}.dots i{width:14px;height:14px;border-radius:50%;background:var(--l)}
.nav div{display:flex;align-items:center;gap:14px;padding:10px 12px;color:var(--d);border-radius:${Math.min(b.rad, 12)}px}.nav .on{background:var(--p);color:var(--ink)}.ic{width:21px;height:21px}.foot{margin-top:auto;padding:0 12px}
.d section{display:flex;flex-direction:column;padding:48px 72px 44px;align-items:center}.hero{flex:1;display:grid;place-items:center}.comp{width:100%;max-width:880px;border:1px solid var(--l);border-radius:${b.rad}px;padding:22px 24px 18px}.in{height:62px}.d .cur{width:2px;height:28px}.bar{display:flex;align-items:center;gap:26px;color:var(--d);font-size:18px}.seg{margin-left:auto;display:flex;gap:22px}.seg .on{color:var(--ink)}.send{width:42px;height:42px;display:grid;place-items:center;background:var(--ink);color:var(--bg);border-radius:${b.rad > 10 ? 21 : b.rad}px}
.d.beak{display:grid;padding:0;grid-template-rows:1fr;grid-template-columns:300px 1fr}.d.beak .hero,.d.brood .hero{place-items:end start;padding-bottom:44px;width:100%;max-width:880px}.d.brood{padding:0}.d.emperor section{padding:0}.d.emperor .hero{width:100%;place-items:end start;padding:0 0 48px 48px}.d.emperor .comp{max-width:none;border-width:1px 0 0;padding:28px 48px 32px}.d.huddle .comp{background:var(--p);border-color:transparent}.d.emperor .nav div{margin:0 -18px;padding:15px 30px;border-bottom:1px solid var(--l)}.d.emperor .nav .on{border-top:1px solid var(--l)}
</style><body><div class="${kind === 'desktop' ? 'd' : 't'} ${b.id.slice(3)}">${kind === 'desktop' ? desk : term}</div>`;
}
