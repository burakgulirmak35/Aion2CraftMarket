const fs = require('fs');

function exportData(store, filePath) {
  const { items, recipes, sources } = store;
  fs.writeFileSync(filePath, JSON.stringify({ format: 'aion2-craft-market', version: 1, items, recipes, sources }, null, 2));
}

function importData(store, filePath) {
  const d = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  store.items = { ...store.items, ...(d.items || {}) };
  store.recipes = { ...store.recipes, ...(d.recipes || {}) };
  store.sources = { ...store.sources, ...(d.sources || {}) };
}

module.exports = { exportData, importData };
