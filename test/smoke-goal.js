// Watchlist picker, persistence and per-market price alerts.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-tools-'));
app.setPath('userData',dir);
const prices={
  610740001:{price:1000,worldPrice:660,ok:true},
  610670042:{price:4200,worldPrice:7490,listings:2,worldListings:9,ok:true}, // Targena
  610610013:{price:4499,worldPrice:4588,ok:true},                            // Odyle
  610670046:{price:5000,worldPrice:null,listings:3,median7d:6000,ok:true}    // Fresh Targena: 1 -> 3 Targena
};
const market={at:new Date().toISOString(),prices};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':market},alerts:[]}));
global.fetch=async()=>{throw Error('offline fixture')};
require('../main');
setTimeout(()=>app.exit(2),30000);
app.on('browser-window-created',(_,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code).catch(e=>{console.error(code);throw e;});
    win.webContents.on('console-message',(_e,m)=>{if(m.level==='error') console.error(m.message)});
    const wait=async cond=>{for(let i=0;i<80;i++){if(await js(cond))return;await new Promise(r=>setTimeout(r,50));}throw Error('timeout: '+cond);};
    try{
      await wait("state.market.has('610670046') && state.morphs.size>0");
      await wait("!!document.querySelector('#goalBtn strong').textContent");
      await js("document.querySelector('.welcome-btn')?.click();document.querySelector('#goalBtn').click()");
      await js(`const q=document.querySelector('.goal-picker input');
        q.value='Mana Potion';q.dispatchEvent(new Event('input'));
        document.querySelector('.goal-picker [data-id="510126003"]').click()`);
      const plan=()=>js("goalPlan(readGoal())");
      const step=(key,up)=>js(`document.querySelector('[data-field="${key}"]').parentElement.${up?'last':'first'}ElementChild.click()`);
      assert.equal((await plan()).total,6060);
      assert.equal((await plan()).unknown,0);
      await step('610670042',true);
      assert.equal((await plan()).total,1860);
      await js(`const owned = document.querySelector('[data-field="610670042"]');
        owned.focus(); owned.value='12';owned.dispatchEvent(new Event('input'))`);
      assert.equal((await plan()).rows.find(r=>r.id==='610670042').have,12);
      assert.equal((await plan()).total,1860);
      await js("document.activeElement.value='1';document.activeElement.dispatchEvent(new Event('input'))");
      await step('runs',true);
      assert.equal((await plan()).total,7920);
      await step('runs',false);
      await step('610670042',false);
      await js("state.market.get('610670042').worldPrice=2000; onPricesLoaded()");
      assert.equal((await plan()).total,3860);
      assert.match(await js("document.querySelector('#goalBtn small').textContent"),/3[.,]860/);
      await js("state.market.delete('610670042'); refreshGoal()");
      assert.equal((await plan()).unknown,1);
      await step('610670042',true);
      assert.equal((await plan()).unknown,0);
      await new Promise(resolve=>{win.webContents.once('did-finish-load',resolve);win.reload()});
      await wait("!!document.querySelector('#goalBtn strong')?.textContent.includes('Mana Potion')");
      assert.equal((await plan()).total,1860);
      await js("document.querySelector('.welcome-btn')?.click();document.querySelector('#goalBtn').click()");
      await step('610740001',true);
      await step('630543002',true);
      assert.equal((await plan()).total,0);
      await js("state.store.recipes['510126003'][0].fee=123;refreshGoal()");
      assert.equal((await plan()).total,123);
      await js("startGoal(Object.keys(state.store.recipes).find(id=>id!=='510126003' && goalRecipes(id).length))");
      assert.notEqual(await js('readGoal().id'),'510126003');
      assert.equal(await js("document.querySelectorAll('#goalBody').length"),1);
      await js("document.querySelector('#modalRoot .actions button').click()");
      assert.equal(await js("readGoal().id == null"),true);
      console.log('goal smoke passed');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
