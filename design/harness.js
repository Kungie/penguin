/* Penguin · harness controls. One piece of logic, every screen draws it its own way.
   Taken from the harnesses that got these right:
     Claude Code  – slash commands, @ files, shift+tab modes, permission prompts with saved rules,
                    esc to stop, esc esc to rewind, background tasks and subagents
     Antigravity  – plan first and wait for review, agent manager for parallel work
     pi           – queued (steering) messages, /login with your own plan, ctrl+p model cycle
     Cline/Cursor – checkpoints on every message, undo a single edit
     Codex        – approval presets (ask / auto / read-only plan)
   Penguin's own: the network always asks (egress), personal data is marked as you type. */
(() => {
  const P = (window.Penguin = window.Penguin || {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // kişisel veri: yazarken işaretlenir, modele surrogate gider
  const RX = [[/\bTR\d{2}(?: ?\d{4}){5} ?\d{2}\b/g, 'IBAN'], [/[\w.+-]+@[\w-]+\.[\w.]+/g, 'EMAIL'], [/\b[1-9]\d{10}\b/g, 'TCKN'], [/\+90 ?\d{3} ?\d{3} ?\d{2} ?\d{2}/g, 'TEL']];
  P.markPII = (text) => {
    let html = esc(text); const n = {};
    for (const [rx, k] of RX) html = html.replace(rx, (m) => `<span class="pii" data-s="⟦${k}·${(n[k] = (n[k] || 0) + 1)}⟧">${m}</span>`);
    return html;
  };

  const MODES = [['ask', 'asks before edits'], ['auto', 'edits on its own · network still asks'], ['plan', 'reads only · plans first']];
  const MODELS = ['opus-5-5', 'gpt-5', 'gemini-3'];
  const FILES = ['src/refunds.ts', 'src/refunds.test.ts', 'src/webhooks.ts', 'src/stripe.ts', '.penguin/egg.md', '.penguin/rookery/stripe.md'];

  // demo görevleri: hedefteki iki açık kriteri kapatır
  const RUNS = [
    { crit: 2, file: 'src/webhooks.ts', diff: ['+6', '−0'], test: ['pnpm test webhooks', '4 passed', '1.1s'],
      say: 'Webhook olayının kimliğini saklıyorum; aynı olay ikinci kez gelirse yok sayılıyor.',
      plan: ['<code>src/webhooks.ts</code> okunur', 'işlenen olaylar <code>event.id</code> ile tutulur', 'aynı webhook iki kez gönderilir, tek kayıt beklenir'],
      end: 'Aynı webhook iki kez gelse de tek kayıt yazılıyor.' },
    { crit: 4, file: 'src/stripe.ts', diff: ['+5', '−2'], net: ['stripe listen --forward-to :5173', 'api.stripe.com'], test: ['pnpm test stripe', '7 passed', '0.9s'],
      say: 'Canlı anahtarı yalnızca sandbox içinde açıyorum; dışarıda <code>stripe.ts</code> hata veriyor.',
      plan: ['<code>src/stripe.ts</code> okunur', 'anahtar sandbox dışında istenirse hata', 'Stripe test ortamına tek istek'],
      end: 'Canlı anahtar artık sandbox dışında açılmıyor.' },
  ];

  P.harness = (o) => {
    const v = o.view, input = o.input, pal = o.pal, log = o.log;
    const S = { mode: 0, model: 0, lv: 1, busy: false, abort: false, queue: [], pending: null, keys: [], allow: {}, ctx: 38, run: 0, blocked: 0, esc: 0,
      bg: [{ n: 'pnpm dev', m: ':5173' }, { n: 'scout', m: 'webhook çağrıları aranıyor' }], bgOpen: false };

    // ── mod, model, gizlilik ──
    const modelName = () => (S.lv === 2 ? 'qwen3-coder' : MODELS[S.model]);
    function setMode(i) { S.mode = i; v.mode(MODES[i][0], MODES[i][1]); }
    const cycleMode = () => setMode((S.mode + 1) % MODES.length);
    function nextModel() { if (S.lv === 2) return v.note('local · only qwen3-coder runs here'); S.model = (S.model + 1) % MODELS.length; v.model(modelName()); }
    function level(l) { S.lv = l; v.model(modelName()); }

    // ── palet: / komutlar, @ dosyalar ──
    const CMDS = [
      ['plan', 'plan first, touch nothing', () => setMode(2)],
      ['rewind', 'back to the last checkpoint', () => rewind(last())],
      ['compact', 'fold old turns into the rookery', compact],
      ['model', 'next model', nextModel],
      ['mask', 'cloud · mask · local', () => o.cycleLevel && o.cycleLevel()],
      ['tasks', 'background work', () => bgToggle(true)],
      ['ledger', 'what left this machine', ledger],
      ['login', 'use your Claude, ChatGPT or Gemini plan', () => v.note('login · opens in your browser, the token stays in ~/.pi')],
    ];
    let items = [], sel = 0, tok = null;
    function palUpdate() {
      const val = input.value, caret = input.selectionStart; let m;
      if ((m = /^\/(\w*)$/.exec(val))) { tok = { kind: '/' }; items = CMDS.filter((c) => c[0].startsWith(m[1])).map((c) => ({ k: '/' + c[0], d: c[1], run: c[2] })); }
      else if ((m = /(^|\s)@([\w./-]*)$/.exec(val.slice(0, caret)))) { tok = { kind: '@', from: caret - m[2].length - 1 }; items = FILES.filter((f) => f.includes(m[2])).map((f) => ({ k: '@' + f, d: '' })); }
      else items = [];
      sel = Math.min(sel, Math.max(0, items.length - 1)); palDraw();
    }
    function palDraw() {
      pal.hidden = !items.length;
      pal.innerHTML = items.map((it, i) => `<button data-i="${i}"${i === sel ? ' aria-selected="true"' : ''}><b>${it.k}</b>${it.d ? `<span>${it.d}</span>` : ''}</button>`).join('');
    }
    function palPick(i) {
      const it = items[i]; if (!it) return;
      items = []; palDraw();
      if (tok.kind === '/') { input.value = ''; it.run(); }
      else { const c = input.selectionStart; input.value = input.value.slice(0, tok.from) + it.k + ' ' + input.value.slice(c); input.focus(); }
    }
    pal.addEventListener('mousedown', (e) => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); palPick(+b.dataset.i); } });
    pal.addEventListener('mousemove', (e) => { const b = e.target.closest('[data-i]'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; palDraw(); } });
    input.addEventListener('input', palUpdate);
    input.addEventListener('blur', () => setTimeout(() => { items = []; palDraw(); }, 120));

    input.addEventListener('keydown', (e) => {
      if (items.length) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; palDraw(); return; }
        if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); palPick(sel); return; }
        if (e.key === 'Escape') { e.stopPropagation(); items = []; palDraw(); return; }
      }
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      const t = input.value.trim();
      if (!t) { if (S.pending) S.pending(S.keys[0]); return; }
      input.value = ''; send(t);
    });

    // ── klavye: shift+tab mod, ctrl+p model, y/a/n onay, esc dur, esc esc geri sar ──
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); cycleMode(); return; }
      if (e.ctrlKey && e.key.toLowerCase() === 'p') { e.preventDefault(); nextModel(); return; }
      const typing = document.activeElement === input && input.value;
      if (S.pending && !typing && !e.metaKey && !e.ctrlKey) {
        const k = e.key.toLowerCase();
        if (S.keys.includes(k)) { e.preventDefault(); S.pending(k); return; }
        if (e.key === 'Escape') { e.preventDefault(); S.pending(S.keys[S.keys.length - 1]); return; }
      }
      if (e.key !== 'Escape') return;
      if (S.busy) { S.abort = true; return; }
      const now = performance.now();
      if (now - S.esc < 450 && !input.value) { S.esc = 0; rewind(last()); } else S.esc = now;
    });

    // ── onay ──
    function ask(html, keys) {
      return new Promise((res) => {
        const el = v.ask(html, keys); v.scroll();
        S.keys = keys.map((k) => k[0]);
        S.pending = (k) => {
          S.pending = null; S.keys = [];
          el.classList.add('answered');
          el.querySelectorAll('[data-k]').forEach((b) => b.toggleAttribute('data-chosen', b.dataset.k === k));
          v.asked && v.asked(el, k); res(k);
        };
        el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b && S.pending) S.pending(b.dataset.k); });
      });
    }

    // ── ajan turu (demo) ──
    const step = async (ms) => { await wait(ms); if (S.abort) throw 'abort'; };
    const tool = (kind, target) => { const t = v.tool(kind, target); t.dataset.tool = kind; t.dataset.file = target; v.scroll(); return t; };
    const meta = (t, html) => { const m = t.querySelector('[data-meta]'); if (m) m.innerHTML = html; v.done && v.done(t, html); };
    async function run(row) {
      const R = RUNS[S.run];
      S.busy = true; S.abort = false; v.busy(true); row._crit = [];
      try {
        await step(800);
        if (!R) { v.say('Not aldım; <code>.penguin/rookery/notlar.md</code> içine yazdım.'); return; }
        if (MODES[S.mode][0] === 'plan') {
          v.say('Önce plan; onaylarsan uygularım.'); v.plan(R.plan);
          if ((await ask('Run this plan?', [['y', 'run'], ['n', 'keep']])) !== 'y') { v.say('Plan bekliyor.'); return; }
          setMode(1);
        } else v.say(R.say);
        v.scroll();
        let t = tool('read', R.file); await step(450); meta(t, '');
        t = tool('edit', R.file);
        if (MODES[S.mode][0] === 'ask' && !S.allow.edit) {
          const k = await ask(`Edit <code>${R.file}</code>?`, [['y', 'yes'], ['a', 'always'], ['n', 'no']]);
          if (k === 'n') { meta(t, '<span class="no">denied</span>'); v.say('Dokunmadım. Nasıl ilerleyelim?'); return; }
          if (k === 'a') { S.allow.edit = true; v.note('rule saved · edits are allowed in this session'); }
        }
        await step(550);
        meta(t, `<ins>${R.diff[0]}</ins> <del>${R.diff[1]}</del> <button data-undo>undo</button>`);
        t._crit = R.crit;
        if (R.net) {
          t = tool('bash', R.net[0]);
          let ok = S.allow[R.net[1]];
          if (!ok) {
            const k = await ask(`Connect to <code>${R.net[1]}</code>?`, [['y', 'once'], ['a', 'always'], ['n', 'block']]);
            ok = k !== 'n';
            if (k === 'a') { S.allow[R.net[1]] = true; v.note(`rule saved · ${R.net[1]} is allowed`); }
          }
          await step(400);
          if (ok) meta(t, 'listening');
          else { meta(t, '<span class="no">blocked</span>'); S.blocked++; v.blocked && v.blocked(S.blocked); v.say('Bağlantı kapalı; testi yerel taklitle koşuyorum.'); }
        }
        t = tool('test', R.test[0]); await step(1300);
        meta(t, `<span class="ok">${R.test[1]}</span> · ${R.test[2]}`);
        v.crit(R.crit, true); row._crit.push(R.crit);
        v.say(R.end); S.run++;
      } catch (err) {
        if (err !== 'abort') throw err;
        v.note('stopped · nothing half-written');
      } finally {
        S.busy = false; S.pending = null; v.busy(false);
        S.ctx = Math.min(95, S.ctx + 3); v.ctx(S.ctx); v.scroll(); flush();
      }
    }

    // ── gönder / kuyruk ──
    function send(text) {
      if (S.busy) { S.queue.push(text); v.queue(S.queue); return; }
      const row = v.user(P.markPII(text), text);
      row.setAttribute('data-cp', ''); row.dataset.text = text; v.scroll();
      run(row);
    }
    function flush() { if (!S.queue.length) return; const t = S.queue.shift(); v.queue(S.queue); setTimeout(() => send(t), 350); }

    // ── checkpoint / geri sar / tek düzenlemeyi geri al ──
    const last = () => { const all = log.querySelectorAll('[data-cp]'); return all[all.length - 1]; };
    function rewind(row) {
      if (!row || S.busy) return;
      const gone = [];
      for (let n = row; n; n = n.nextElementSibling) if (!n.hasAttribute('data-keep')) gone.push(n);
      let back = 0;
      gone.forEach((g) => {
        [g, ...g.querySelectorAll('[data-tool]')].forEach((x) => {
          const c = x._crit != null ? x._crit : x.dataset.crit != null ? +x.dataset.crit : null;
          if (c != null && !x.classList.contains('undone')) [].concat(c).forEach((i) => v.crit(i, false));
        });
        if (g._crit && g._crit.length) back++;
        g.remove();
      });
      S.run = Math.max(0, S.run - back);
      input.value = row.dataset.text || row.textContent.replace(/↺|rewind/g, '').trim(); input.focus();
      v.note('rewound · chat and files are back to before this message'); v.scroll();
    }
    log.addEventListener('click', (e) => {
      const rw = e.target.closest('[data-rw]');
      if (rw) { e.stopPropagation(); return rewind(rw.closest('[data-cp]')); }
      const u = e.target.closest('[data-undo]');
      if (!u) return;
      e.stopPropagation();
      const row = u.closest('[data-tool]'); row.classList.add('undone'); u.remove();
      const m = row.querySelector('[data-meta]'); if (m) m.innerHTML = '<span class="no">undone</span>';
      const c = row._crit != null ? row._crit : row.dataset.crit; if (c != null) v.crit(+c, false);
      v.note(`${row.dataset.file} restored`); v.scroll();
    }, true);

    // ── arka plan: sunucu ve alt ajan ──
    function bgToggle(open) { S.bgOpen = open == null ? !S.bgOpen : open; v.bg(S.bg, S.bgOpen); }
    setTimeout(() => {
      S.bg = S.bg.filter((b) => b.n !== 'scout'); v.bg(S.bg, S.bgOpen);
      v.note('scout finished · 3 webhook call sites → rookery/webhooks.md');
    }, 24000);

    function compact() {
      const from = S.ctx; S.ctx = Math.max(12, Math.round(S.ctx * .55)); v.ctx(S.ctx);
      v.note(`compacted · old turns → 3 rookery notes · context ${from}% → ${S.ctx}%`); v.scroll();
    }
    function ledger() {
      const n = 4 + S.run * 3;
      v.note(S.lv === 2 ? 'ledger · nothing left this Mac' : `ledger · ${n} requests to ${modelName()} · ${S.lv === 1 ? '2 values masked, 0 raw' : '2 values sent raw'} · ${S.blocked} blocked`);
      v.scroll();
    }

    setMode(0); v.model(modelName()); v.bg(S.bg, false); v.ctx(S.ctx);
    return { cycleMode, nextModel, level, rewind, bgToggle, send, modes: MODES };
  };
})();
