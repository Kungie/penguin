/* ─────────────────────────────────────────────────────────────
   PENGUIN · texture engine · v0.3
   Dokulu gradientler: her doku bir anlam taşır (DESIGN_LANGUAGE §11).
     dither   → buz: uygulama zemini (nokta-matris, Bayer 8×8)
     halftone → poster, marka, maliyet
     braille  → maskelenmiş veri: sadece buzda okunur
     ascii    → hafıza / rookery: metinden yapılmış
     scan     → canlı makine, terminal
     flow     → context akışı, huddle
     grain    → sinema: her şeyin üstünde
   Kullanım:
     <div data-tex="dither" data-grad="night" data-angle="160" data-cell="4"></div>
     Penguin.tex.auto()   // tüm [data-tex] elemanlarını boyar
   ───────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const GRADS = {
    night:  ['#060708', '#1b1d21', '#3c424c', '#9ba2ac'], // polar gece — varsayılan zemin
    mono:   ['#000000', '#2e2e2e', '#8c8c8c', '#f2f2f2'], // saf siyah→beyaz
    shelf:  ['#e6e9ed', '#c7cdd4', '#9ba2ac', '#596068'], // buz sahanlığı — açık yüzey
    smoke:  ['#0d0b0a', '#2a2420', '#5a4e46', '#a09487'], // sıcak grafit
    krill:  ['#0c080c', '#7a2621', '#e23b1f', '#f0b0a0'], // siyah→vermillion — maliyet, poster
    aurora: ['#050b10', '#0d2a33', '#2e6170', '#8fc7c4'], // kutup ışığı — membrane
    shaft:  ['#0a0806', '#2a1a0c', '#a8601c', '#ffc779'], // tepeden tek ışık
  };

  const B8 = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
              3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];

  const hexRgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

  function ramp(stops) {
    const c = stops.map(hexRgb), n = c.length - 1;
    return (t) => { t = clamp(t) * n; const i = Math.min(n - 1, Math.floor(t)), f = t - i;
      const a = c[i], b = c[i + 1];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  }
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  // deterministic value noise (no deps)
  function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y) => vnoise(x, y) * .6 + vnoise(x * 2.1, y * 2.1) * .3 + vnoise(x * 4.3, y * 4.3) * .1;

  function field(o, W, H) {
    // returns t(x,y) in 0..1 for the gradient geometry
    const warp = o.warp ?? .18, wf = o.warpScale ?? 2.2, time = o.time || 0;
    if (o.radial) {
      const [cx, cy] = o.center || [.5, .5], R = (o.radius || 1) * Math.max(W, H);
      return (x, y) => {
        let t = 1 - Math.hypot(x - cx * W, y - cy * H) / R;
        if (warp) t += (fbm(x / W * wf + time, y / H * wf - time * .6) - .5) * warp;
        return o.invert ? 1 - t : t;
      };
    }
    const a = (o.angle ?? 180) * Math.PI / 180, sx = Math.sin(a), sy = -Math.cos(a);
    const L = Math.abs(W * sx) + Math.abs(H * sy);
    if (o.band) {
      // ışık bandı: kapsama merkez çizgide tepe yapar, renk bandın bir kenarından diğerine akar (T.cv)
      const off = o.offset ?? .5, bw = o.band;
      const T = (x, y) => {
        let u = ((x - W / 2) * sx + (y - H / 2) * sy) / L + .5;
        if (warp) u += (fbm(x / W * wf + time, y / H * wf - time * .6) - .5) * warp;
        const s = (u - off) / bw; T.cv = clamp((s + 1) / 2); return 1 - Math.abs(s);
      };
      return T;
    }
    return (x, y) => {
      let t = ((x - W / 2) * sx + (y - H / 2) * sy) / L + .5;
      if (warp) t += (fbm(x / W * wf + time, y / H * wf - time * .6) - .5) * warp;
      return o.invert ? 1 - t : t;
    };
  }

  const painters = {
    dither(ctx, W, H, o, col, T, dpr) {
      const c = (o.cell || 4) * dpr, g = o.gap ?? .22, gamma = o.gamma ?? 1.15, round = o.dot !== 'square';
      const floor = o.floor || 0, fInk = hexRgb(o.floorInk || '#2a2b2f'), fA = o.floorAlpha ?? .9, chroma = (o.chroma || 0) * 255;
      for (let y = 0, j = 0; y < H; y += c, j++) for (let x = 0, i = 0; x < W; x += c, i++) {
        const t = clamp(T(x + c / 2, y + c / 2)), thr = (B8[(j & 7) * 8 + (i & 7)] + .5) / 64;
        let k = o.ink ? hexRgb(o.ink) : col(T.cv ?? t), a = 1;
        if (Math.pow(t, gamma) <= thr) {
          // zemin benekleri: karanlıkta bile buz canlı (referans: nokta-matris ekran)
          if (!floor || hash(i * 3 + 7, j * 5 + 11) > floor) continue;
          k = fInk; a = fA;
        }
        if (chroma) k = [k[0] + (hash(i * 13, j) - .5) * chroma, k[1] + (hash(i, j * 17) - .5) * chroma, k[2] + (hash(i * 7 + 1, j * 3) - .5) * chroma];
        ctx.fillStyle = css(k, a);
        const s = c * (1 - g);
        if (round) { ctx.beginPath(); ctx.arc(x + c / 2, y + c / 2, s / 2, 0, 6.2832); ctx.fill(); }
        else ctx.fillRect(x + (c - s) / 2, y + (c - s) / 2, s, s);
      }
    },
    halftone(ctx, W, H, o, col, T, dpr) {
      const c = (o.cell || 7) * dpr, gamma = o.gamma ?? 1;
      for (let y = 0, j = 0; y < H + c; y += c * .866, j++) for (let x = (j & 1) * c / 2; x < W + c; x += c) {
        const t = clamp(T(x, y)), r = Math.sqrt(Math.pow(t, gamma)) * c * .56;
        if (r < .35 * dpr) continue;
        ctx.fillStyle = css(o.ink ? hexRgb(o.ink) : col(t));
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      }
    },
    braille(ctx, W, H, o, col, T, dpr) {
      const cw = (o.cell || 6) * dpr, ch = cw * 2, d = cw * .2;
      for (let y = 0, j = 0; y < H; y += ch, j++) for (let x = 0, i = 0; x < W; x += cw, i++) {
        const t = clamp(T(x + cw / 2, y + ch / 2));
        ctx.fillStyle = css(o.ink ? hexRgb(o.ink) : col(t));
        for (let k = 0; k < 8; k++) {
          if (hash(i * 8 + k, j * 13 + (o.seed || 0)) > t * 1.08) continue;
          const px = x + cw * (k < 4 ? .3 : .7), py = y + ch * (.14 + (k % 4) * .24);
          ctx.beginPath(); ctx.arc(px, py, d, 0, 6.2832); ctx.fill();
        }
      }
    },
    ascii(ctx, W, H, o, col, T, dpr) {
      const ramp = o.chars || ' .·:-=+*#%@', fs = (o.cell || 11) * dpr, cw = fs * .62, lh = fs * 1.15;
      ctx.font = `${fs}px ui-monospace, "SF Mono", Menlo, monospace`; ctx.textBaseline = 'top';
      for (let y = 0; y < H; y += lh) for (let x = 0; x < W; x += cw) {
        const t = clamp(T(x, y)), ch = ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))];
        if (ch === ' ') continue;
        ctx.fillStyle = css(o.ink ? hexRgb(o.ink) : col(t)); ctx.fillText(ch, x, y);
      }
    },
    scan(ctx, W, H, o, col, T, dpr) {
      smooth(ctx, W, H, col, T, 4 * dpr);
      const p = (o.cell || 3) * dpr;
      ctx.fillStyle = 'rgba(0,0,0,.55)'; for (let y = 0; y < H; y += p) ctx.fillRect(0, y + p * .55, W, p * .45);
      ctx.globalCompositeOperation = 'multiply';
      const rgb = ['rgba(255,80,80,.9)', 'rgba(80,255,120,.9)', 'rgba(90,120,255,.9)'];
      for (let x = 0, k = 0; x < W; x += dpr, k++) { ctx.fillStyle = rgb[k % 3]; ctx.fillRect(x, 0, dpr, H); }
      ctx.globalCompositeOperation = 'source-over';
    },
    flow(ctx, W, H, o, col, T, dpr) {
      smooth(ctx, W, H, col, T, 4 * dpr);
      const gap = (o.cell || 7) * dpr, amp = gap * 1.6, time = o.time || 0;
      ctx.lineWidth = .8 * dpr;
      for (let y0 = -amp; y0 < H + amp; y0 += gap) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 6 * dpr) {
          const y = y0 + (fbm(x / W * 3 + time, y0 / H * 6) - .5) * amp * 2;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        const t = clamp(T(W / 2, y0)), c = col(clamp(t + .25));
        ctx.strokeStyle = css(o.ink ? hexRgb(o.ink) : c, .55); ctx.stroke();
      }
    },
    grain(ctx, W, H, o, col, T) {
      const img = ctx.createImageData(W, H), d = img.data, amt = (o.amount ?? 26);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = col(clamp(T(x, y))), n = (Math.random() - .5) * amt, k = (y * W + x) * 4;
        d[k] = c[0] + n; d[k + 1] = c[1] + n; d[k + 2] = c[2] + n; d[k + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    },
  };

  function smooth(ctx, W, H, col, T, step) {
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      ctx.fillStyle = css(col(clamp(T(x + step / 2, y + step / 2)))); ctx.fillRect(x, y, step + 1, step + 1);
    }
  }

  function paint(canvas, o) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect(), W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const ctx = canvas.getContext('2d');
    const stops = Array.isArray(o.grad) ? o.grad : (GRADS[o.grad] || GRADS.night);
    const col = ramp(stops), T = field(o, W, H);
    ctx.clearRect(0, 0, W, H);
    if (o.texture !== 'grain' && o.texture !== 'scan' && o.texture !== 'flow') {
      ctx.fillStyle = o.bg || stops[0]; ctx.fillRect(0, 0, W, H);
    }
    (painters[o.texture] || painters.dither)(ctx, W, H, o, col, T, dpr);
  }

  function readOpts(el) {
    const d = el.dataset, num = (k) => d[k] !== undefined ? parseFloat(d[k]) : undefined;
    return {
      texture: d.tex || 'dither', grad: d.grad && d.grad.includes('#') ? d.grad.split(',') : (d.grad || 'night'),
      angle: num('angle'), cell: num('cell'), gap: num('gap'), gamma: num('gamma'), warp: num('warp'),
      warpScale: num('warpScale'), radial: d.radial !== undefined, center: d.center ? d.center.split(',').map(Number) : undefined,
      radius: num('radius'), invert: d.invert !== undefined, ink: d.ink, bg: d.bg, dot: d.dot, chars: d.chars,
      amount: num('amount'), seed: num('seed'), drift: d.drift !== undefined,
      band: num('band'), offset: num('offset'), floor: num('floor'), floorInk: d.floorInk, floorAlpha: num('floorAlpha'), chroma: num('chroma'),
    };
  }

  const live = new Set();
  function mount(el) {
    if (el._tex) return el._tex;
    const cv = document.createElement('canvas'); cv.className = 'tex-canvas'; cv.setAttribute('aria-hidden', 'true');
    el.prepend(cv);
    const state = { el, cv, o: readOpts(el), t0: performance.now() };
    state.render = () => paint(cv, Object.assign({}, state.o, { time: state.o.drift ? (performance.now() - state.t0) / 9000 : 0 }));
    el._tex = state; state.render(); if (state.o.drift) live.add(state);
    return state;
  }

  function auto(root = document) { root.querySelectorAll('[data-tex]').forEach(mount); }
  function refresh(el) { if (el && el._tex) { el._tex.o = readOpts(el); el._tex.render(); } }

  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => document.querySelectorAll('[data-tex]').forEach((e) => e._tex && e._tex.render()), 120); });

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    if (still.matches || document.hidden || now - last < 110) return; last = now;
    live.forEach((s) => s.render());
  })(0);

  window.Penguin = window.Penguin || {};
  window.Penguin.tex = { paint, auto, mount, refresh, GRADS };
  if (document.readyState !== 'loading') auto(); else document.addEventListener('DOMContentLoaded', () => auto());
  if (document.fonts) document.fonts.ready.then(() => document.querySelectorAll('[data-tex="ascii"]').forEach((e) => e._tex && e._tex.render()));
})();
