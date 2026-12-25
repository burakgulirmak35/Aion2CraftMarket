// MustBuy: prices centred under their headers; clicking an item opens the 1 week chart popup.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-mustbuy-'));
app.setPath('userData',dir);
const prices={610610013:{ok:true,price:3000,median7d:4500,listings:5},610670042:{ok:true,price:4000,median7d:4000,worldPrice:9000,worldMedian7d:7000,listings:3,worldListings:4}};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':{at:new Date().toISOString(),worldId:63,prices}}}));
const now=Date.now();
global.fetch=async url=>{
  url=decodeURIComponent(String(url));
  if(!url.includes('getItemHistory'))throw Error('offline fixture');
  return {ok:true,json:async()=>({result:{data:{points:[1,2,3,4,5,6].map(i=>[now-i*36e5,3000+i*100,3500,3200,4])}}})};
};
require('../main');
setTimeout(()=>app.exit(2),30000);
let first=true;
app.on('browser-window-created',(_,win)=>{
  if(!first)return;first=false;
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    try{
      await sleep(1000);
      js("openMustBuy()");
      for(let i=0;i<40&&!(await js("document.querySelectorAll('.must-buy-table tbody .cell-item').length===2"));i++)await sleep(100);
      const align=JSON.parse(await js("JSON.stringify([...document.querySelectorAll('.must-buy-table tbody tr:first-child td, .must-buy-table thead th')].map(c=>getComputedStyle(c).textAlign))"));
      console.log(align.join(' '));
      // header and row cells from the 3rd column on are centred
      assert.deepEqual(align.slice(2,6),['center','center','center','center']);assert.deepEqual(align.slice(8,12),['center','center','center','center']);
      await js("document.querySelector('.must-buy-table .cell-item').click();1");
      for(let i=0;i<40&&!(await js("!!document.querySelector('.trade-history[open] .chart-svg')"));i++)await sleep(100);
      assert.equal(await js("!!document.querySelector('.trade-history[open] .chart-svg')"),true,'chart popup');
      assert.equal(await js("document.querySelector('.trade-history .range-buttons .on').textContent"),'7g');
      assert.equal(await js("!!document.querySelector('#modalRoot .must-buy')"),true,'MustBuy stays open behind');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
