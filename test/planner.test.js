const assert = require('assert');
const { createEngine } = require('../renderer/cost.js');
const P = require('../renderer/planner.js');
// Made-up test data, not real game recipes.
// Potion (x2 per craft, fee 10) = 2 Herb + 1 Vial; Vial (x1) = 3 Sand. Vial: buy 50 vs craft 3*10 = 30.
const recipes = {
  Potion: [{ id: 'rp', outputQty: 2, fee: 10, ingredients: [{ itemId: 'Herb', qty: 2 }, { itemId: 'Vial', qty: 1 }] }],
  Vial: [{ id: 'rv', outputQty: 1, ingredients: [{ itemId: 'Sand', qty: 3 }] }]
};
const prices = { Potion: 500, Herb: 20, Vial: 50, Sand: 10 };
const listings = { Herb: 5, Sand: 100, Vial: 3 };
const median = { Herb: 30 };
const engine = createEngine({ recipes, priceOf: id => prices[id] ?? null });
const info = id => ({ unit: prices[id] ?? null, where: 'server', listings: listings[id], median: median[id] });
const recipesOf = id => recipes[id] || [];

// 5 potions -> 3 crafts (6 made): 6 Herb, 3 Vial; Vial crafted (cheaper) -> 9 Sand
let plan = P.planShopping({ targets: [{ itemId: 'Potion', qty: 5 }], engine, recipesOf, info });
assert.deepStrictEqual(plan.crafts.map(c => [c.itemId, c.runs, c.made]), [['Potion', 3, 6], ['Vial', 3, 3]]);
assert.deepStrictEqual(plan.buys.map(b => [b.itemId, b.qty]).sort(), [['Herb', 6], ['Sand', 9]]);
assert.strictEqual(plan.fees, 30);
assert.strictEqual(plan.total, 6 * 20 + 9 * 10 + 30);
// Herb: 6 needed, 5 listings -> 1 unit at the 7 day median 30
const herb = plan.buys.find(b => b.itemId === 'Herb');
assert.strictEqual(herb.thin, true); assert.strictEqual(herb.estimate, 5 * 20 + 30);
assert.deepStrictEqual(plan.thin, ['Herb']);
assert.strictEqual(plan.estimate, plan.total + 10);

// direct mode buys the Vials
plan = P.planShopping({ targets: [{ itemId: 'Potion', qty: 2 }], engine, recipesOf, info, deep: false });
assert.deepStrictEqual(plan.buys.map(b => [b.itemId, b.qty]).sort(), [['Herb', 2], ['Vial', 1]]);
// two targets sharing a material add up before rounding
plan = P.planShopping({ targets: [{ itemId: 'Potion', qty: 1 }, { itemId: 'Vial', qty: 2 }], engine, recipesOf, info });
assert.deepStrictEqual(plan.crafts.find(c => c.itemId === 'Vial').runs, 3);
// missing price
plan = P.planShopping({ targets: [{ itemId: 'Potion', qty: 1 }], engine, recipesOf, info: id => ({ unit: id === 'Herb' ? null : prices[id] }) });
assert.strictEqual(plan.total, null); assert.deepStrictEqual(plan.missing, ['Herb']);

// alerts fire once, then re-arm
const price = { s: 3200, w: 2900 };
const at = (id, m) => (m === 'server' ? price.s : price.w);
let alerts = [{ id: 'a', itemId: 'T', market: 'any', op: 'below', price: 3000 }, { id: 'b', itemId: 'T', market: 'server', op: 'below', price: 3000 },
  { id: 'c', itemId: 'T', market: 'world', op: 'above', price: 5000 }];
let r = P.checkAlerts(alerts, at);
assert.deepStrictEqual(r.fired.map(f => [f.id, f.current]), [['a', 2900]]);
r = P.checkAlerts(r.alerts, at); assert.strictEqual(r.fired.length, 0);
price.w = 3100; r = P.checkAlerts(r.alerts, at); assert.strictEqual(r.alerts[0].triggered, false);
price.w = 2500; r = P.checkAlerts(r.alerts, at); assert.deepStrictEqual(r.fired.map(f => f.id), ['a']);
price.w = 6000; r = P.checkAlerts(r.alerts, at); assert.deepStrictEqual(r.fired.map(f => f.id), ['c']);
assert.strictEqual(P.checkAlerts([{ itemId: 'T', market: 'server', op: 'below', price: 1 }], () => null).fired.length, 0);

// ledger: sells are net of tax (Local 10%, World 20%), buys count as spending
const now = new Date(2026, 11, 20, 15, 0); // Sunday
const e = (d, kind, market, qty, unit) => ({ at: new Date(2026, 11, d, 12).toISOString(), kind, market, qty, unit });
const s = P.summarizeLedger([e(20, 'buy', 'server', 10, 100), e(20, 'sell', 'world', 2, 1000), e(19, 'sell', 'server', 1, 1000), e(14, 'buy', 'world', 1, 500), e(13, 'sell', 'server', 1, 100)], now);
assert.deepStrictEqual([s.today.spent, s.today.earned, s.today.net], [1000, 1600, 600]);
assert.deepStrictEqual([s.week.spent, s.week.earned, s.week.net], [1500, 2500, 1000]); // Mon 14 .. Sun 20
assert.strictEqual(Math.round(s.all.net), 1090);
assert.deepStrictEqual(s.days.map(d => d.key), ['2026-12-20', '2026-12-19', '2026-12-14', '2026-12-13']);
assert.deepStrictEqual(s.weeks.map(w => w.key), ['2026-12-14', '2026-12-07']);

// history: cheapest hour of the day
const pts = [];
for (let d = 0; d < 3; d++) for (let hr = 0; hr < 24; hr++) pts.push([Date.UTC(2026, 11, 10 + d, hr), hr === 4 ? 800 : 1000, 1000, 1000, 3]);
const hist = P.cleanHistory([...pts, [1, 0, 0, 0, 0], null]);
assert.strictEqual(hist.length, 72);
const ch = P.cheapestHour(hist, t => new Date(t).getUTCHours());
assert.strictEqual(ch.hour, 4); assert.strictEqual(ch.avg, 800); assert(ch.saving > 0);
assert.strictEqual(P.cheapestHour(hist.slice(0, 5)), null);
console.log('planner: all tests passed');

// price watch: cheapest 10% of the last 7 days
const week = Array.from({ length: 100 }, (_, i) => ({ t: i, low: 1000 + i * 10 })); // 1000 .. 1990
let st = P.priceStanding(1090, week);
assert.strictEqual(st.threshold, 1090); assert.strictEqual(st.cheap, true); assert.strictEqual(st.rank, 0.09);
st = P.priceStanding(1100, week); assert.strictEqual(st.cheap, false);
assert.strictEqual(P.priceStanding(900, week).rank, 0);
assert.strictEqual(P.priceStanding(1000, week.slice(0, 5)), null);
console.log('price watch: all tests passed');

// outliers (typos, RMT) stay out of the stats
const spiky = Array.from({ length: 30 }, (_, i) => ({ t: i, low: 4000 + i }));
spiky.push({ t: 99, low: 20000000 }, { t: 98, low: 200 });
const tr = P.trimOutliers(spiky);
assert.strictEqual(tr.dropped.length, 2); assert.strictEqual(tr.kept.length, 30);
assert.strictEqual(P.priceStanding(4010, spiky).low, 4000);
console.log('outliers: all tests passed');

// Odyle advice: buy on the cheaper market, value at the cheaper market, sell where it nets the most.
{
  const P = require('../renderer/planner.js');
  const routes = [{ output: 2, input: 1, inputQty: 1, outputQty: 1, bound: true }, { output: 3, input: 1, inputQty: 1, outputQty: 2 }, { output: 4, input: 9, inputQty: 1, outputQty: 1 }];
  const prices = { 1: { server: 4000, world: 3999 }, 2: { server: 5500, world: 6500 }, 3: { server: 1000, world: null } };
  const [tier] = P.odylePlan(['1'], routes, id => prices[id] || {});
  require('assert').deepStrictEqual(tier.buy, { price: 3999, market: 'world' });
  require('assert').strictEqual(tier.rows.length, 2);
  const [a, b] = tier.rows;
  require('assert').strictEqual(a.output, '2'); require('assert').strictEqual(a.saving, 1501);
  require('assert').strictEqual(a.sellMarket, 'world'); require('assert').strictEqual(Math.round(a.profit), 5200 - 3999); require('assert').strictEqual(a.bound, true);
  require('assert').strictEqual(b.value, 2000); require('assert').strictEqual(Math.round(b.profit), 1800 - 3999);
  console.log('odyle advice: ok');
}

{
  // time to sell: listings that disappear count as gone; a rise of the cheapest price with the same count counts once
  const assert = require('assert');
  const { sellSpeed } = require('../renderer/planner.js');
  const h = 3600000;
  assert.strictEqual(sellSpeed([]), null, 'no data');
  assert.strictEqual(sellSpeed(Array.from({ length: 20 }, (_, i) => ({ t: i * h, low: 100, listings: 5 }))), null, 'under 48 hours');
  const flat = sellSpeed(Array.from({ length: 49 }, (_, i) => ({ t: i * h, low: 100, listings: 5 })));
  assert.strictEqual(flat.gone, 0); assert.strictEqual(flat.wait, null, 'nothing went: no time');
  // 48 hours: the count drops by 2 every 4 hours (refilled in between) and the cheapest price rises once
  const pts = Array.from({ length: 49 }, (_, i) => ({ t: i * h, low: i === 30 ? 120 : 100, listings: i % 4 === 3 ? 3 : 5 }));
  const s = sellSpeed(pts);
  assert.strictEqual(s.hours, 48);
  assert.strictEqual(s.gone, 12 * 2 + 1);
  assert.strictEqual(Math.round(s.wait * 100) / 100, Math.round(48 / 25 * 100) / 100);
  console.log('sell speed: ok');
}
