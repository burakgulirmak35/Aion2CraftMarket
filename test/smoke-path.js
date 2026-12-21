// "Show best path" draws only the cheapest method of each item; "Show all paths" draws every method.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-path-'));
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
      await wait("state.market.has('610670046') && state.morphs.size>0");
      await js("localStorage.removeItem('treeMode');openItem('610670042')");
      await wait("!document.getElementById('pathBar').hidden && document.querySelectorAll('.card.method').length>0");
      const all=await js("document.querySelectorAll('.card.method').length");
      await js("document.querySelector('#pathBar [data-mode=best]').click()");
      const best=await js("document.querySelectorAll('.card.method').length");
      assert.equal(await js("document.querySelectorAll('#tree > .branch > .children > .branch .card.method').length>=1"),true);
      assert.equal(await js("[...document.querySelectorAll('.card.method')].every(c=>c.classList.contains('best'))"),true,'only best methods');
      assert.equal(await js("document.querySelectorAll('.add-method,.expand-btn').length"),0);
      assert.ok(best<all,'best '+best+' < all '+all);
      assert.equal(await js("localStorage.getItem('treeMode')"),'best');
      await js("document.querySelector('#pathBar [data-mode=all]').click()");
      assert.equal(await js("document.querySelectorAll('.card.method').length"),all);
      console.log('SMOKE path ok: all',all,'best',best);
      app.exit(0);
    }catch(e){console.error(e);app.exit(1);}
  });
});
