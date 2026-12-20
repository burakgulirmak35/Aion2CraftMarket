// Visual smoke test: fake data (NOT real game recipes), screenshot to /tmp/smoke.png
const { app, BrowserWindow } = require('electron');
const fs = require('fs'); const path = require('path');
const dir = require('path').join(require('os').tmpdir(),'a2smoke'); fs.mkdirSync(dir, { recursive: true });
app.setPath('userData', dir);
const I = (id, name, grade, category) => ({ id, name, grade, category, image: '', tradable: true });
fs.writeFileSync(path.join(dir, 'aion2-data.json'), JSON.stringify({
  settingsVersion: 2, settings: { priceSource: 'manual', region: 'EU', serverId: 1101 },
  items: { '1': I(1, 'Mana Potion', 'Common', 'Potions'), '2': I(2, 'Test Herb', 'Common', 'Material'), '3': I(3, 'Test Water', 'Common', 'Material'), '4': I(4, 'Test Crystal', 'Rare', 'Material'), '5': I(5, 'Test Dust', 'Common', 'Material') },
  recipes: { '1': [ { id: 'a', type: 'craft', name: 'Alchemy', outputQty: 2, fee: 100, ingredients: [{ itemId: '2', qty: 2 }, { itemId: '3', qty: 1 }] },
                    { id: 'b', type: 'convert', name: 'Dönüşüm', outputQty: 1, ingredients: [{ itemId: '4', qty: 1 }] } ],
             '4': [ { id: 'c', type: 'craft', outputQty: 1, ingredients: [{ itemId: '5', qty: 5 }] } ] },
  sources: { '2': [{ type: 'gather', text: 'Toplama noktası' }], '3': [{ type: 'npc', text: 'Genel tüccar' }] },
  manualPrices: { 'EU-1101': { '1': 10495, '2': 1200, '3': 300, '4': 9000, '5': 1500 } }
}));
require('../main.js');
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('did-finish-load', async () => {
    await new Promise(r => setTimeout(r, 1500));
    await win.webContents.executeJavaScript(`openItem('1'); state.expanded.add('1>4'); renderTree(); 1`);
    await new Promise(r => setTimeout(r, 800));
    const errs = await win.webContents.executeJavaScript(`document.querySelectorAll('.card').length + ' cards, ' + document.querySelectorAll('#edges path').length + ' svg paths'`);
    console.log('SMOKE', errs);
    const img = await win.webContents.capturePage(); fs.writeFileSync(require('path').join(require('os').tmpdir(),'smoke.png'), img.toPNG());
    app.quit();
  });
  win.webContents.on('console-message', (e) => console.log('RENDERER', e.level, e.message));
});
