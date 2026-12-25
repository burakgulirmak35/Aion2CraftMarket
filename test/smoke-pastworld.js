// Trade suggestions: an item with a Local price but no World listing right now is suggested on the
// median of last week's cheapest World listings, clearly marked.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-pastworld-'));
app.setPath('userData',dir);
const HELM='210330065', NOHIST='610610013';
const prices={[HELM]:{ok:true,price:3000000,listings:4,worldPrice:null},[NOHIST]:{ok:true,price:4000,listings:9,worldPrice:null}};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:true,suggestGear:true},
  questPrices:{'EU-1316':{at:new Date().toISOString(),worldId:63,prices}}}));
const now=Date.now(), H=3600e3;
global.fetch=async url=>{
  url=decodeURIComponent(String(url));
  if(!url.includes('getItemHistory'))throw Error('offline fixture');
  const id=JSON.parse(url.split('input=')[1]).itemId;
  // helm: 8 hours of World listings around 8,000,000 plus one 99,000,000 outlier; Odyle: no history
  const points=String(id)===HELM?[7600000,8250000,8000000,7900000,8100000,99000000,7800000,8000000,8050000].map((v,i)=>[now-(9-i)*H,v,v,v,1]):[];
  return {ok:true,json:async()=>({result:{data:{points}}})};
};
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
      await js("showSuggestionPopup().then(()=>1)");
      const trades=JSON.parse(await js("JSON.stringify(tradeSuggestions(5).map(t=>({id:t.id,world:t.world,past:t.past})))"));
      console.log(JSON.stringify(trades));
      const helm=trades.find(t=>t.id===HELM);
      assert.ok(helm,'helm suggested without a World listing');
      assert.equal(helm.world,8000000,'median of last week, outlier left out');
      assert.equal(helm.past.hours,8);
      assert.ok(!trades.some(t=>t.id===NOHIST),'no history, no suggestion');
      const text=await js("document.querySelector('#suggestPopup').innerText");
      console.log(text);
      assert.match(text,/World'de şu an ilan yok/);assert.match(text,/8 saat/);
      // with gear hidden, the helm is not suggested
      await js("patch({settings:{suggestGear:false}}).then(()=>1)");
      assert.equal(await js("tradeSuggestions(5).some(t=>t.id==='"+HELM+"')"),false);
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
