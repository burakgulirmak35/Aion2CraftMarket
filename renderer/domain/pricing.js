'use strict';

function createPricing(state, costEngine) {
  function serverKey() { const { region, serverId } = state.store.settings; return region + '-' + serverId; }
  function useQuest() { return state.store.settings.priceSource === 'questlog'; }

  function manualPrice(id) {
    const m = state.store.manualPrices[serverKey()] || {};
    const v = m[String(id)];
    return v == null || v === '' ? null : Number(v);
  }
  function marketPrice(id) {
    const r = state.market.get(String(id));
    return r && r.ok && r.price != null ? r.price : null;
  }

  function serverPrice(id) {
    const m = manualPrice(id);
    if (m != null) return m;
    return useQuest() ? marketPrice(id) : null;
  }
  // Lowest and highest Local price of the last 24 hours (hourly cheapest listing, Aion2.exchange).
  function range24h(id) {
    if (!useQuest()) return null;
    return state.store.priceRanges?.[serverKey()]?.ranges?.[String(id)] || null;
  }
  function listingsOf(id) {
    const mk = state.market.get(String(id));
    return mk && mk.ok && mk.listings != null ? mk.listings : null;
  }

  // World prices always come from Questlog; prices typed in by hand in older versions are ignored.
  function manualWorldPrice() { return null; }
  function marketWorldPrice(id) {
    const r = state.market.get(String(id));
    return r && r.ok && r.worldPrice != null ? r.worldPrice : null;
  }
  function worldPrice(id) {
    const m = manualWorldPrice(id);
    if (m != null) return m;
    return useQuest() ? marketWorldPrice(id) : null;
  }
  // Buying: cheapest of server and World Market
  function priceOf(id) {
    const a = serverPrice(id), b = worldPrice(id);
    if (a == null) return b;
    return b == null ? a : Math.min(a, b);
  }
  function buyWhere(id) {
    const a = serverPrice(id), b = worldPrice(id);
    if (a == null && b == null) return null;
    if (a == null) return 'world';
    if (b == null) return 'server';
    return b < a ? 'world' : 'server';
  }
  function bestSell(id) {
    return costEngine.saleOptions(serverPrice(id), worldPrice(id)).best;
  }

  return { serverKey, useQuest, manualPrice, marketPrice, serverPrice, range24h, listingsOf, manualWorldPrice, marketWorldPrice, worldPrice, priceOf, buyWhere, bestSell };
}

if (typeof module !== 'undefined') module.exports = { createPricing };
