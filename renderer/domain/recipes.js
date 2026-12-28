'use strict';

function indexMorphs(routes) {
  const morphs = new Map();
  for (const r of routes || []) {
    const route = { output: String(r.output), input: String(r.input), inputQty: Math.max(1, Number(r.inputQty) || 1),
      outputQty: Math.max(1, Number(r.outputQty) || 1), level: r.level || null, bound: !!r.bound };
    if (!morphs.has(route.output)) morphs.set(route.output, []);
    morphs.get(route.output).push(route);
  }
  return morphs;
}

const GEAR_SUCCESS_DEFAULT = 20;
function recipeSuccessRate(settings) {
  const v = Number(settings.gearCraftSuccess);
  return v > 0 && v <= 100 ? v : GEAR_SUCCESS_DEFAULT;
}
function recipeAttempts(settings) { return 100 / recipeSuccessRate(settings); }
function withAttempts(recipes, k, isEquipment) {
  if (k === 1) return recipes;
  const all = {};
  for (const [id, list] of Object.entries(recipes)) {
    const gear = /^\d{9}$/.test(id) && isEquipment(id);
    all[id] = gear ? list.map(r => r.type === 'craft' ? { ...r, attempts: k } : r) : list;
  }
  return all;
}
function buildEngineRecipes(recipes, morphs, attempts, isEquipment) {
  if (!morphs.size) return withAttempts(recipes, attempts, isEquipment);
  const all = withAttempts(recipes, attempts, isEquipment);
  for (const [id, routes] of morphs) {
    all[id] = [...(all[id] || []), ...routes.map(r => ({ id: 'morph:' + r.input, type: 'convert', name: 'Substance Morph', morph: true,
      outputQty: r.outputQty, bound: !!r.bound, fee: 0, ingredients: [{ itemId: r.input, qty: r.inputQty }] }))];
  }
  return all;
}
if (typeof module !== 'undefined') module.exports = { indexMorphs, recipeSuccessRate, recipeAttempts, buildEngineRecipes };
