const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-history-'));
app.setPath('userData',dir);
const market={at:new Date().toISOString(),worldId:63,prices:{110130002:{price:100,worldPrice:200,ok:true}}};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':market}}));
const request=global.fetch;
global.fetch=(url,opts)=>String(url).includes('getItemHistory')?request(url,opts):Promise.reject(Error('offline fixture'));
require('../main');
setTimeout(()=>app.exit(2),30000);
app.on('browser-window-created',(_,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    try{
      await new Promise(r=>setTimeout(r,1000));
      await js("openTrades('110130002')");
      assert.equal(await js("document.querySelectorAll('.trade-results .paid').length"),0);
      await js("document.querySelector('.must-trade-grid .must-card').click()");
      for(let i=0;i<80;i++){
        if(await js("document.querySelectorAll('.trade-history tbody td').length===4"))break;
        await new Promise(r=>setTimeout(r,250));
      }
      console.log(await js("document.querySelector('.trade-history').innerText"));
      assert.equal(await js("document.querySelectorAll('.trade-history tbody td').length"),4);
      for(let i=0;i<80;i++){
        if(await js("!!document.querySelector('.trade-history .trade-chart svg, .trade-history .trade-chart .price-chart .muted:not(:empty)')"))break;
        await new Promise(r=>setTimeout(r,250));
      }
      assert.equal(await js("document.querySelector('.trade-history .trade-chart .range-buttons .on').textContent"),'7g');
      assert.equal(await js("!!document.querySelector('.trade-history .trade-chart .chart-svg')"),true,'7 day chart');
      await js("document.querySelector('.trade-history button').click()");
      assert.equal(await js("!!document.querySelector('.must-trade-grid .must-card') && !document.querySelector('.trade-history[open]')"),true);
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
