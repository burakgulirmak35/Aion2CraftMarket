// Watchlist picker, persistence and per-market price alerts.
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
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':market},alerts:[]}));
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
      await wait("!!document.querySelector('#watchBtn')");
      await js("document.querySelector('.welcome-btn')?.click();document.querySelector('#watchAdd').click()");
      await wait("!!document.querySelector('.watch-option')");
      await js(`const field=document.querySelector('.watch-picker input');
        field.value='610670042';field.dispatchEvent(new Event('input'));
        loadHistory=async()=>Array.from({length:100},(_,i)=>({low:5000+i*10}));
        document.querySelector('.watch-option').click()`);
      await wait("document.querySelectorAll('.watch-chip').length===2 && !!document.querySelector('[data-key*=\"610670042:server\"]')");
      assert.equal(await js("document.getElementById('watchPanel').hidden"),true);
      assert.match(await js("document.getElementById('watchShow').textContent"),/\(2\)/);
      await js("document.getElementById('watchShow').click()");
      assert.equal(await js("document.getElementById('watchPanel').hidden"),false,'popup opens');
      assert.equal(await js("document.querySelectorAll('#watchPanel .watch-chip').length"),2);
      await js("document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))");
      assert.equal(await js("document.getElementById('watchPanel').hidden"),true,'outside click closes');
      assert.equal(await js("document.querySelectorAll('[data-key^=watch]').length"),1);
      await js("document.querySelector('[data-key^=watch] button').click();checkWatch(['610670042'])");
      assert.equal(await js("document.querySelectorAll('[data-key^=watch]').length"),0);
      // A second render after catalog loading must preserve the price animation.
      assert.equal(await js(`(() => {
        const chip=document.querySelector('.watch-chip[data-id="610670042"]');
        const price=savedMarket().prices['610670042'];
        const motion=matchMedia('(prefers-reduced-motion: no-preference)').matches;
        function pulse(value) {
          chip.getAnimations().forEach(a=>a.cancel());
          price.price=value;
          renderWatchList(); renderWatchList();
          return chip.getAnimations().length;
        }
        return pulse(4500)===Number(motion) && pulse(4200)===Number(motion)
          && pulse(4200)===0 && pulse(null)===0 && pulse(4200)===0;
      })()`),true);
      await js("savedMarket().prices['610670042'].price=5900;checkWatch(['610670042'])");
      await js("savedMarket().prices['610670042'].worldPrice=4900;checkWatch(['610670042'])");
      assert.match(await js("document.querySelector('[data-key^=watch]').dataset.key"), /:world$/);
      await new Promise(resolve=>{win.webContents.once('did-finish-load',resolve);win.reload()});
      await wait("document.querySelectorAll('.watch-chip').length===2");
      await js("document.querySelector('.watch-remove').click();document.querySelector('.watch-remove').click()");
      assert.equal(await js("localStorage.getItem('marketWatch.items')"),'[]');
      assert.equal(await js("document.querySelectorAll('.watch-chip').length"),0);
      assert.equal(await js("!!document.getElementById('watchAdd')"),true);
      console.log('watch smoke passed');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
