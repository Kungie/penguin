export const css = (b) => `
:root{--ink:${b.inkD};--bg:${b.bg};--white:${b.white};--t2:color-mix(in srgb,${b.inkD} 66%,${b.bg});--t3:color-mix(in srgb,${b.inkD} 56%,${b.bg});--l:color-mix(in srgb,${b.inkD} 14%,${b.bg});--p:color-mix(in srgb,${b.inkD} 8%,${b.bg});--r:${b.rad}px;--rs:${Math.min(b.rad, 24)}px;color-scheme:dark}
*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth;scroll-padding-top:88px;background:var(--bg)}
body{background:var(--bg);color:var(--ink);font:400 16px/1.6 ${b.text};-webkit-font-smoothing:antialiased;overflow-x:clip}
a{color:inherit;text-decoration:none}button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}svg{display:block}figure{min-width:0}
:focus-visible{outline:2px solid var(--ink);outline-offset:3px}::selection{background:var(--ink);color:var(--bg)}
h1,h2,h3{font-weight:500;text-wrap:balance}h1,h2{font-family:${b.head},sans-serif}p{color:var(--t2);max-width:60ch;text-wrap:pretty}
code{font:400 .92em ${b.mono};color:var(--ink);background:var(--p);padding:2px 6px;border-radius:min(var(--r),6px)}
header{position:sticky;top:0;z-index:5;background:var(--bg)}nav a{color:var(--t3);transition:color .15s}nav a:hover,nav a.on{color:var(--ink)}nav{scrollbar-width:none}
.g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:32px 20px}.g2+.g2{margin-top:32px}.g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
h3{font-size:18px;margin:56px 0 6px}.b>h3:first-child{margin-top:0}h3+.g2,h3+.g3,h3+.badge,h3+table{margin-top:18px}p+.g2,p+.tile,p+table{margin-top:20px}
figcaption{font-size:14px;color:var(--t3);margin-bottom:10px}figcaption.under{margin:10px 0 0}
.tile{position:relative;display:grid;place-items:center;aspect-ratio:2;border-radius:var(--r);overflow:hidden;padding:24px}.tile.light{background:var(--white);color:${b.inkL}}.tile.dark{background:var(--bg);color:${b.inkD};box-shadow:inset 0 0 0 1px var(--l)}
.tile>svg{max-width:72%;height:auto;max-height:64%}.tile.lg>svg{height:92px;width:auto;max-height:none}.tile.sq,.tile.av{padding:0}.tile.sq>svg{width:148px;height:148px;max-height:none;box-shadow:0 0 0 1px color-mix(in srgb,currentColor 16%,transparent)}.tile.av>svg{width:140px;height:140px;max-height:none;border-radius:50%;box-shadow:0 0 0 1px color-mix(in srgb,currentColor 16%,transparent)}
[data-t]>svg{max-width:none;max-height:none}
.ph1,.ph2{background-size:cover;color:#000}.ph1{background:radial-gradient(120% 90% at 20% 110%,#8a8a8a,transparent 60%),linear-gradient(160deg,#0e0e0e 20%,#3b3b3b 70%,#1a1a1a)}.ph2{background:radial-gradient(110% 100% at 85% 0,#fff,transparent 55%),linear-gradient(20deg,#a9a9a9,#e6e6e6 60%,#cfcfcf)}
.dl{display:flex;justify-content:flex-end;gap:6px;margin-top:10px}.dl a,.dl button,.cap a,.act a,.act button{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 12px;background:var(--p);border-radius:var(--rs);font-size:14px;white-space:nowrap;transition:background .15s,color .15s}.dl a:hover,.dl button:hover,.cap a:hover,.act button:hover{background:var(--l)}
.dl svg,.cap svg,.act svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.3}.ok{background:var(--ink)!important;color:var(--bg)!important}.no{text-decoration:line-through}
.act{display:flex;flex-wrap:wrap;gap:8px;margin-top:32px}.act a,.act button{height:42px;padding:0 18px;font-size:15px}.pri{background:var(--ink)!important;color:var(--bg)}
.shots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 20px}.shots .wide{grid-column:1/-1}.shot{display:block;border-radius:min(var(--r),12px);overflow:hidden;box-shadow:0 0 0 1px var(--l)}.shot img{display:block;width:100%;height:auto}.cap{display:flex;justify-content:space-between;align-items:center;margin-top:10px}.cap figcaption{margin:0}
.big{font-size:22px;line-height:1.4;color:var(--ink);margin-bottom:14px;max-width:34ch}
.sw>div{height:132px;border-radius:var(--r);box-shadow:inset 0 0 0 1px var(--l);margin-bottom:14px}.sw b{font-weight:500}.sw p{font-size:14px;min-height:3.2em}.sw button{display:flex;justify-content:space-between;width:100%;padding:7px 0;border-top:1px solid var(--l);font:400 12.5px/1.5 ${b.mono};white-space:nowrap}.sw button span{color:var(--t3)}.sw button:hover{color:var(--t2)}.sw .ok{padding-inline:8px}.sw .ok span{color:inherit}
.cons{aspect-ratio:16/9}.cons>.grid{width:auto;height:92%;max-width:100%;max-height:none}.cons.w>.grid{width:78%;height:auto}.grid .ln{fill:none;stroke:color-mix(in srgb,var(--ink) 38%,transparent);stroke-width:.25;vector-effect:non-scaling-stroke;stroke-width:1px}.grid .cs{fill:none;stroke:var(--ink);stroke-width:1px;vector-effect:non-scaling-stroke;stroke-dasharray:4 4}.grid .dm{fill:none;stroke:var(--ink);stroke-width:1px;vector-effect:non-scaling-stroke}.grid text{font:400 4.5px ${b.mono};fill:var(--t2)}
table{width:100%;border-collapse:collapse;font:400 14px/1.5 ${b.mono};font-variant-numeric:tabular-nums}th{font-weight:400;color:var(--t3)}td,th{text-align:left;padding:9px 0;border-bottom:1px solid var(--l)}td:last-child,th:last-child{text-align:right}
.min>svg{max-width:none;max-height:none}.dont em{font-style:normal;font-size:26px}.lowc{background:#262626!important}.colr{background:#c8623e!important}
.seg{display:inline-flex;gap:18px;margin:0 28px 20px 0;font-size:15px}.seg button{color:var(--t3);padding:2px 0;border-bottom:1px solid transparent}.seg button.on{color:var(--ink);border-color:var(--ink)}.seg button:hover{color:var(--ink)}.seg.off{visibility:hidden}
.lock{display:flex;align-items:center;gap:24px}.lock i{font-style:normal;font-size:22px;opacity:.6}.lock span{height:60px;display:grid;place-items:center;padding:0 16px;border:1px dashed color-mix(in srgb,currentColor 45%,transparent);border-radius:min(var(--r),12px);font-size:14px;white-space:nowrap}
footer{display:flex;flex-wrap:wrap;gap:8px 28px;padding:48px 32px;color:var(--t3);border-top:1px solid var(--l)}footer a:hover,footer [aria-current]{color:var(--ink)}
${THEME[b.id]}
@media(max-width:900px){${SMALL}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}html{scroll-behavior:auto}}
`;

const THEME = {
  // three quiet columns, one typeface
  '01-arch': `body{font-size:17px;font-weight:300}h1,h2,h3{font-weight:400}
body{display:grid;grid-template-columns:240px minmax(0,1fr)}header{height:100vh;padding:34px 0 0 32px;grid-row:1/3}nav{display:grid;gap:9px;margin-top:52px;font-size:15.5px;justify-items:start}
main{width:100%;max-width:920px;padding:0 48px 120px;margin:0 auto}.hw,.hl{display:none}.hero{padding:112px 0 72px}h1{font-size:60px;line-height:1.05;letter-spacing:-.025em;margin-bottom:14px}
section+section{padding:72px 0;border-top:1px solid var(--l)}h2{font-size:32px;line-height:1.15;letter-spacing:-.015em;margin-bottom:8px}.h{margin-bottom:32px}footer{grid-column:2}html{scroll-padding-top:0}
.part{aspect-ratio:1.6}.shot.part img{max-width:none}p+.g3,p+figure{margin-top:20px}.five{row-gap:36px}.five .sw p{min-height:1.6em;margin-bottom:18px}.icon{max-width:calc(50% - 10px)}.icon .tile>img{width:152px;height:152px}.after{margin-top:28px}
.g4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:36px 20px}.g4 .tile{aspect-ratio:1}.g4 .tile>svg{width:96px;height:96px;max-width:none;max-height:none;fill:currentColor}.g4 figcaption{color:var(--ink);font-size:16px}.g4 p{font-size:14px}
.spec{max-width:none;color:var(--ink);font-size:clamp(30px,5vw,60px);line-height:1.15;letter-spacing:-.02em;font-weight:400}.spec.mono{font-family:'Reddit Mono',ui-monospace,monospace;font-size:clamp(24px,4vw,48px);letter-spacing:-.03em}#type figure+figure,#type figure+p{margin-top:44px}
@media(max-width:900px){.g4{grid-template-columns:repeat(2,minmax(0,1fr))}.icon{max-width:none}}
`,
};

const SMALL = `body{display:block}main{padding-inline:20px;max-width:none}header{height:60px;padding:0 20px;display:flex;align-items:center;gap:24px;grid-template-columns:none}nav,.arch nav{display:flex;gap:20px;margin:0;overflow-x:auto;white-space:nowrap;font-size:14px}html{scroll-padding-top:76px}
.g2{grid-template-columns:minmax(0,1fr)}.dont{grid-template-columns:repeat(2,minmax(0,1fr))}.shots{grid-template-columns:minmax(0,1fr)}.g3{grid-template-columns:minmax(0,1fr);gap:36px}.sw>div{height:96px}.sw p{min-height:0;margin-bottom:8px}.tile{padding:16px}footer{padding:36px 20px}.hero{padding-top:64px}h1{font-size:36px}section+section{padding-block:64px}
.dont em{font-size:18px}.dont .tile>div{zoom:.72}.lock{gap:14px}.cons{aspect-ratio:1.15!important}.cons.w{aspect-ratio:16/9!important}.cons>.grid{height:94%;width:auto}.cons.w>.grid{width:94%;height:auto}.seg{gap:16px}`;
