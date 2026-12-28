const fs = require('fs');
const path = require('path');

const SETTINGS_VERSION = 5;
const DEFAULT_STORE = {
  version: 1,
  settings: {
    locale: 'en-US',
    region: 'EU',
    serverId: 1316, // EU Bakarma (Elyos)
    priceSource: 'questlog',
    priceCacheMinutes: 10,
    autoRefresh: true, // refresh prices every 5 minutes and show suggestions

    salesTaxPct: 10,
    worldTaxPct: 20
  },
  items: {},        // id -> { id, name, image, grade, category, tradable }
  recipes: {},      // itemId -> [ { id, type, name, outputQty, fee, ingredients:[{itemId, qty}] } ]
  sources: {},      // itemId -> [ "Drop: ...", "NPC: ..." ]
  manualPrices: {}, // serverKey -> { itemId: price }
  manualWorldPrices: {}, // serverKey -> { itemId: World Market price }
  favorites: []
};

function storePath(userData) { return path.join(userData, 'aion2-data.json'); }

function loadStore(userData) {
  let st;
  try {
    const raw = JSON.parse(fs.readFileSync(storePath(userData), 'utf8'));
    st = { ...DEFAULT_STORE, ...raw, settings: { ...DEFAULT_STORE.settings, ...(raw.settings || {}) } };
  } catch {
    st = JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
  if ((st.settingsVersion || 1) < 2) {
    // v0.1 used NA server ids for every region; move to EU Bakarma (Elyos)
    st.settings.region = 'EU'; st.settings.serverId = 1316;
  }
  if ((st.settingsVersion || 1) < 3 && Number(st.settings.salesTaxPct) === 15) {
    // server market tax is 10% (World Market 20%)
    st.settings.salesTaxPct = 10;
  }
  if (st.settings.priceSource !== 'manual') st.settings.priceSource = 'questlog';
  if ((st.settingsVersion || 1) < 5 && st.settings.exchangeCacheMinutes)
    st.settings.priceCacheMinutes = st.settings.exchangeCacheMinutes;
  st.settingsVersion = SETTINGS_VERSION;
  return st;
}

function saveStore(userData, store) {
  const file = storePath(userData);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function patchStore(store, patch) {
  // patch: { settings?, items?, recipes?, sources?, manualPrices?, favorites? } - shallow merge per top-level key
  for (const [k, v] of Object.entries(patch || {})) {
    if (k === 'settings') store.settings = { ...store.settings, ...v };
    else store[k] = v;
  }
}

module.exports = { loadStore, saveStore, patchStore };
