// Runs in the page of the browser panel, in a world of its own: point at an element, click, and the app hears what it is.
(() => {
  window.penguinAim?.();
  const box = document.createElement('div'); box.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none;border:1px solid #f1f1f1;outline:1px solid #0c0c0c;background:rgba(255,255,255,.12);display:none';
  document.documentElement.append(box); let el = null;
  const over = (e) => { const to = document.elementFromPoint(e.clientX, e.clientY); if (!to || to === el) return; el = to; const r = el.getBoundingClientRect(); Object.assign(box.style, { display: 'block', left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` }); };
  const path = (n) => { const out = []; for (; n?.nodeType === 1 && out.length < 6; n = n.parentElement) { if (n.id) { out.unshift(`#${CSS.escape(n.id)}`); break; } const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.localName === n.localName) : []; out.unshift(n.localName + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : '')); } return out.join(' > '); };
  const stop = () => { removeEventListener('mousemove', over, true); removeEventListener('click', take, true); removeEventListener('keydown', key, true); box.remove(); delete window.penguinAim; };
  const tell = (m) => window.webkit?.messageHandlers?.aim?.postMessage(m);
  const take = (e) => {
    e.preventDefault(); e.stopImmediatePropagation(); if (!el) return;
    const s = getComputedStyle(el), r = el.getBoundingClientRect(), copy = el.cloneNode(true); for (const f of copy.querySelectorAll('input,textarea,script,style')) { f.removeAttribute('value'); if (f.localName !== 'input') f.textContent = ''; } copy.removeAttribute('value');
    const styles = ['display', 'position', 'color', 'background-color', 'font', 'letter-spacing', 'padding', 'margin', 'border', 'border-radius', 'gap', 'width', 'height'].map((k) => `${k}: ${s.getPropertyValue(k)}`).join('; ');
    const found = { url: location.href, selector: path(el), html: copy.outerHTML.slice(0, 1500), styles, x: Math.max(0, r.x), y: Math.max(0, r.y), w: Math.min(r.width, innerWidth), h: Math.min(r.height, innerHeight) };
    stop(); requestAnimationFrame(() => requestAnimationFrame(() => tell(found)));
  };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); stop(); tell({ off: true }); } };
  addEventListener('mousemove', over, true); addEventListener('click', take, true); addEventListener('keydown', key, true);
  window.penguinAim = stop;
})();
