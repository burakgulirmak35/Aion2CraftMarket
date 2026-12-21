// Rebuilds data/morph.json from Questlog's item database (Substance Morph "conversions").
// Usage: node tools/build-morph.js
// Every material used in a seed recipe is looked up; each recipe input lists the conversions
// that produce it. Routes typed in by hand (with a "source") are kept as they are.
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '..', 'data', 'morph.json');
const seed = require('../data/seed.json');
const old = JSON.parse(fs.readFileSync(file, 'utf8'));
const URL = 'https://questlog.gg/aion-2/api/trpc/database.getItem?input=';
// Materials made from Odyle (any tier) are bound in game: they can't be traded.
const BOUND_INPUTS = new Set(['610610013', '610610014', '610610015', '610610016']);

const ids = new Set();
for (const list of Object.values(seed.recipes)) for (const r of list) for (const i of r.ingredients) ids.add(String(i.itemId));
for (const id of Object.keys(seed.items)) if (/^61/.test(id)) ids.add(id);

const routes = new Map(); // "output>input" -> route
function collect(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(collect); return; }
  if (node.dbType === 'item' && Array.isArray(node.conversions)) {
    for (const c of node.conversions) {
      if (!c || !Array.isArray(c.inputs) || c.inputs.length !== 1) continue;
      if (!/^61/.test(node.id) || !/^61/.test(c.inputs[0].id)) continue; // materials only
      const input = c.inputs[0];
      const key = node.id + '>' + input.id;
      if (routes.has(key)) continue;
      routes.set(key, { output: Number(node.id), input: Number(input.id), inputQty: Number(input.quantity) || 1,
        outputQty: Number(c.productQuantity) || 1, level: Number(c.masteryLevel) || undefined,
        profession: c.profession || undefined, bound: BOUND_INPUTS.has(String(input.id)) || undefined,
        names: input.name + ' → ' + node.name });
    }
  }
  for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v);
}
(async () => {
  const list = [...ids]; let next = 0, done = 0, failed = 0;
  const worker = async () => {
    while (next < list.length) {
      const id = list[next++];
      for (let a = 0; a < 3; a++) {
        try {
          const r = await fetch(URL + encodeURIComponent(JSON.stringify({ id, language: 'en' })));
          if (!r.ok) throw Error('HTTP ' + r.status);
          collect((await r.json())?.result?.data);
          break;
        } catch (e) { if (a === 2) failed++; else await new Promise(r => setTimeout(r, 1500)); }
      }
      if (++done % 100 === 0) console.log(done + '/' + list.length, 'routes', routes.size);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const manual = old.routes.filter(r => r.source);
  for (const r of manual) routes.delete(r.output + '>' + r.input);
  const out = [...manual, ...[...routes.values()].sort((a, b) => a.output - b.output || a.input - b.input)];
  fs.writeFileSync(file, JSON.stringify({ note: old.note, generatedAt: new Date().toISOString(),
    source: 'questlog.gg item database (conversions)', routes: out }, null, 1) + '\n');
  console.log('items', list.length, 'failed', failed, 'routes', out.length);
})();
