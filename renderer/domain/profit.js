'use strict';

function createProfitCalculator({ state, pricing, recipesOf, isGatherable, engineRecipes, rmtRisk, costEngine }) {
  const { priceOf, buyWhere, serverPrice, worldPrice, manualWorldPrice, listingsOf } = pricing;

  function npcPrice(id) {
    const fees = recipesOf(id).filter(r => r.type === 'npc' && !(r.ingredients || []).length).map(r => Number(r.fee)).filter(n => n > 0);
    return fees.length ? Math.min(...fees) : null;
  }
  // price used when buying a material: manual > market > NPC merchant > (optional) gathered for free
  function profitPriceOf(id) {
    const p = priceOf(id);
    if (p != null) return p;
    if (state.store.settings.gatherFree && isGatherable(id)) return 0;
    return null;
  }
  function buyPrice(id) {
    const p = profitPriceOf(id), n = npcPrice(id);
    if (p == null) return n;
    return n == null ? p : Math.min(p, n);
  }
  function buySource(id) {
    const p = profitPriceOf(id), n = npcPrice(id);
    if (n != null && (p == null || n <= p)) return 'npc';
    if (p == null) return null;
    return priceOf(id) == null ? 'gather' : buyWhere(id);
  }
  function computeProfitRows() {
    const engine = costEngine.createEngine({ recipes: engineRecipes(), priceOf: profitPriceOf });
    const rows = [];
    // Every craftable item: consumables, materials and gear.
    for (const id of Object.keys(state.store.recipes)) {
      const crafts = recipesOf(id).filter(r => r.type !== 'npc' && (r.ingredients || []).length);
      if (!crafts.length) continue;
      const sp = serverPrice(id), wp = worldPrice(id);
      const { best: bs, sNet, wNet, localExcluded } = costEngine.saleOptions(sp,wp);
      const sell = bs ? bs.price : null;
      const mk = state.market.get(String(id));
      for (const r of crafts) {
        const out = Math.max(1, Number(r.outputQty) || 1);
        let buyCost = Number(r.fee) || 0; const missing = []; const from = { server: 0, world: 0, npc: 0, gather: 0 };
        for (const g of r.ingredients || []) {
          const p = buyPrice(g.itemId);
          if (p == null) missing.push(g.itemId); else { buyCost += p * (Number(g.qty) || 0); const w = buySource(g.itemId); if (w) from[w]++; }
        }
        const rc = engine.recipeCost(r);
        const net = bs ? bs.net : null;
        const unitBuy = missing.length ? null : buyCost / out;
        const unitBest = rc.perUnit;

        rows.push({ id, recipe: r, sell, sellWhere: bs ? bs.where : null, from, rmt: bs ? rmtRisk(id, mk, bs.where, engine) : null,
          sPrice: sp, sNet, wPrice: wp, wNet, localExcluded, wManual: manualWorldPrice(id) != null, listings: bs?.where==='world' ? (mk?.worldListings ?? null) : listingsOf(id), net,
          unitBuy, missing, unitBest,
          profit: net != null && unitBuy != null ? net - unitBuy : null,
          profitBest: net != null && unitBest != null ? net - unitBest : null });
      }
    }
    return rows;
  }

  return { npcPrice, profitPriceOf, buyPrice, buySource, computeProfitRows };
}

if (typeof module !== 'undefined') module.exports = { createProfitCalculator };
