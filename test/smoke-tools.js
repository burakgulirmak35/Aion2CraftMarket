// Shopping list, batch craft, price alerts, profit log and the Odyle watch (offline fixture, no network).
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-tools-'));
app.setPath('userData',dir);
const prices={
  610670042:{price:4200,worldPrice:7490,listings:2,worldListings:9,ok:true}, // Targena
  610610013:{price:4499,worldPrice:4588,ok:true},                            // Odyle
  610670046:{price:5000,worldPrice:null,listings:3,median7d:6000,ok:true}    // Fresh Targena: 1 -> 3 Targena
};
const market={at:new Date().toISOString(),prices};
const alerts=[{id:'a1',itemId:'610670042',market:'server',op:'below',price:5000},{id:'a2',itemId:'610610013',market:'any',op:'above',price:9000}];
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':market},alerts}));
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
      // the alert below 5000 fires once at start, the other one waits
      await wait("!!document.querySelector('#toolPopup .tool-card')");
      assert.match(await js("document.getElementById('toolPopup').innerText"),/Fiyat alarmı: Targena[\s\S]*4\.200/);
      assert.deepEqual(JSON.parse(await js("JSON.stringify(alertsList().map(a=>!!a.triggered))")),[true,false]);
      await js("checkPriceAlerts()"); await new Promise(r=>setTimeout(r,200));
      assert.equal(await js("document.querySelectorAll('#toolPopup .tool-card').length"),1,'fires once');
      assert.equal(await js("document.getElementById('alertsBtn').dataset.count"),'1');

      // detail panel: history (offline), batch craft and alert sections
      await js('openItem("610670042")');
      await wait("document.querySelector('#detail .price-chart')?.innerText.includes('ilan geçmişi yok')");
      const heads=await js("[...document.querySelectorAll('#detail h3')].map(x=>x.firstChild.textContent).join('|')");
      for(const t of ['Fiyat geçmişi','Toplu craft','Fiyat alarmı']) assert(heads.includes(t),t);
      assert.match(await js("document.querySelector('#detail .alert-row').innerText"),/Local ≤ 5\.000/);

      // 10 Targena by morph: 4 Fresh Targena (1 -> 3), only 3 listings so the 4th is at the 7 day median
      const plan=JSON.parse(await js("JSON.stringify(shoppingPlan([{itemId:'610670042',qty:10}],true))"));
      assert.deepEqual(plan.buys.map(b=>[b.itemId,b.qty]),[['610670046',4]]);
      assert.equal(plan.total,20000); assert.equal(plan.estimate,3*5000+6000);
      assert.equal(plan.revenue,null,'morph output is bound, no sale revenue');
      await js("addToShopping('610670042',10)");
      await js("openShopping()");
      let text=await js("document.querySelector('.shopping').innerText");
      for(const t of ['Fresh Targena','×4','20.000','21.000','Morph']) assert(text.includes(t),t);
      await js("document.querySelector('.shop-table tbody input[type=checkbox]').click()");
      await wait("shoppingState().checked['610670046']===true");
      await js("logChecked(shoppingPlan(shoppingState().targets,true))");
      await wait("ledgerList().length===1");
      assert.deepEqual(JSON.parse(await js("JSON.stringify(ledgerList().map(e=>[e.itemId,e.kind,e.qty,e.unit]))")),[['610670046','buy',4,5000]]);
      await js('closeModal()');

      // profit log: a World sale is net of 20%
      await js("addLedger([{id:'s1',at:new Date().toISOString(),itemId:'610670042',kind:'sell',market:'world',qty:5,unit:8000}])");
      await js('openLedger()');
      text=await js("document.querySelector('.ledger-cards').innerText");
      assert.match(text,/\+12\.000/); // 5*8000*0.8 - 4*5000
      await js('closeModal()');

      // Odyle watch: offline, so no 7 day history, but the current prices show
      await js('openWatch()');
      await wait("document.querySelector('.watch')?.innerText.includes('7 günlük geçmiş alınamadı')");
      assert.match(await js("document.querySelector('.watch').innerText"),/4\.499[\s\S]*4\.588/);
      assert.match(await js("document.getElementById('watchBtn').textContent"),/Odyle · 4\.499/);
      await js('closeModal()');
      await js("setLanguage('en');openShopping()");
      assert.match(await js("document.querySelector('.shopping').innerText"),/To buy \(1\/1\)/i);
      console.log('tools smoke passed');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
