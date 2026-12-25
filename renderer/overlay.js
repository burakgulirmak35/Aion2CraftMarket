'use strict';
// Small always-on-top card with the selected items and their latest prices.
const box = document.getElementById('box');
const last = new Map();
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
window.overlay.onData(data => {
  const items = data?.items || [];
  box.hidden = !items.length;
  if (!items.length) return;
  const head = el('div', 'head');
  head.append(el('span', null, data.title || 'Aion2 Craft Market'), el('span', null, data.time || ''));
  const rows = items.map(it => {
    const row = el('div', 'row');
    const price = el('span', 'price', it.price || '–');
    if (it.market) price.append(el('small', null, it.market));
    const prev = last.get(it.id);
    if (prev != null && it.value != null && prev !== it.value) price.classList.add(it.value < prev ? 'down' : 'up');
    if (it.value != null) last.set(it.id, it.value);
    row.append(el('span', 'name', it.name), price);
    return row;
  });
  box.replaceChildren(head, ...rows);
});
