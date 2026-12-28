const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const test = require('node:test');

const entry = require.resolve('../main.js');
const appRequire = createRequire(entry);
const seed = require('../data/seed.json');

function profile(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aion2-storage-test-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'aion2-data.json');
  return { folder, file, read: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
}

function boot(folder) {
  const handlers = new Map();
  const dialog = {};
  let ready;
  class BrowserWindow {
    webContents = { once() {} };
    loadFile() {}
    on() {}
  }
  class Tray {
    on() {}
    setContextMenu() {}
    setToolTip() {}
  }
  const electron = {
    app: {
      on() {},
      whenReady: () => ({ then: callback => { ready = callback; } }),
      getPath: key => {
        assert.equal(key, 'userData');
        return folder;
      }
    },
    BrowserWindow, Tray, dialog,
    Menu: { buildFromTemplate: template => template },
    nativeImage: { createFromPath() {} },
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) }
  };
  vm.runInNewContext(fs.readFileSync(entry, 'utf8'), {
    require: id => id === 'electron' ? electron : appRequire(id),
    __dirname: path.dirname(entry),
    console
  }, { filename: entry });
  ready();
  return { dialog, invoke: (channel, payload) => handlers.get(channel)(null, payload) };
}

test('startup migrates a legacy profile and merges seed data once', t => {
  const { folder, file, read } = profile(t);
  const id = Object.keys(seed.recipes).find(key => seed.sources[key]?.length);
  assert.ok(id);
  const recipe = { id: 'my-recipe', outputQty: 2 };
  const source = { name: 'my-source' };
  fs.writeFileSync(file, JSON.stringify({
    settingsVersion: 1,
    seedVersion: 'old',
    settings: {
      region: 'NA', serverId: 1, salesTaxPct: 15, priceSource: 'manual',
      exchangeCacheMinutes: 23, custom: true
    },
    items: { [id]: { name: 'My item' } },
    recipes: { [id]: [{ origin: 'aion2hub', id: 'obsolete' }, recipe] },
    sources: { [id]: [{ origin: 'aion2hub', name: 'obsolete' }, source] },
    favorites: [id],
    manualPrices: { custom: { [id]: 5 } },
    manualWorldPrices: { custom: { [id]: 8 } },
    unknown: { keep: true }
  }));

  boot(folder);
  const data = read();
  const { settings } = data;
  assert.equal(data.settingsVersion, 5);
  assert.deepEqual(
    [settings.region, settings.serverId, settings.salesTaxPct, settings.priceCacheMinutes],
    ['EU', 1316, 10, 23]
  );
  assert.equal(settings.priceSource, 'manual');
  assert.equal(settings.custom, true);
  assert.deepEqual(data.unknown, { keep: true });
  assert.deepEqual(data.favorites, [id]);
  assert.equal(data.manualPrices.custom[id], 5);
  assert.equal(data.manualWorldPrices.custom[id], 8);
  assert.equal(data.items[id].name, 'My item');
  assert.equal(data.seedVersion, seed.version);
  assert.deepEqual(data.recipes[id], [...seed.recipes[id].map(row => ({ ...row, origin: 'aion2hub' })), recipe]);
  assert.deepEqual(data.sources[id], [...seed.sources[id].map(row => ({ ...row, origin: 'aion2hub' })), source]);
  assert.equal(fs.existsSync(file + '.tmp'), false);

  boot(folder);
  assert.deepEqual(read(), data);
});

for (const malformed of [false, true]) {
  test('startup seeds a ' + (malformed ? 'malformed' : 'missing') + ' profile', t => {
    const { folder, file, read } = profile(t);
    if (malformed) fs.writeFileSync(file, '{');

    boot(folder);
    const data = read();
    assert.equal(data.settingsVersion, 5);
    assert.equal(data.settings.serverId, 1316);
    assert.equal(data.seedVersion, seed.version);
    assert.deepEqual(data.favorites, []);
    assert.equal(fs.existsSync(file + '.tmp'), false);
  });
}

test('store patch writes a complete temp file before replacing the profile', t => {
  const { folder, file, read } = profile(t);
  const { invoke } = boot(folder);
  const rename = fs.renameSync;
  const observed = t.mock.method(fs, 'renameSync', (from, to) => {
    assert.equal(from, file + '.tmp');
    assert.equal(to, file);
    assert.equal(read().settings.priceCacheMinutes, 10);
    assert.equal(JSON.parse(fs.readFileSync(from, 'utf8')).settings.priceCacheMinutes, 23);
    rename(from, to);
  });

  const patched = invoke('store:patch', { settings: { priceCacheMinutes: 23 }, favorites: ['123'] });
  assert.equal(patched.settings.priceCacheMinutes, 23);
  assert.equal(observed.mock.callCount(), 1);
  assert.equal(read().settings.priceCacheMinutes, 23);
  assert.deepEqual(read().favorites, ['123']);
  assert.equal(fs.existsSync(file + '.tmp'), false);
});

test('transfer handlers preserve cancellation, export and import contracts', async t => {
  const { folder, file, read } = profile(t);
  const { dialog, invoke } = boot(folder);
  const transfer = path.join(folder, 'transfer.json');
  invoke('store:patch', { favorites: ['123'] });

  dialog.showSaveDialog = async () => ({ canceled: true });
  dialog.showOpenDialog = async () => ({ canceled: true });
  assert.equal(await invoke('data:export'), false);
  assert.equal(await invoke('data:import'), null);

  dialog.showSaveDialog = async () => ({ filePath: transfer });
  assert.equal(await invoke('data:export'), transfer);
  const { items, recipes, sources } = read();
  assert.deepEqual(JSON.parse(fs.readFileSync(transfer, 'utf8')), {
    format: 'aion2-craft-market', version: 1, items, recipes, sources
  });

  fs.writeFileSync(transfer, JSON.stringify({ items: { imported: { name: 'Imported' } } }));
  dialog.showOpenDialog = async () => ({ filePaths: [transfer] });
  assert.equal((await invoke('data:import')).items.imported.name, 'Imported');
  assert.equal(read().items.imported.name, 'Imported');
  assert.deepEqual(read().favorites, ['123']);
  assert.equal(fs.existsSync(file + '.tmp'), false);

  fs.writeFileSync(transfer, '{');
  const before = fs.readFileSync(file);
  await assert.rejects(invoke('data:import'), { name: 'SyntaxError' });
  assert.deepEqual(fs.readFileSync(file), before);
});
