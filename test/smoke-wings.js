const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-wings-'));
app.setPath('userData',dir);
const market={at:new Date().toISOString(),worldId:63,prices:{602460008:{price:900000,worldPrice:1311110,ok:true}}};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':market}}));
global.fetch=async()=>{throw Error("offline fixture")};
require('../main');
setTimeout(()=>app.exit(2),30000);
app.on('browser-window-created',(_,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    try{
      await new Promise(r=>setTimeout(r,900));
      for(const q of ['602460008','Sealed Dead Ego Wings','Ürün #602460008','Item #602460008']){
        await js('openTrades('+JSON.stringify(q)+')');
        const text=await js("document.querySelector('.trade-results tbody tr').innerText");
        assert.match(text,/Üretim Malzemeleri/);
        assert.match(text,/Sealed Dead Ego Wings/);
        assert.match(text,/148\.888/);
        assert.equal(await js("document.querySelector('.trade-item img').src"),'https://aion2hub.com/api/icon/items/602460008');
      }
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});