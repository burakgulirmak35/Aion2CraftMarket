const fs = require('fs');

// Bundled recipe/source data (generated from aion2hub.com pages of the Global client).
function applySeed(st, seedPath) {
  let seed;
  try { seed = JSON.parse(fs.readFileSync(seedPath, 'utf8')); }
  catch { return false; }
  if (st.seedVersion === seed.version) return false;
  for (const [id, it] of Object.entries(seed.items || {})) {
    const cur = st.items[id] || {};
    st.items[id] = { id: Number(id), ...it, ...cur, name: cur.name || it.name, grade: cur.grade || it.grade };
  }
  for (const [id, list] of Object.entries(seed.recipes || {})) {
    const mine = (st.recipes[id] || []).filter(r => r.origin !== 'aion2hub');
    st.recipes[id] = [...list.map(r => ({ ...r, origin: 'aion2hub' })), ...mine];
  }
  for (const [id, list] of Object.entries(seed.sources || {})) {
    const mine = (st.sources[id] || []).filter(x => x.origin !== 'aion2hub');
    st.sources[id] = [...list.map(x => ({ ...x, origin: 'aion2hub' })), ...mine];
  }
  st.seedVersion = seed.version;
  st.seedInfo = { version: seed.version, generatedAt: seed.generatedAt, source: seed.source, recipeItems: Object.keys(seed.recipes || {}).length };
  return true;
}

module.exports = { applySeed };
