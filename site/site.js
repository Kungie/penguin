(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const NOTE = { Cloud: 'Sent as written', Mask: 'Personal data it finds stays here', Local: 'Nothing leaves this machine' };
  const SVG = 'http://www.w3.org/2000/svg';
  const birds = [...document.querySelectorAll('.bird')];

  // The mask
  const typed = $('typed'), mirror = document.querySelector('.mirror'), wire = $('wire'), example = typed.defaultValue;
  let before; // stand-ins on screen; undefined until the first draw

  function span(name, text) { const s = document.createElement('span'); s.className = name; s.textContent = text; return s; }

  function draw() {
    const level = document.querySelector('[name=level]:checked').value, text = typed.value;
    let parts;
    // Like Penguin itself: without the guard, nothing goes out.
    try { parts = window.PenguinMask.parts(text); } catch { parts = undefined; }

    $('border').dataset.level = level;
    $('level').textContent = level;
    $('note').textContent = NOTE[level];
    $('reset').hidden = text === example;

    // The same text behind the field, so that what was found can be marked and the field grows with it.
    mirror.replaceChildren(...(parts ?? [{ text }]).map((p) => (p.token && level === 'Mask' ? span('found', p.text) : document.createTextNode(p.text))), document.createTextNode('\u200b'));

    const quiet = (words) => { wire.replaceChildren(span('quiet', words)); $('ledger').textContent = 'No entry'; before = new Set(); };
    if (level === 'Local') return quiet('Nothing');
    if (!parts) return quiet('Not sent: the guard cannot run in this browser');
    if (!text.trim()) return quiet('Nothing yet');
    if (level === 'Cloud') { wire.textContent = text; $('ledger').textContent = 'As written'; before = new Set(); return; }

    const now = new Set(), count = {};
    wire.replaceChildren(...parts.map((p) => {
      if (!p.token) return document.createTextNode(p.text);
      if (!now.has(p.token)) { now.add(p.token); count[p.type] = (count[p.type] ?? 0) + 1; }
      return span(!before || before.has(p.token) ? 'token' : 'token new', p.token);
    }));
    before = now;
    $('ledger').textContent = Object.entries(count).map(([type, n]) => `${n} ${type}`).join(', ') || 'Nothing to mask';
  }

  // A penguin comes to look when its name is typed.
  const visitor = $('visitor');
  function visit() {
    const words = typed.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/);
    const id = birds.map((b) => b.dataset.bird).find((b) => words.some((w, i) => w === b && (!/^(?:king|little)$/.test(b) || words[i + 1] === 'penguin')));
    if (id) { const use = document.createElementNS(SVG, 'use'); use.setAttribute('href', `#${id}`); visitor.replaceChildren(use); }
    visitor.classList.toggle('here', !!id);
  }

  typed.addEventListener('input', () => { draw(); visit(); });
  document.querySelectorAll('[name=level]').forEach((r) => r.addEventListener('change', draw));
  $('reset').addEventListener('click', () => { typed.value = example; draw(); visit(); typed.focus(); });
  typed.readOnly = false; $('levels').disabled = false;
  draw(); visit();

  // The colony
  const big = $('big');
  let shown = birds[0];
  function show(button) {
    if (button === shown) return;
    shown.removeAttribute('aria-current'); button.setAttribute('aria-current', 'true'); shown = button;
    big.firstElementChild.setAttribute('href', `#${button.dataset.bird}`);
    big.classList.remove('up'); void big.getBoundingClientRect(); big.classList.add('up');
  }
  birds.forEach((b, i) => {
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(b); });
    b.addEventListener('focus', () => show(b));
    b.addEventListener('click', () => show(b));
    b.addEventListener('keydown', (e) => {
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: birds.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); birds[(to + birds.length) % birds.length].focus();
    });
  });

  // The rings: pointing at a name leaves only its arch lit.
  const context = $('context');
  context.querySelectorAll('dt').forEach((dt) => [dt, dt.nextElementSibling].forEach((el) => {
    el.addEventListener('pointerenter', () => { context.dataset.lit = dt.dataset.ring; });
    el.addEventListener('pointerleave', () => { delete context.dataset.lit; });
  }));
})();
