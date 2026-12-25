// Cost engine: cheapest way to obtain an item = min(buy from market, best recipe).
// Works in the browser (window.CostEngine) and in Node (module.exports) for tests.
(function (root) {
  function createEngine({ recipes, priceOf }) {
    const memo = new Map();

    function itemCost(itemId, stack = new Set()) {
      itemId = String(itemId);
      if (memo.has(itemId)) return memo.get(itemId);
      const buy = priceOf(itemId);
      const result = { itemId, buy: buy == null ? null : buy, craft: null, best: null, bestRecipeId: null, via: null, recipes: {} };
      if (stack.has(itemId)) {
        // cycle (e.g. conversion A->B->A): only the market price counts here
        result.best = result.buy; result.via = result.buy == null ? null : 'buy';
        return result;
      }
      stack.add(itemId);
      for (const r of recipes[itemId] || []) {
        const rc = recipeCost(r, stack);
        result.recipes[r.id] = rc;
        if (rc.perUnit != null && (result.craft == null || rc.perUnit < result.craft)) {
          result.craft = rc.perUnit; result.bestRecipeId = r.id;
        }
      }
      stack.delete(itemId);
      if (result.buy != null && (result.craft == null || result.buy <= result.craft)) { result.best = result.buy; result.via = 'buy'; }
      else if (result.craft != null) { result.best = result.craft; result.via = 'craft'; }
      memo.set(itemId, result);
      return result;
    }

    function recipeCost(r, stack = new Set()) {
      let total = Number(r.fee) || 0;
      const missing = [];
      const parts = [];
      for (const ing of r.ingredients || []) {
        const c = itemCost(ing.itemId, stack);
        const qty = Number(ing.qty) || 0;
        if (c.best == null) { missing.push(String(ing.itemId)); parts.push({ itemId: String(ing.itemId), qty, unit: null, sum: null }); continue; }
        total += c.best * qty;
        parts.push({ itemId: String(ing.itemId), qty, unit: c.best, sum: c.best * qty });
      }
      const out = Math.max(1, Number(r.outputQty) || 1);
      // attempts: expected tries per success (equipment crafts can fail and lose every material)
      const k = Math.max(1, Number(r.attempts) || 1);
      return { total: missing.length ? null : total * k, perUnit: missing.length ? null : total * k / out, partial: total * k, missing, parts,
        attempts: k, oneTry: missing.length ? null : total / out };
    }

    return { itemCost, recipeCost, reset: () => memo.clear() };
  }

  // Buyers on this server can also buy the cheaper World listing.
  function saleOptions(server, world) {
    const localExcluded = server != null && world != null && world < server;
    const sNet = server == null || localExcluded ? null : server * 0.90;
    const wNet = world == null ? null : world * 0.80;
    let best = null;
    if (wNet != null && (sNet == null || wNet > sNet)) {
      best = { where: 'world', price: world, net: wNet };
    } else if (sNet != null) {
      best = { where: 'server', price: server, net: sNet };
    }
    return { best, sNet, wNet, localExcluded };
  }

  // First integer listing above the break-even price. Taxes are applied per unit.
  function minimumPrices(cost) {
    if(!Number.isFinite(cost) || cost<0) return null;
    const first = keep => {
      const threshold = cost*10/keep;
      const nearest = Math.round(threshold);
      const exact = Math.abs(threshold-nearest)<=Number.EPSILON*Math.max(1,threshold)*4;
      return (exact?nearest:Math.floor(threshold))+1;
    };
    return {local:first(9),world:first(8)};
  }
  function resale(local, world) {
    if (![local,world].every(p=>Number.isFinite(p) && p>0)) return null;
    const net = saleOptions(local,world).wNet;
    const profit = net-local;
    if (profit<=0) return null;
    return {local, world, tax:world-net, net, profit, percent:100*profit/local};
  }

  function tradeEstimate(local, world, paid, quantity=1) {
    const cost = paid ?? local;
    const {sNet,wNet,localExcluded}=saleOptions(local,world);
    const profit = wNet==null || cost==null ? null : wNet-cost;
    return {
      cost, net:wNet, tax:wNet==null?null:world-wNet, profit, localExcluded,
      localProfit:sNet==null || cost==null ? null : sNet-cost,
      percent:profit==null || !(cost>0) ? null : profit*100/cost,
      totalCost:cost==null?null:cost*quantity,
      totalProfit:profit==null?null:profit*quantity
    };
  }
  const api = { createEngine, saleOptions, resale, minimumPrices, tradeEstimate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CostEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
