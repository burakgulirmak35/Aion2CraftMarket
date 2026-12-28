'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const CostEngine = require('../renderer/cost');
const { createPricing } = require('../renderer/domain/pricing');
const { indexMorphs, recipeAttempts, buildEngineRecipes } = require('../renderer/domain/recipes');
const { createProfitCalculator } = require('../renderer/domain/profit');

test('manual Local prices override fetched listings and legacy manual World prices stay ignored', () => {
  const state = {
    store: {
      settings: { region: 'EU', serverId: 1, priceSource: 'questlog' },
      manualPrices: { 'EU-1': { 123: 90 } },
      manualWorldPrices: { 'EU-1': { 123: 1 } }
    },
    market: new Map([['123', { ok: true, price: 80, worldPrice: 70 }]])
  };
  const pricing = createPricing(state, CostEngine);
  assert.equal(pricing.serverPrice(123), 90);
  assert.equal(pricing.worldPrice(123), 70);
  assert.equal(pricing.buyWhere(123), 'world');
  state.store.settings.priceSource = 'manual';
  assert.equal(pricing.worldPrice(123), null);
  assert.equal(pricing.priceOf(123), 90);
});

test('morph quantities, gear attempts and per-unit profit use upstream cost semantics', () => {
  const id = '123456789';
  const craft = { id: 'gear', type: 'craft', fee: 20, outputQty: 2, ingredients: [{ itemId: 'a', qty: 2 }] };
  const recipes = { [id]: [craft] };
  const morphs = indexMorphs([{ output: id, input: 'b', inputQty: 3, outputQty: 2, bound: true }]);
  const settings = { region: 'EU', serverId: 1, priceSource: 'manual' };
  const state = {
    store: { settings, recipes, manualPrices: { 'EU-1': { [id]: 1000, a: 30, b: 1000 } } },
    market: new Map()
  };
  const engineRecipes = () => buildEngineRecipes(recipes, morphs, recipeAttempts(settings), key => key === id);
  const [gear, morph] = engineRecipes()[id];
  assert.equal(gear.attempts, 5);
  assert.equal(craft.attempts, undefined);
  assert.deepEqual(morph.ingredients, [{ itemId: 'b', qty: 3 }]);
  assert.equal(morph.outputQty, 2);
  assert.equal(morph.bound, true);
  const pricing = createPricing(state, CostEngine);
  const calculator = createProfitCalculator({
    state, pricing, recipesOf: key => recipes[key] || [], isGatherable: () => false,
    engineRecipes, rmtRisk: () => null, costEngine: CostEngine
  });
  const [row] = calculator.computeProfitRows();
  assert.equal(row.unitBuy, 40);
  // The profit row evaluates the original recipe. The engine's gear variant carries attempts.
  assert.equal(row.unitBest, 40);
  assert.equal(row.profit, 860);
  assert.equal(row.profitBest, 860);
});
