// Fills the real output quantity of each seed recipe from Questlog's recipe data
// (e.g. 1 Ruby Gemstone -> 3 Ruby Powder). The aion2hub crawl had no quantities, so every
// recipe made 1. Usage: node tools/fix-output-qty.js
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '..', 'data', 'seed.json');
const seed = JSON.parse(fs.readFileSync(file, 'utf8'));
const URL = 'https://questlog.gg/aion-2/api/trpc/database.getItem?input=';
const key = (out, ings) => out + '|' + ings.map(i => i.id + 'x' + i.qty).sort().join(',');
const found = new Map(); // output|ingredients -> quantity
function collect(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(collect); return; }
  if (node.dbType === 'recipe' && node.recipeOutputItems?.productItem && Array.isArray(node.recipeInputItems)) {
    const p = node.recipeOutputItems.productItem;
    const ings = node.recipeInputItems.map(i => ({ id: String(i.id), qty: Number(i.quantity) || 1 }));
    if (Number(p.quantity) > 0) found.set(key(String(p.id), ings), Number(p.quantity));
  }
  for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v);
}
(async () => {
  const ids = new Set();
  for (const list of Object.values(seed.recipes)) for (const r of list) for (const i of r.ingredients || []) ids.add(String(i.itemId));
  const list = [...ids]; let next = 0, failed = 0;
  const worker = async () => {
    while (next < list.length) {
      const id = list[next++];
      for (let a = 0; a < 3; a++) {
        try { const r = await fetch(URL + encodeURIComponent(JSON.stringify({ id, language: 'en' }))); if (!r.ok) throw Error(r.status); collect((await r.json())?.result?.data); break; }
        catch { if (a === 2) failed++; else await new Promise(r => setTimeout(r, 1500)); }
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  let matched = 0, changed = 0, craft = 0;
  for (const [out, recipes] of Object.entries(seed.recipes)) for (const r of recipes) {
    if (r.type !== 'craft' || !r.ingredients?.length) continue;
    craft++;
    const q = found.get(key(out, r.ingredients.map(i => ({ id: String(i.itemId), qty: Number(i.qty) || 1 }))));
    if (q == null) continue;
    matched++;
    if (q !== r.outputQty) { console.log(seed.items[out]?.name, r.outputQty, '->', q); r.outputQty = q; changed++; }
  }
  // outputs whose recipes did not match exactly but always make more than 1 in Questlog
  const byOut = new Map();
  for (const [k, q] of found) { const o = k.split('|')[0]; if (!byOut.has(o)) byOut.set(o, new Set()); byOut.get(o).add(q); }
  for (const [out, recipes] of Object.entries(seed.recipes)) for (const r of recipes) {
    const qs = byOut.get(out);
    if (r.type === 'craft' && qs && qs.size === 1 && r.outputQty === 1 && [...qs][0] > 1) { console.log('by output:', seed.items[out]?.name, '->', [...qs][0]); r.outputQty = [...qs][0]; changed++; }
  }
  seed.version = seed.version.replace(/\+qty.*$/, '') + '+qty-' + new Date().toISOString().slice(0, 10);
  fs.writeFileSync(file, JSON.stringify(seed));
  console.log('items', list.length, 'failed', failed, 'craft recipes', craft, 'matched', matched, 'changed', changed);
})();
