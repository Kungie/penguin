// What the agent does in a page of the browser panel. One expression: it runs inside the page, in a world of its own.
(what) => {
  const all = window.waddleParts ?? [], short = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0; };
  const inside = (u) => /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?([/?#]|$)/i.test(u);
  const hidden = (e) => e.type === 'password' || /cc-|one-time-code|password/.test(e.autocomplete || '');
  const about = (e) => {
    const tag = e.tagName.toLowerCase(), kind = tag === 'a' ? 'link' : tag === 'input' ? (/^(button|submit|reset)$/.test(e.type) ? 'button' : /^(checkbox|radio)$/.test(e.type) ? e.type : 'field') : tag === 'textarea' || e.isContentEditable ? 'field' : tag === 'select' ? 'choice' : 'button';
    const name = short(e.getAttribute('aria-label') || e.labels?.[0]?.innerText || (kind === 'field' ? e.placeholder || e.name : e.innerText || e.value || e.title || e.querySelector('img')?.alt), 80);
    const now = hidden(e) ? ' (the user fills this in)' : kind === 'field' || kind === 'choice' ? (e.value ? ` = ${short(tag === 'select' ? e.selectedOptions[0]?.text : e.value, 80)}` : '') : /checkbox|radio/.test(kind) ? (e.checked ? ' (on)' : ' (off)') : '';
    return `${kind} ${name || '(no name)'}${now}${e.disabled ? ' (disabled)' : ''}`;
  };
  if (what.do === 'where') return { url: location.href };
  if (what.do === 'read') {
    const list = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[contenteditable=true]')].filter(seen).slice(0, 150);
    window.waddleParts = list;
    const text = (document.body?.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim();
    return { url: location.href, title: document.title, text: text.length > 12000 ? `${text.slice(0, 12000)}\n…` : text, parts: list.map((e, i) => `${i + 1}  ${about(e)}`) };
  }
  const e = all[what.element - 1];
  if (!e?.isConnected) return { error: 'No such element any more. Read the page again' };
  e.scrollIntoView({ block: 'center' });
  if (what.do === 'click') {
    const to = e.closest('a[href]')?.href; if (what.local && to && /^https?:/.test(to) && !inside(to)) return { error: 'The level is Local: this link leads outside' };
    e.focus?.(); e.click(); return { url: location.href };
  }
  if (what.do === 'type') {
    if (hidden(e)) return { error: 'The user fills this field in, not you' };
    if (e.disabled || e.readOnly) return { error: 'This field cannot be changed' };
    e.focus();
    if (e.tagName === 'SELECT') { const o = [...e.options].find((x) => x.text.trim().toLowerCase() === String(what.text).trim().toLowerCase() || x.value === what.text); if (!o) return { error: `No such choice. There is: ${[...e.options].map((x) => x.text.trim()).slice(0, 40).join(', ')}` }; e.value = o.value; }
    else if (e.isContentEditable) e.textContent = what.text ?? '';
    // Through the setter of the element's own kind, so that pages made with a framework hear it.
    else Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, what.text ?? '');
    e.dispatchEvent(new InputEvent('input', { bubbles: true, data: what.text, inputType: 'insertText' })); e.dispatchEvent(new Event('change', { bubbles: true }));
    if (what.enter) { const key = (type) => e.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); if (key('keydown') && e.form) e.form.requestSubmit(); key('keyup'); }
    return { url: location.href };
  }
  return { error: 'Unknown' };
}
