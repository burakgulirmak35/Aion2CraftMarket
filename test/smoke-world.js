// Smoke: profit table with the user's real saved prices, World price input and ingredient breakdown.
const { app } = require('electron');
const fs = require('fs'); const path = require('path');
const dir = require('path').join(require('os').tmpdir(),'a2smokeW'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
app.setPath('userData', dir);
if (!process.env.DATA) { console.log('smoke-world: set DATA to a saved aion2-data.json'); app.exit(0); return; }
fs.copyFileSync(process.env.DATA, path.join(dir, 'aion2-data.json'));
require('../main.js');
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('did-finish-load', async () => {
    await new Promise(r => setTimeout(r, 2500));
    const js = (c) => win.webContents.executeJavaScript(c);
    await js(`profitState.rows = computeProfitRows(); profitState.at = Date.now(); openProfitPanel(); 1`);
    await new Promise(r => setTimeout(r, 500));
    // enter a World price for the top row's item, then expand it
    await js(`(()=>{ const inp=document.querySelector('.profit input.world-in'); inp.value='230000'; inp.dispatchEvent(new Event('change')); return 1})()`);
    await new Promise(r => setTimeout(r, 700));
    await js(`document.querySelector('.profit tbody tr').click(); 1`);
    await new Promise(r => setTimeout(r, 500));
    console.log('SMOKE', await js(`JSON.stringify({rows: document.querySelectorAll('.profit tbody > tr').length, detail: document.querySelectorAll('.ing-table tbody tr').length, chips:[...document.querySelectorAll('.ing-table .chip-where')].map(c=>c.textContent), first: document.querySelector('.profit tbody tr').innerText.replace(/\\s+/g,' ').slice(0,200), world: state.store.manualWorldPrices})`));
    fs.writeFileSync(require('path').join(require('os').tmpdir(),'smokeW.png'), (await win.webContents.capturePage()).toPNG());
    await js(`closeModal(); openItem('610710009'); 1`);
    await new Promise(r => setTimeout(r, 800));
    fs.writeFileSync(require('path').join(require('os').tmpdir(),'smokeW2.png'), (await win.webContents.capturePage()).toPNG());
    app.quit();
  });
});
