// Converts the compact aion2hub crawl (compact.json) into data/seed.json for the app.
const fs = require('fs');
const [,, inFile, outFile, npcFile] = process.argv;
const c = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const TYPE = { 'Crafting': 'craft', 'Gathering': 'gather', 'Merchant NPC': 'npc', 'Trade Shop': 'npc', 'Quest': 'quest',
  'Reward Chest': 'chest', 'Substance Morph': 'other', 'Sanctuary': 'other', 'Monster Drop': 'drop', 'Drop': 'drop', 'Looted from monsters': 'drop', 'Hidden Cube': 'chest', 'Expedition': 'drop', 'Field event': 'other', 'Achievements': 'other', 'Daeva Pass': 'other', 'Growth Support': 'other' };
const seed = { version: 'aion2hub-' + new Date().toISOString().slice(0, 16), generatedAt: new Date().toISOString(),
  source: 'aion2hub.com item pages (AION 2 Global client data)', items: {}, recipes: {}, sources: {} };
for (const [id, [name, grade]] of Object.entries(c.i)) seed.items[id] = { name, grade: grade || undefined };
for (const [id, list] of Object.entries(c.s)) {
  seed.sources[id] = [];
  for (const [label, rows] of list) for (const text of rows) seed.sources[id].push({ type: TYPE[label] || 'other', label, text });
}
for (const [id, list] of Object.entries(c.r)) {
  const craftRows = (c.s[id] || []).filter(([l]) => l === 'Crafting').flatMap(([, r]) => r);
  const light = craftRows.some(r => /· Light ·/.test(r)), dark = craftRows.some(r => /· Dark ·/.test(r));
  const faction = light && !dark ? 'Elyos' : dark && !light ? 'Asmodian' : '';
  seed.recipes[id] = list.map(([skill, ing], k) => ({
    id: `hub-${id}-${k}`, type: 'craft', name: [skill || 'Craft', faction].filter(Boolean).join(' · '),
    outputQty: 1, fee: 0, ingredients: ing.map(([itemId, qty]) => ({ itemId: String(itemId), qty: Number(qty) || 1 }))
  }));
}
// NPC merchants (prices in Kina) -> a buyable method + exact source text
const npc = npcFile ? JSON.parse(fs.readFileSync(npcFile, 'utf8')) : {};
for (const [id, list] of Object.entries(npc)) {
  const srcs = (seed.sources[id] || []).filter(x => x.label !== 'Merchant NPC' && x.label !== 'Trade Shop');
  const methods = [];
  for (const [label, [who, priceText]] of list) {
    const m = priceText.match(/^([\d,]+)\s+(.+?)(Verteron|Altgard|Eltnen|Morheim|Sanctum|Pandaemonium)?$/);
    const amount = m ? Number(m[1].replace(/,/g, '')) : null;
    const currency = m ? m[2].trim() : priceText;
    const place = m && m[3] ? m[3] : '';
    srcs.push({ type: 'npc', label, text: [who, amount != null ? `${amount.toLocaleString('en-US')} ${currency}` : currency, place].filter(Boolean).join(' · ') });
    if (amount != null && /^Kina/.test(currency) && !methods.some(x => x.fee === amount)) {
      methods.push({ id: `hub-npc-${id}-${methods.length}`, type: 'npc', name: `${who}${place ? ' · ' + place : ''}`, outputQty: 1, fee: amount, ingredients: [] });
    }
  }
  seed.sources[id] = srcs;
  if (methods.length) seed.recipes[id] = [...(seed.recipes[id] || []), ...methods];
}
// sanity
let ings = 0, missing = 0;
for (const list of Object.values(seed.recipes)) for (const r of list) for (const g of r.ingredients) { ings++; if (!seed.items[g.itemId]) missing++; }
fs.writeFileSync(outFile, JSON.stringify(seed));
console.log({ items: Object.keys(seed.items).length, recipeItems: Object.keys(seed.recipes).length, ingredients: ings, missingMeta: missing, bytes: fs.statSync(outFile).size });
