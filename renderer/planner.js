// Pure helpers for the shopping list, batch crafting, price alerts, the profit log and price history.
// Works in the browser (window.Planner) and in Node (module.exports) for tests.
(function (root) {
  const TAX = { server: 0.10, world: 0.20 };

  // Expands craft targets into what to buy and what to craft.
  // engine: CostEngine engine; recipesOf(id) -> recipes; info(id) -> { unit, where, listings, median }
  // deep: also craft sub-materials when that is cheaper than buying them (the engine's cheapest path).
  function planShopping({ targets, engine, recipesOf, info, deep = true }) {
    const demand = new Map();   // itemId -> units needed
    const craftPick = new Map(); // itemId -> recipe chosen for crafting
    const add = (id, qty) => demand.set(id, (demand.get(id) || 0) + qty);
    const recipeById = (id, rid) => (recipesOf(id) || []).find(r => r.id === rid);

    // Decide once per item whether it is crafted, and with which recipe.
    function choose(id, isTarget) {
      if (craftPick.has(id)) return craftPick.get(id);
      const c = engine.itemCost(id);
      let r = null;
      if (isTarget) {
        // A target is crafted even when buying it is cheaper: that is what the user plans to do.
        const list = (recipesOf(id) || []).filter(x => (x.ingredients || []).length);
        r = recipeById(id, c.bestRecipeId) || list[0] || null;
      } else if (deep && c.via === 'craft') r = recipeById(id, c.bestRecipeId);
      craftPick.set(id, r);
      return r;
    }

    // Parents before children, so an item's total demand is known before it is expanded.
    const order = [], seen = new Set(), onPath = new Set();
    function visit(id, isTarget) {
      if (seen.has(id) || onPath.has(id)) return;
      onPath.add(id);
      const r = choose(id, isTarget);
      if (r) for (const g of r.ingredients || []) visit(String(g.itemId), false);
      onPath.delete(id); seen.add(id); order.push(id);
    }
    for (const t of targets) choose(String(t.itemId), true);
    for (const t of targets) { const id = String(t.itemId); add(id, Math.max(0, Number(t.qty) || 0)); visit(id, true); }
    order.reverse();

    const crafts = [], buys = [];
    let fees = 0;
    for (const id of order) {
      const need = demand.get(id) || 0;
      if (!need) continue;
      const r = craftPick.get(id);
      if (r) {
        const out = Math.max(1, Number(r.outputQty) || 1);
        const runs = Math.ceil(need / out);
        const fee = (Number(r.fee) || 0) * runs;
        fees += fee;
        crafts.push({ itemId: id, recipeId: r.id, recipe: r, runs, made: runs * out, need, fee });
        for (const g of r.ingredients || []) add(String(g.itemId), (Number(g.qty) || 0) * runs);
      }
    }
    for (const id of order) {
      if (craftPick.get(id)) continue;
      const qty = demand.get(id) || 0;
      if (!qty) continue;
      const x = info(id) || {};
      const unit = x.unit == null ? null : x.unit;
      const depth = depthEstimate(qty, unit, x.listings, x.median);
      buys.push({ itemId: id, qty, unit, where: x.where || null, total: unit == null ? null : unit * qty, listings: x.listings ?? null, ...depth });
    }
    const missing = buys.filter(b => b.unit == null).map(b => b.itemId);
    const sum = (k) => buys.reduce((s, b) => s + (b[k] || 0), 0);
    return {
      crafts, buys, fees, missing,
      total: missing.length ? null : sum('total') + fees,
      partial: sum('total') + fees,
      estimate: missing.length ? null : sum('estimate') + fees,
      thin: buys.filter(b => b.thin).map(b => b.itemId)
    };
  }

  // Listing count is not stock, but when you need more units than there are listings the
  // cheapest price rarely lasts. The excess is priced at the 7 day median (never below the current price).
  function depthEstimate(qty, unit, listings, median) {
    if (unit == null) return { thin: false, estimate: null };
    if (listings == null || qty <= listings) return { thin: false, estimate: unit * qty };
    const later = Math.max(unit, Number(median) > 0 ? Number(median) : unit);
    return { thin: true, estimate: unit * listings + later * (qty - listings), laterUnit: later };
  }

  // Alerts: { id, itemId, market: 'server'|'world'|'any', op: 'below'|'above', price, triggered }
  // priceAt(itemId, market) -> current price or null. Returns the alerts that just fired and the updated list;
  // an alert re-arms once the condition is no longer true.
  function checkAlerts(alerts, priceAt) {
    const fired = [];
    const next = (alerts || []).map(a => {
      const current = alertPrice(a, priceAt);
      const hit = current != null && (a.op === 'above' ? current >= a.price : current <= a.price);
      if (hit && !a.triggered) fired.push({ ...a, current });
      return hit === !!a.triggered ? a : { ...a, triggered: hit, ...(hit ? { firedAt: new Date().toISOString(), firedPrice: current } : {}) };
    });
    return { fired, alerts: next };
  }
  function alertPrice(a, priceAt) {
    if (a.market === 'server' || a.market === 'world') return priceAt(a.itemId, a.market);
    const s = priceAt(a.itemId, 'server'), w = priceAt(a.itemId, 'world');
    if (s == null) return w;
    if (w == null) return s;
    return a.op === 'above' ? Math.max(s, w) : Math.min(s, w);
  }

  // Profit log entries: { id, at (ISO), itemId, kind: 'buy'|'sell', market: 'server'|'world'|'npc'|'other', qty, unit }
  function entryValue(e) {
    const gross = (Number(e.qty) || 0) * (Number(e.unit) || 0);
    if (e.kind === 'sell') return gross * (1 - (TAX[e.market] || 0));
    return -gross;
  }
  function dayKey(date) {
    const d = new Date(date);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function weekStart(date) {
    const d = new Date(date); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
    return dayKey(d);
  }
  function summarizeLedger(entries, now = new Date()) {
    const empty = () => ({ spent: 0, earned: 0, net: 0, count: 0 });
    const addTo = (b, e) => { const v = entryValue(e); if (v < 0) b.spent -= v; else b.earned += v; b.net += v; b.count++; };
    const today = empty(), week = empty(), all = empty();
    const days = new Map(), weeks = new Map();
    const todayKey = dayKey(now), thisWeek = weekStart(now);
    for (const e of entries || []) {
      addTo(all, e);
      const dk = dayKey(e.at), wk = weekStart(e.at);
      if (dk === todayKey) addTo(today, e);
      if (wk === thisWeek) addTo(week, e);
      if (!days.has(dk)) days.set(dk, { key: dk, ...empty() });
      if (!weeks.has(wk)) weeks.set(wk, { key: wk, ...empty() });
      addTo(days.get(dk), e); addTo(weeks.get(wk), e);
    }
    const desc = (m) => [...m.values()].sort((a, b) => b.key.localeCompare(a.key));
    return { today, week, all, days: desc(days), weeks: desc(weeks) };
  }

  // Questlog history points: [timestamp, low, high, average, listings].
  function cleanHistory(points) {
    return (points || []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && p[1] > 0)
      .map(p => ({ t: p[0], low: p[1], high: p[2] > 0 ? p[2] : p[1], avg: p[3] > 0 ? p[3] : p[1], listings: p[4] ?? null }))
      .sort((a, b) => a.t - b.t);
  }
  // One listing at 20,000,000 (or 200) next to a 4,000 price is a typo or RMT, not the market.
  // Points more than OUTLIER_RATIO away from the median are left out of stats and the chart scale.
  const OUTLIER_RATIO = 3;
  function trimOutliers(points) {
    const lows = points.map(p => p.low).sort((a, b) => a - b);
    if (lows.length < 5) return { kept: points, dropped: [] };
    const m = lows[Math.floor(lows.length / 2)];
    const kept = [], dropped = [];
    for (const p of points) (p.low > m * OUTLIER_RATIO || p.low < m / OUTLIER_RATIO ? dropped : kept).push(p);
    return { kept, dropped };
  }
  // Average cheapest price per hour of the day (local time); the cheapest hour needs at least 2 samples.
  function cheapestHour(points, hourOf = t => new Date(t).getHours()) {
    const buckets = Array.from({ length: 24 }, () => ({ sum: 0, n: 0 }));
    for (const p of trimOutliers(points).kept) { const b = buckets[hourOf(p.t)]; b.sum += p.low; b.n++; }
    const avgs = buckets.map((b, hour) => ({ hour, avg: b.n ? b.sum / b.n : null, n: b.n }));
    const usable = avgs.filter(x => x.n >= 2);
    if (usable.length < 6) return null;
    const best = usable.reduce((a, b) => (b.avg < a.avg ? b : a));
    const worst = usable.reduce((a, b) => (b.avg > a.avg ? b : a));
    const overall = usable.reduce((s, x) => s + x.avg, 0) / usable.length;
    return { hour: best.hour, avg: best.avg, worstHour: worst.hour, worstAvg: worst.avg, overall, saving: overall - best.avg };
  }

  // Price watch: where the current price sits among the last 7 days of hourly cheapest listings.
  // cheapShare 0.1 means: alert when the price is within the cheapest 10% of those hours.
  function priceStanding(current, points, cheapShare = 0.1) {
    const lows = trimOutliers((points || []).filter(p => p.low > 0)).kept.map(p => p.low).sort((a, b) => a - b);
    if (!(current > 0) || lows.length < 12) return null;
    const at = q => lows[Math.min(lows.length - 1, Math.max(0, Math.ceil(q * lows.length) - 1))];
    const threshold = at(cheapShare);
    const cheaper = lows.filter(v => v < current).length;
    return { current, low: lows[0], high: lows[lows.length - 1], median: at(0.5), avg: lows.reduce((x, y) => x + y, 0) / lows.length,
      threshold, samples: lows.length, rank: cheaper / lows.length, cheap: current <= threshold };
  }

  // Odyle advice: for each Odyle tier, what its morphs make and what buying Odyle, morphing and
  // selling would earn. prices(id) -> { server, world } listing prices (null when not listed).
  function odylePlan(tiers, routes, prices) {
    const best = (p) => {
      const list = [['server', p && p.server], ['world', p && p.world]].filter(([, v]) => v > 0);
      return list.length ? list.reduce((a, b) => (b[1] < a[1] ? b : a)) : null;
    };
    // bound results cannot be sold, so they are ranked by what they save over buying
    const rank = r => (r.bound ? r.saving : r.profit) ?? -Infinity;
    return tiers.map(id => {
      const buy = best(prices(id));
      const rows = routes.filter(r => String(r.input) === String(id)).map(r => {
        const out = prices(r.output) || {};
        const cost = buy ? buy[1] * r.inputQty : null;
        const cheapest = best(out);
        // where the made items bring the most after tax
        const sales = [['server', out.server > 0 ? out.server * (1 - TAX.server) : null], ['world', out.world > 0 ? out.world * (1 - TAX.world) : null]]
          .filter(([, v]) => v != null);
        const sell = sales.length ? sales.reduce((a, b) => (b[1] > a[1] ? b : a)) : null;
        const sellNet = sell ? sell[1] * r.outputQty : null;
        return { route: r, output: String(r.output), cost,
          value: cheapest ? cheapest[1] * r.outputQty : null, valueMarket: cheapest && cheapest[0],
          saving: cheapest && cost != null ? cheapest[1] * r.outputQty - cost : null,
          sellNet, sellMarket: sell && sell[0], profit: sellNet != null && cost != null ? sellNet - cost : null,
          bound: !!r.bound };
      }).sort((a, b) => rank(b) - rank(a));
      return { id: String(id), buy: buy && { price: buy[1], market: buy[0] }, rows };
    });
  }

  // Estimated time to sell one item listed at the cheapest price, from 7 days of hourly points
  // ({ t, low, listings }). The game publishes no sales, so every listing that disappears counts as gone
  // (sold, cancelled or expired): each hourly drop in the listing count, and a rise of the cheapest price
  // while the count did not grow (the cheapest one went). Hours / gone listings is the wait for the next buyer.
  // Returns null without enough data (under 48 hours with a listing count).
  const SELL_MIN_HOURS = 48;
  function sellSpeed(points) {
    const pts = (points || []).filter(p => Number.isFinite(p.t) && Number.isFinite(p.listings) && p.listings >= 0).sort((a, b) => a.t - b.t);
    if (pts.length < SELL_MIN_HOURS) return null;
    const hours = (pts[pts.length - 1].t - pts[0].t) / 3600000;
    if (!(hours >= SELL_MIN_HOURS - 1)) return null;
    let gone = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (b.listings < a.listings) gone += a.listings - b.listings;
      else if (b.listings === a.listings && a.low > 0 && b.low > a.low * 1.001) gone += 1;
    }
    return { hours: Math.round(hours), gone, perDay: gone * 24 / hours, wait: gone > 0 ? hours / gone : null };
  }

  const api = { sellSpeed, odylePlan, TAX, priceStanding, trimOutliers, planShopping, depthEstimate, checkAlerts, alertPrice, entryValue, summarizeLedger, dayKey, weekStart, cleanHistory, cheapestHour };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Planner = api;
})(typeof window !== 'undefined' ? window : globalThis);
