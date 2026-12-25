// Equipment crafts can fail: by default 20% success, so the crafting cost is 5 attempts.
// Materials and consumables are counted without failures.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-failrate-'));
app.setPath('userData',dir);
const seed=require('../data/seed.json');
const GUARD='115030017';
// every ingredient of the guard costs 1,000 so the numbers are easy to check
const ids=new Set(seed.recipes[GUARD][0].ingredients.map(g=>g.itemId));
const prices=Object.fromEntries([...ids].map(id=>[id,{ok:true,price:1000,listings:5}]));
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':{at:new Date().toISOString(),prices}}}));
global.fetch=async()=>{throw Error('offline fixture')};
require('../main');
setTimeout(()=>app.exit(2),30000);
let first=true;
app.on('browser-window-created',(_,win)=>{
  if(!first)return;first=false;
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    try{
      await new Promise(r=>setTimeout(r,1500));
      const qty=seed.recipes[GUARD][0].ingredients.reduce((a,g)=>a+g.qty,0);
      const cost=JSON.parse(await js(`JSON.stringify(CostEngine.createEngine({recipes:engineRecipes(),priceOf}).itemCost('${GUARD}'))`));
      const r=cost.recipes[cost.bestRecipeId];
      console.log('one try',r.oneTry,'attempts',r.attempts,'cost',cost.craft);
      assert.equal(r.attempts,5);assert.equal(r.oneTry,qty*1000);assert.equal(cost.craft,qty*1000*5);
      // a material recipe has no failures
      const mat=await js("(()=>{const id=Object.keys(state.store.recipes).find(id=>id.startsWith('61')&&state.store.recipes[id].some(r=>r.type==='craft'));return engineRecipes()[id].every(r=>!r.attempts);})()");
      assert.equal(mat,true,'materials without failures');
      await js(`openItem('${GUARD}');1`);
      await new Promise(r=>setTimeout(r,500));
      const card=await js("document.querySelector('#tree .root').innerText");
      console.log(card.replace(/\n/g,' | '));
      assert.match(card,/%20 başarı ile/);assert.match(card,/5 deneme/);
      await js("patch({settings:{gearCraftSuccess:100}}).then(()=>1)");
      const full=JSON.parse(await js(`JSON.stringify(CostEngine.createEngine({recipes:engineRecipes(),priceOf}).itemCost('${GUARD}'))`));
      assert.equal(full.craft,qty*1000,'100% success: one attempt');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
