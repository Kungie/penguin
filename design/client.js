/* ─────────────────────────────────────────────────────────────
   PENGUIN · client helpers · v0.3
   ikonlar ([data-i]), tooltip ([data-tip]), oturum listesi, nokta-matris yumurta.
   ───────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  const P = {
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
    'chev-down': '<path d="m7 10 5 5 5-5"/>',
    'chev-left': '<path d="m15 18-6-6 6-6"/>',
    'chev-right': '<path d="m9 18 6-6-6-6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.6"/>',
    shield: '<path d="M12 3.5 5.5 6v5c0 4.2 2.8 7.6 6.5 9.5 3.7-1.9 6.5-5.3 6.5-9.5V6L12 3.5Z"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/>',
    egg: '<path d="M12 3c-3.6 0-6.5 5.4-6.5 10 0 4.1 2.9 7 6.5 7s6.5-2.9 6.5-7c0-4.6-2.9-10-6.5-10Z"/>',
    up: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
    lock: '<rect x="5.5" y="11" width="13" height="9" rx="2"/><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11"/>',
    layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
    note: '<path d="M7 3.5h7l4.5 4.5v12.5H7z"/><path d="M14 3.5V8h4.5"/>',
    route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16"/>',
    type: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="m4 17 5-5 4 4 2.5-2.5L20 17"/><circle cx="15.5" cy="9" r="1.4"/>',
  };
  const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  function icons(root = document) { root.querySelectorAll('[data-i]').forEach((el) => { if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.i)); }); }

  // tooltip: bildirimsel ([data-tip]) ya da elle (tip.show)
  const tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.setAttribute('role', 'tooltip');
  let owner = null;
  const tip = {
    show(html, x, y, who = 'manual') {
      owner = who; tipEl.innerHTML = html; tipEl.classList.add('on');
      const r = tipEl.getBoundingClientRect(); let L = x + 14, T = y + 16;
      if (L + r.width > innerWidth - 8) L = x - r.width - 14;
      if (T + r.height > innerHeight - 8) T = y - r.height - 12;
      tipEl.style.left = L + 'px'; tipEl.style.top = T + 'px';
    },
    hide(who) { if (!who || who === owner) { tipEl.classList.remove('on'); owner = null; } },
  };
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) tip.show(t.dataset.tip, e.clientX, e.clientY, 'decl'); else tip.hide('decl');
  });

  // oturumlar: kullanıcının kendi işleri (Türkçe), uygulama dili İngilizce
  const SESSIONS = [
    { t: 'iade akışı · stripe', m: 'now' },
    { t: 'membrane: tckn dedektörü', m: 'yesterday' },
    { t: 'rookery fts5 indeksi', m: '3 days ago' },
    { t: 'sandbox profili (macOS)', m: 'last week', local: true },
    { t: 'pi extension iskeleti', m: 'last week' },
  ];
  function sessions(el, active = 0) {
    el.innerHTML = `
      <div class="side-head"><h2>Sessions</h2>
        <div class="icons"><button class="icon" data-i="sidebar" aria-label="Hide sidebar"></button></div></div>
      <button class="new" data-i="plus">New session</button>
      <div class="group" data-i="clock">Recent</div>
      ${SESSIONS.map((s, i) => `<button class="item" data-s="${i}"${i === active ? ' aria-current="page"' : ''}><b>${s.t}</b><small>${s.m}</small></button>`).join('')}`;
    icons(el);
  }

  // ── nokta-matris yumurta ──────────────────────────────────
  const B8 = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
              3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
  const halfW = (ny) => .76 * Math.sqrt(Math.max(0, 1 - ny * ny)) * (1 + .17 * ny);
  const inEgg = (e, x, y) => { const ny = (y - e.cy) / e.hh; return ny >= -1 && ny <= 1 && Math.abs(x - e.cx) <= e.hh * halfW(ny); };
  function makeEgg(cx, cy, hh, cell = 5) {
    const cells = [];
    for (let y = -hh, j = 0; y <= hh; y += cell, j++) {
      const ny = y / hh, w = hh * halfW(ny);
      for (let x = -w + ((w * 2) % cell) / 2, i = 0; x <= w; x += cell, i++) {
        const nx = x / (w || 1);
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx)) * Math.sqrt(Math.max(0, 1 - ny * ny * .7));
        const l = Math.max(0, Math.min(1, .72 * nz - .42 * nx - .38 * ny - .04));
        const rim = Math.abs(x) > w - cell * 1.05 || ny < -1 + cell / hh * 1.2 || ny > 1 - cell / hh * 1.2;
        const gi = Math.round((cx + x) / cell), gj = Math.round((cy + y) / cell);
        cells.push({ x: cx + x, y: cy + y, l, rim, thr: (B8[(gj & 7) * 8 + (gi & 7)] + .5) / 64 });
      }
    }
    return { cx, cy, hh, cell, cells };
  }
  const deep = [118, 72, 12], gold = [232, 182, 43], cream = [255, 241, 205];
  const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  // prog: 0..1 doluluk (kabul kriterleri), hatch: 0..1 kabuk açılması
  function drawEgg(ctx, e, { prog = 0, t = 0, hatch = 0, dot = .4 } = {}) {
    const lvl = e.cy + e.hh - 2 * e.hh * prog, r = e.cell * dot;
    const crack = (x) => e.cy - e.hh * .12 + (Math.abs((((x - e.cx) / 16) % 1 + 1) % 1 * 2 - 1) * 12 - 6);
    for (const c of e.cells) {
      let x = c.x, y = c.y;
      if (hatch) {
        const cy = crack(x);
        if (Math.abs(y - cy) < 2.6 + hatch * 2) continue;
        if (y < cy) { x += 7 * hatch; y -= 16 * hatch; }
      }
      const surf = lvl + Math.sin(c.x * .05 + t * 1.3) * 2.4, filled = c.y > surf;
      let cov, k, a;
      if (filled) {
        cov = .06 + .94 * Math.pow(c.l, 1.15); a = 1;
        k = c.l < .5 ? mix(deep, gold, c.l / .5) : mix(gold, cream, (c.l - .5) / .5);
        if (c.y - surf < e.cell * 1.2) { cov = Math.max(cov, .7); k = mix(k, cream, .6); } // menisküs
      } else { cov = .05 + .26 * c.l; k = [150, 156, 166]; a = .5; }
      if (c.rim) cov = Math.max(cov, filled ? .42 : .55);
      if (cov <= c.thr) continue;
      ctx.fillStyle = `rgba(${k[0] | 0},${k[1] | 0},${k[2] | 0},${a})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
  }

  window.Penguin = window.Penguin || {};
  window.Penguin.ui = { icon, icons, tip, sessions, SESSIONS, makeEgg, drawEgg, inEgg, B8 };
  const boot = () => { document.body.append(tipEl); icons(); };
  if (document.readyState !== 'loading') boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
