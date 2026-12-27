// Morph arrow card, morph-aware costs and the possible-RMT flag (offline fixture, no network).
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-morph-'));
app.setPath('userData',dir);
const prices={
  610670042:{price:4200,worldPrice:7490,ok:true},   // Targena
  610610013:{price:4499,worldPrice:4588,ok:true},   // Odyle
  610670046:{price:5000,worldPrice:null,ok:true}    // Fresh Targena: 1 -> 3 Targena
};
const market={at:new Date().toISOString(),prices};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':market}}));
global.fetch=async()=>{throw Error('offline fixture')};
require('../main');
setTimeout(()=>app.exit(2),30000);
app.on('browser-window-created',(_,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    try{
      for (let i=0;i<60;i++){
        if(await js("state.market.has('610670046') && state.morphs.size>0")) break;
        await new Promise(r=>setTimeout(r,50));
      }
      // Targena as root: morph routes are arrows to the right, and Fresh Targena opens its own morph route
      await js('openItem("610670042")');
      const cards=JSON.parse(await js("JSON.stringify([...document.querySelectorAll('#tree .card.method.morph')].map(c=>c.innerText))"));
      console.log(cards.join('\n---\n'));
      assert.equal(cards.length,3,'Fresh Targena, Odyle and Fine Odyle morph cards');
      assert(cards[0].includes('Fresh Targena al, çevir') && cards[0].includes('1 Fresh Targena → 3 Targena'));
      assert(cards[0].includes('→ Morph yap: doğrudan almaktan 2.533 ucuz'));
      assert(cards.some(c=>c.includes('Doğrudan al: 299 daha ucuz')),'Odyle route is worse');
      assert(cards.some(c=>c.includes('Fine Odyle al, çevir')&&c.includes('karşılaştırma yapılamadı')),'missing price');
      assert.equal(await js("document.querySelectorAll('#tree .morph-hint').length"),0,'no text block under the card');
      // zoom: edge coordinates stay the same at any zoom level, and the level is clamped
      const edgesAt=async z=>{await js(`setTreeZoom(${z});`);await new Promise(r=>setTimeout(r,120));return js("[...document.querySelectorAll('#edges path:not([fill])')].map(p=>p.getAttribute('d')).join('|')");};
      const e1=await edgesAt(1),e15=await edgesAt(1.5),e05=await edgesAt(0.5);
      const nums=d=>d.match(/-?\d+(\.\d+)?/g).map(Number);
      // text metrics shift a few pixels between zoom levels, so allow a small tolerance
      const close=(a,b)=>{const x=nums(a),y=nums(b);return x.length===y.length&&x.every((v,i)=>Math.abs(v-y[i])<Math.max(2,Math.abs(v)*0.1))};
      assert(e1.length>0&&close(e1,e15)&&close(e1,e05),'edges follow the cards when zoomed');
      assert.equal(await js("document.getElementById('zoomReset').textContent"),'50%');
      await js('setTreeZoom(9)');assert.equal(await js('treeZoom()'),2);
      await js('setTreeZoom(0.01)');assert.equal(await js('treeZoom()'),0.3);
      await js('setTreeZoom(1)');
      console.log('zoom ok');
      // the detail panel keeps the summary
      assert.match(await js("document.querySelector('#detail .morph-hint')?.innerText||''"),/Fresh Targena al ve Morph yap/);
      await js('openItem("510126003")');
      const hint=()=>js("document.querySelector('#detail .morph-hint')?.innerText || ''");
      await js("state.selectedId='610670042';renderDetail()");
      let text=await hint();
      for(const value of ['Fresh Targena al ve Morph yap','1.667','×3','→']) assert(text.includes(value),value);
      // the cost engine uses the morph route
      const cost=await js("JSON.stringify(CostEngine.createEngine({recipes:engineRecipes(),priceOf}).itemCost('610670042'))");
      const c=JSON.parse(cost);
      assert.equal(c.bestRecipeId,'morph:610670046'); assert.equal(Math.round(c.best),1667);

      await js("state.market.delete('610670046');renderTree();renderDetail()");
      text=await hint();
      assert.match(text,/Doğrudan Targena al/); assert.match(text,/299 Kina/);
      await js("state.market.get('610610013').worldPrice=3000;renderTree();renderDetail()");
      text=await hint();
      for(const value of ['Odyle al ve Morph yap','3.000','1.200']) assert(text.includes(value),value);
      await js("setLanguage('en');renderTree();renderDetail()");
      assert.match(await hint(),/Buy Odyle and morph/);
      await js("state.market.delete('610610013');state.market.delete('610670042');renderTree();renderDetail()");
      text=await hint();
      assert.match(text,/Missing prices/); assert.match(text,/no price/);

      // possible RMT: over 10M, at most 2 listings, at least 50% above the 7 day median
      const rmt=await js("JSON.stringify([rmtRisk('1',{price:15000000,listings:1,median7d:10000000},'server'), rmtRisk('1',{price:15000000,listings:8,median7d:10000000},'server'), rmtRisk('1',{worldPrice:30000000,worldListings:2,price:12000000},'world'), rmtRisk('1',{price:9000000,listings:1,median7d:1000000},'server'), rmtRisk('1',{price:14000000,listings:1,median7d:10000000},'server')])");
      const [a,b,w,cheap,near]=JSON.parse(rmt);
      assert.equal(a.ratio,1.5); assert.equal(b,null,'many listings are fine'); assert.equal(w.where,'world');
      assert.equal(cheap,null,'under 10M is never flagged'); assert.equal(near,null,'40% above the average is not enough');
      console.log('morph + RMT smoke passed');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
