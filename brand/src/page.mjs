import { flat, svg, mix } from './marks.mjs';
import { SCREENS } from './screens.mjs';
import { css } from './style.mjs';

const lin = (v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const dl = '<svg viewBox="0 0 16 16"><path d="M8 2v8M4.500 7 8 10.500 11.500 7M3 13.500h10"/></svg>';
const cp = '<svg viewBox="0 0 16 16"><path d="M5.500 5.500h8v8h-8zM10.500 5.500v-3h-8v8h3"/></svg>';

const hexes = (hex) => {
  const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), [x, y, z] = [r, g, bl].map(lin);
  const l = Math.cbrt(.4122214708 * x + .5363325363 * y + .0514459929 * z), m = Math.cbrt(.2119034982 * x + .6806995451 * y + .1073969566 * z), n = Math.cbrt(.0883024619 * x + .2817188376 * y + .6299787005 * z);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * n, a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * n, b = .0259040371 * l + .7827717662 * m - .808675766 * n, C = Math.hypot(a, b);
  return [['HEX', hex.toUpperCase()], ['RGB', `rgb(${r} ${g} ${bl})`], ['OKLCH', `oklch(${+(L * 100).toFixed(1)}% ${C < .001 ? '0 0' : `${+C.toFixed(3)} ${Math.round((Math.atan2(b, a) * 180 / Math.PI + 360) % 360)}`})`]];
};

/** `site` gives the version for site/: styles and script in files of their own, and links to the other pages. */
export function page(b, A, B, all, { birds, site } = {}) {
  const short = b.id.slice(3);
  const L = (i, bg, sh, px) => svg(b.mark, flat(b.mark.two, i, bg, sh), { px });
  const W = (i, bg, sh, px) => svg(b.word, flat(b.word.two, i, bg, sh), { px });
  const dark = [b.inkD, b.bg, b.shD], light = [b.inkL, b.white, b.shL];
  const wh = b.word.h;

  // one downloadable file
  const asset = (cap, name, t, cls = '') => {
    const av = name.startsWith('avatar');
    return `<figure class="${cls}"><figcaption>${cap}</figcaption><div class="tile ${t}${name.includes('square') ? ' sq' : ''}${av ? ' av' : ''}${name.startsWith('logo') && !name.includes('square') ? ' lg' : ''}">${A[name]}</div><div class="dl"><a href="assets/${name}.png" download="penguin-${name}.png">PNG ${dl}</a>${av ? '' : `<a href="assets/${name}.svg" download="penguin-${name}.svg">SVG ${dl}</a><button data-svg aria-label="Copy SVG">${cp}</button>`}</div></figure>`;
  };
  const pair = (n) => `<div class="g2">${asset('Light', `${n}-light`, 'light')}${asset('Dark', `${n}-dark`, 'dark')}</div>`;
  const tile = (inner, cap, cls = '') => `<figure><div class="tile dark ${cls}">${inner}</div><figcaption class="under">${cap}</figcaption></figure>`;

  const swatch = (hex, name, use) => {
    return `<div class="sw"><div style="background:${hex}"></div><b>${name}</b><p>${use}</p>${hexes(hex).map(([n, v]) => `<button data-copy="${v}"><span>${n}</span>${v}</button>`).join('')}</div>`;
  };
  const colors = (t, [ink, bg, sh]) => `<h3>${t}</h3><div class="g3">${swatch(ink, 'Ink', 'The shape and the letters.')}${swatch(mix(ink, bg, sh), 'Shade', `${b.id === '04-huddle' ? 'The one at the back' : b.id === '05-brood' ? 'The egg' : 'The belly'}. Ink at ${Math.round(sh * 100)}%.`)}${swatch(bg, 'Ground', 'The background it sits on.')}</div>`;

  // construction drawing: 12-unit grid over the mark, two units of clear space
  const { w: mw } = b.mark, u = 12, P = 36, gw = mw + P * 2, gh = 60 + P * 2;
  const lines = [...Array(mw / u + 1)].map((_, i) => `M${P + i * u} ${P - 24}V${P + 84}`).join('') + [...Array(6)].map((_, i) => `M${P - 24} ${P + i * u}H${P + mw + 24}`).join('');
  const grid = `<svg class="grid" viewBox="0 0 ${gw} ${gh}"><g transform="translate(${P} ${P})">${flat(b.mark.two, ...dark)}</g><path d="${lines}" class="ln"/><rect x="${P - 24}" y="${P - 24}" width="${mw + 48}" height="108" class="cs"/><path d="M${P - 24} ${P - 28}h12M${P - 24} ${P - 30}v4M${P - 12} ${P - 30}v4" class="dm"/><text x="${P - 8}" y="${P - 26.5}">1 unit</text></svg>`;
  const hw = wh / 2, wgw = b.word.w + wh * 1.4, wgh = wh * 2.4;
  const wgrid = `<svg class="grid" viewBox="0 0 ${wgw} ${wgh}"><g transform="translate(${wh * .7} ${wh * .7})">${flat(b.word.two, ...dark)}</g><rect x="${wh * .7}" y="${wh * .7}" width="${b.word.w}" height="${wh}" class="ln"/><rect x="${wh * .2}" y="${wh * .2}" width="${b.word.w + wh}" height="${wh * 2}" class="cs"/></svg>`;

  const rows = [20, 25, 30, 40, 60, 80, 100].map((h) => `<tr><td>${mw * h / 60 % 1 ? (mw * h / 60).toFixed(1) : mw * h / 60} × ${h}px</td><td>${h / 5}px</td></tr>`).join('');
  const minW = { '03-emperor': 24 }[b.id] || 20;

  const bad = (m, style = '') => `<div style="${style}">${m}</div>`;
  const lm = L(...dark, 72), lw = W(...dark, 32 * Math.min(1, 118 / (b.word.w * 32 / wh)));
  const dont = [
    [bad(svg(b.mark, flat(b.mark.two, '#ff5a36', b.bg, .35), { px: 72 })), 'Recolor it'],
    [`<div class="gr">${svg(b.mark, b.mark.one.replaceAll('{i}', `url(#g-${short})`), { px: 72 }).replace('>', `><defs><linearGradient id="g-${short}" x2="1" y2="1"><stop stop-color="#6b7cff"/><stop offset="1" stop-color="#ff7ac3"/></linearGradient></defs>`)}</div>`, 'Fill it with a gradient'],
    [bad(L(mix(b.inkD, b.bg, b.shD), b.inkD, 0, 72)), 'Swap the tones'],
    [bad(lm, 'transform:scaleX(1.7)'), 'Stretch it'],
    [bad(lm, 'transform:rotate(-18deg)'), 'Tilt it'],
    [bad(lm, 'filter:drop-shadow(6px 8px 5px #777)'), 'Add a shadow'],
    [bad(lm, `filter:drop-shadow(0 0 10px ${b.inkD}) drop-shadow(0 0 18px ${b.inkD})`), 'Add a glow'],
    [bad(`${lw}<em>Pro</em>`, 'display:flex;gap:12px;align-items:center'), 'Put words beside it'],
    [bad(L('#3a3a3a', '#262626', .3, 72)), 'Set grey on grey', 'lowc'],
    [bad(L(...dark, 72)), 'Set the grey version on a color', 'colr'],
  ].map(([m, c, cl]) => tile(m, `Do not ${c[0].toLowerCase()}${c.slice(1)}.`, cl)).join('');

  const badge = (kind) => `<div class="badge" data-kind="${kind}"><div class="seg" data-g="style">${['frame', 'cells', 'solid', 'shields'].map((s, i) => `<button data-v="${s}"${i ? '' : ' class="on"'}>${s[0].toUpperCase()}${s.slice(1)}</button>`).join('')}</div><div class="seg sz" data-g="size">${[20, 32, 44].map((s) => `<button data-v="${s}"${s === 32 ? ' class="on"' : ''}>${s}px</button>`).join('')}</div><div class="g2">${['light', 'dark'].map((t) => `<figure><figcaption>${t === 'light' ? 'Light' : 'Dark'}</figcaption><div class="tile ${t}" data-t="${t}">${B[`${kind}-frame-${t}-32`]}</div><div class="dl"><a data-png href="#">PNG ${dl}</a><a data-file href="assets/badges/${kind}-frame-${t}-32.svg" download>SVG ${dl}</a><button data-svg aria-label="Copy SVG">${cp}</button></div></figure>`).join('')}</div></div>`;

  const lock = ([i, bg, sh], t) => `<figure><figcaption>${t === 'light' ? 'Light' : 'Dark'}</figcaption><div class="tile ${t}"><div class="lock">${L(i, bg, sh, 60)}<i>×</i><span>Your logo</span></div></div></figure>`;

  const zoom = (x, y, z = 1.7) => `width:${z * 100}%;transform:translate(${((1 / z - 1) * 100 * x).toFixed(1)}%,${((1 / z - 1) * 100 * y).toFixed(1)}%)`;
  const shots = (b.shots ?? SCREENS).map(([f, n, part], i) => `<figure class="${part === 'wide' || (!b.shots && !i) ? 'wide' : ''}"><a class="shot${Array.isArray(part) ? ' part' : ''}" href="screens/${f}.png" target="_blank"><img src="screens/${f}.png" width="1440" height="900" alt="Penguin harness, ${n.toLowerCase()}"${i ? ' loading="lazy"' : ''}${Array.isArray(part) ? ` style="${zoom(...part)}"` : ''}></a><div class="cap"><figcaption>${n}</figcaption><a href="screens/${f}.png" download="penguin-${f}.png">PNG ${dl}</a></div></figure>`).join('');

  const S = [];
  const sec = (id, title, lead, body) => S.push([id, title, `<section id="${id}"><div class="h"><h2>${title}</h2>${lead ? `<p>${lead}</p>` : ''}</div><div class="b">${body}</div></section>`]);
  sec('harness', 'Harness', b.shots ? 'The real app at work on a small example project. A script stands in for the model, and all personal data is invented.' : 'The harness as it opens.', `<div class="shots">${shots}</div>`);
  sec('naming', 'Naming', '', `<p class="big">Write Penguin with a capital P. Not PENGUIN, Penguin AI or PenguinCode.</p><p>Lowercase only in code and package names, like <code>penguin</code> or <code>@acme/penguin-plugin</code>.</p>`);
  sec('logo', 'Logo', b.logoNote, `${pair('logo')}<div class="g2">${asset('Square, light', 'logo-square-light', 'light')}${asset('Square, dark', 'logo-square-dark', 'dark')}</div><h3>Avatars</h3><p>1024px squares that survive a round crop.</p>${pair('avatar')}${b.shots ? `<h3>App icon</h3><p>The arch stands on the lower edge of the shape macOS gives every app.</p><figure class="icon"><div class="tile light"><img src="assets/app-icon.png" width="1024" height="1024" loading="lazy" alt="The Penguin app icon"></div><div class="dl"><a href="assets/app-icon.png" download="penguin-app-icon.png">PNG ${dl}</a></div></figure>` : ''}`);
  sec('wordmark', 'Wordmark', b.wordNote, pair('wordmark'));
  sec('simple', 'Simple wordmark', 'One color, for print, embroidery and engraving.', pair('wordmark-simple'));
  sec('variants', 'Variants', 'Dark on light, light on dark.', `<h3>Default</h3><p>The shade is transparent, so photos show through.</p><div class="g2 photo">${asset('Logo, dark', 'logo-transparent-dark', 'ph1')}${asset('Logo, light', 'logo-transparent-light', 'ph2')}${asset('Wordmark, dark', 'wordmark-transparent-dark', 'ph1')}${asset('Wordmark, light', 'wordmark-transparent-light', 'ph2')}</div><h3>Simple</h3><p>No shade. For flat colors and one-color print.</p>${pair('logo-simple')}`);
  sec('colors', 'Colors', 'One ink, one shade. Click a value to copy it.', colors('Light', light) + colors('Dark', dark) + (b.signals ? `<h3>Signals</h3><p>The only hues. They say where data goes, how full, how costly and how hard. Each agent has one too. Never on the logo, a button or a background, and always with the word next to them.</p><div class="g3 five">${b.signals.map((x) => swatch(...x)).join('')}</div>` : ''));
  if (b.signals) sec('type', 'Type', 'Two families, both under the SIL Open Font License.', `<figure><p class="spec">Stand-ins leave, data stays</p><figcaption class="under">Outfit 400 and 500. Headings, text and the interface.</figcaption></figure><figure><p class="spec mono">⟦EMAIL·1⟧ npm test</p><figcaption class="under">Reddit Mono 400. Commands, files and values.</figcaption></figure><p>Sentence case. No italics, no all caps, no letter-spaced labels.</p>`);
  if (birds) sec('penguins', 'Penguins', 'The five agents. Each is the arch with the marking its species is known by, in one of the signal colors.', `<div class="g4">${birds.map(([id, x]) => `<figure><div class="tile dark bird" style="color:${x.hex}">${x.file}</div><figcaption class="under">${x.name}</figcaption><p>${x.does}</p><div class="dl"><a href="assets/penguins/${id}.svg" download="penguin-${id}.svg">SVG ${dl}</a><button data-svg aria-label="Copy SVG">${cp}</button></div></figure>`).join('')}</div><p class="after">18px or larger, one color each. The files take the color of the text around them. They stand for agents and people. For Penguin itself use the logo.</p>`);
  sec('usage', 'Usage', 'Use the logo or the wordmark, never both side by side.', `<div class="tile dark cons">${grid}</div><h3>Clear space</h3><p>Two units around the logo. A unit is a fifth of its height. Around the wordmark, half its height.</p><div class="tile dark cons w">${wgrid}</div><h3>Whole pixels</h3><p>Scale the height in steps of five, so a unit lands on a whole pixel.</p><table><tr><th>Logo</th><th>Unit</th></tr>${rows}</table><h3>Minimum sizes</h3><div class="g2">${tile(L(...dark, 20), 'Logo, 20px high', 'min')}${tile(W(...dark, minW), `Wordmark, ${minW}px high`, 'min')}</div>`);
  sec('do-not', 'Do not', '', `<div class="g2 dont">${dont}</div>`);
  sec('integrations', 'Integrations', 'For plugins, providers and projects that use Penguin.', `<h3>Works with</h3>${badge('works-with')}<h3>Built with</h3>${badge('built-with')}<h3>Partner lockup</h3><p>Match the heights. Leave two units on each side of the ×.</p><div class="g2">${lock(light, 'light')}${lock(dark, 'dark')}</div><h3>Naming your project</h3><p>Lead with your own name: <code>Acme for Penguin</code> or <code>acme-penguin</code>. Not Penguin Acme.</p>`);
  sec('trademarks', 'Trademarks', '', `<p>The name and the logo stand for this project. Do not use them to suggest that it endorses you, or on merchandise without permission.</p>`);

  const rules = `# Penguin brand rules\n- Write "Penguin". Lowercase only in code and package names.\n- Use the logo or the wordmark, never both side by side.\n- Light files on light backgrounds, dark files on dark ones.\n- Light: ink ${light[0]}, shade ${mix(...light.slice(0, 2), light[2])}, ground ${light[1]}. Dark: ink ${dark[0]}, shade ${mix(...dark.slice(0, 2), dark[2])}, ground ${dark[1]}.\n- Clear space: 2/5 of the logo's height; half the wordmark's height.\n- Minimum: logo 20px high, wordmark ${minW}px high. Scale the logo in steps of 5px.\n- Do not recolor, stretch, tilt, outline, or add gradients, shadows, glows or words.\n`;
  const fav = 'data:image/svg+xml,' + encodeURIComponent(svg(b.mark, flat(b.mark.two, ...dark), { bg: b.bg, W: 84, H: 84 }));

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Penguin | Brand guidelines, ${b.name}</title><link rel="icon" href="${fav}">
${site ? '<link rel="stylesheet" href="brand.css">' : `${b.fonts}\n<style>${css(b)}</style>`}</head>
<body class="${short}">
<header><a class="home" href="${site ? 'index.html' : '#top'}" aria-label="${site ? 'Penguin, main page' : 'Penguin'}">${L(...dark, 28)}</a><nav>${S.map(([i, t]) => `<a href="#${i}">${t}</a>`).join('')}</nav></header>
<main id="top">
<section class="hero"><div class="hl">${L(...dark, 120)}</div><div class="hw">${W(...dark, 120)}</div><h1>Brand guidelines</h1><p>Files and rules for the Penguin name.</p><div class="act"><a class="pri" href="penguin-${short}.zip" download>Download all assets ${dl}</a><button data-rules>Rules for agent ${cp}</button></div></section>
${S.map((x) => x[2]).join('\n')}
</main>
<footer>${site ? '<a href="index.html">Main page</a><a href="privacy.html">How the mask works</a>' : all.map((o) => `<a href="../${o.id}/index.html"${o === b ? ' aria-current="page"' : ''}>${o.name}</a>`).join('')}</footer>
<script>
const RULES=${JSON.stringify(rules)},BADGES=${JSON.stringify(B)};
const put=async(t)=>{try{await navigator.clipboard.writeText(t)}catch{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();if(!ok)throw 0}};
const copy=async(el,t)=>{try{await put(t);el.classList.add('ok')}catch{el.classList.add('no')}setTimeout(()=>el.classList.remove('ok','no'),1200)};
document.addEventListener('click',(e)=>{
  const c=e.target.closest('[data-copy]');if(c)return copy(c,c.dataset.copy);
  const r=e.target.closest('[data-rules]');if(r)return copy(r,RULES);
  const s=e.target.closest('[data-svg]');if(s)return copy(s,s.closest('figure').querySelector('.tile svg').outerHTML);
  const g=e.target.closest('.seg button');if(g){g.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===g));return badge(g.closest('.badge'))}
  const p=e.target.closest('[data-png]');if(p){e.preventDefault();png(p)}
});
function badge(b){const v=(g)=>b.querySelector('[data-g='+g+'] .on').dataset.v,st=v('style'),sz=st==='shields'?20:v('size');
  b.querySelector('.sz').classList.toggle('off',st==='shields');
  b.querySelectorAll('.tile').forEach(t=>{const n=b.dataset.kind+'-'+st+'-'+t.dataset.t+'-'+sz;t.innerHTML=BADGES[n];const a=t.parentNode.querySelector('[data-file]');a.href='assets/badges/'+n+'.svg';a.dataset.name=n})}
function png(a){const s=a.closest('figure').querySelector('.tile svg'),i=new Image;i.onload=()=>{const c=document.createElement('canvas');c.width=i.width*2;c.height=i.height*2;c.getContext('2d').drawImage(i,0,0,c.width,c.height);const l=document.createElement('a');l.download=(a.parentNode.querySelector('[data-file]').getAttribute('href').split('/').pop().replace('.svg',''))+'@2x.png';l.href=c.toDataURL();l.click()};i.src='data:image/svg+xml,'+encodeURIComponent(s.outerHTML)}
const links=[...document.querySelectorAll('nav a')],secs=links.map(a=>document.querySelector(a.hash));
const spy=()=>{let k=-1;secs.forEach((s,i)=>{if(s.getBoundingClientRect().top<innerHeight*.35)k=i});if(innerHeight+scrollY>=document.body.scrollHeight-4)k=secs.length-1;links.forEach((a,i)=>{if(a.classList.toggle('on',i===k)&&a.parentNode.scrollWidth>a.parentNode.clientWidth)a.parentNode.scrollLeft=a.offsetLeft-24})};
addEventListener('scroll',spy,{passive:true});spy();
</script></body></html>`;
}
