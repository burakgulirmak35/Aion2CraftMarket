const assert = require('assert');
const { createEngine } = require('../renderer/cost.js');
// Made-up test data, not real game recipes.
const recipes = {
  P: [ { id: 'r1', outputQty: 2, fee: 100, ingredients: [{ itemId: 'A', qty: 2 }, { itemId: 'B', qty: 1 }] },
       { id: 'r2', outputQty: 1, ingredients: [{ itemId: 'C', qty: 3 }] } ],
  B: [ { id: 'rb', outputQty: 1, ingredients: [{ itemId: 'A', qty: 1 }] } ],
  X: [ { id: 'rx', ingredients: [{ itemId: 'Y', qty: 1 }] } ],
  Y: [ { id: 'ry', ingredients: [{ itemId: 'X', qty: 1 }] } ]
};
const prices = { P: 1000, A: 100, B: 500, C: 400, Y: 50 };
const e = createEngine({ recipes, priceOf: id => prices[id] ?? null });
const p = e.itemCost('P');
// B: buy 500 vs craft 100 -> 100. r1 = (100 + 2*100 + 100)/2 = 200; r2 = 1200. buy 1000 -> craft 200 via r1
assert.strictEqual(e.itemCost('B').best, 100);
assert.strictEqual(p.recipes.r1.perUnit, 200);
assert.strictEqual(p.recipes.r2.perUnit, 1200);
assert.strictEqual(p.best, 200); assert.strictEqual(p.via, 'craft'); assert.strictEqual(p.bestRecipeId, 'r1');
// cycle safe: X has no price, Y=50 -> X craft 50
assert.strictEqual(e.itemCost('X').best, 50);
// missing price
const e2 = createEngine({ recipes, priceOf: id => ({ A: 1 })[id] ?? null });
assert.strictEqual(e2.itemCost('P').recipes.r2.perUnit, null);
assert.deepStrictEqual(e2.itemCost('P').recipes.r2.missing, ['C']);
console.log('cost engine: all tests passed');
