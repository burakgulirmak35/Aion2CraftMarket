// Smoke test with the bundled seed: opens the real Mana Potion recipe (no network in CI, prices manual).
const { app } = require('electron');
const fs = require('fs'); const path = require('path');
const dir = require('path').join(require('os').tmpdir(),'a2smoke4'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
app.setPath('userData', dir);
fs.writeFileSync(path.join(dir, 'aion2-data.json'), JSON.stringify({ settingsVersion: 2, settings: { priceSource: 'manual' },
  manualPrices: { 'EU-1316': { '610670042': 900, '610740001': 400, '630543002': 150, '510126003': 10495, '610710001': 30, '610710002': 50 } } }));
require('../main.js');
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('did-finish-load', async () => {
    await new Promise(r => setTimeout(r, 1500));
    await win.webContents.executeJavaScript(`document.querySelector('.tab[data-tab=cats]').click(); setTimeout(()=>{ [...document.querySelectorAll('.cat')].find(c=>c.textContent.includes('Tüketim'))?.click(); openItem('510126003'); },300); 1`);
    await new Promise(r => setTimeout(r, 800));
    console.log('SMOKE', await win.webContents.executeJavaScript(`document.querySelectorAll('.card').length + ' cards; recipes=' + Object.keys(state.store.recipes).length + '; server=' + state.store.settings.region + '-' + state.store.settings.serverId`));
    fs.writeFileSync(require('path').join(require('os').tmpdir(),'smoke4.png'), (await win.webContents.capturePage()).toPNG());
    app.quit();
  });
});
