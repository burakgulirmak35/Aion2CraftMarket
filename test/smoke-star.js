// Star on crafting tree cards adds and removes the item from the watch bar.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-star-'));
app.setPath('userData',dir);
const prices={
  610670042:{price:4200,worldPrice:7490,listings:2,worldListings:9,ok:true},
  610610013:{price:4499,worldPrice:4588,ok:true},
  610670046:{price:5000,worldPrice:null,listings:3,median7d:6000,ok:true}
};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':{at:new Date().toISOString(),prices}},alerts:[]}));
global.fetch=async()=>{throw Error('offline fixture')};
require('../main');
setTimeout(()=>app.exit(2),30000);
app.on('browser-window-created',(_,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    const wait=async cond=>{for(let i=0;i<80;i++){if(await js(cond))return;await new Promise(r=>setTimeout(r,50));}throw Error('timeout: '+cond);};
    try{
      await wait("state.market.has('610670046') && !!document.querySelector('#watchBtn')");
      await js("openItem('610670042')");
      await wait("!!document.querySelector('.star-btn[data-id=\"610670042\"]')");
      assert.equal(await js("document.querySelector('.star-btn[data-id=\"610670042\"]').classList.contains('on')"),false);
      await js("document.querySelector('.star-btn[data-id=\"610670042\"]').click()");
      await wait("!!document.querySelector('.watch-chip[data-id=\"610670042\"]')");
      assert.equal(await js("document.querySelector('.star-btn[data-id=\"610670042\"]').textContent"),'★');
      // removing from the bar empties the star again
      await js("document.querySelector('.watch-chip[data-id=\"610670042\"] .watch-remove').click()");
      await wait("!document.querySelector('.star-btn[data-id=\"610670042\"]').classList.contains('on')");
      assert.equal(await js("JSON.parse(localStorage.getItem('marketWatch.items')).includes('610670042')"),false);
      console.log('SMOKE star ok');
      app.exit(0);
    }catch(e){console.error(e);app.exit(1);}
  });
});
