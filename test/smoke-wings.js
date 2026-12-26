const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-wings-'));
app.setPath('userData',dir);
const market={at:new Date().toISOString(),worldId:63,prices:{602460008:{price:900000,worldPrice:1311110,ok:true}}};
const missingIcons = [510800006,510800007,512100001,514200001,534200023,600590001,602460007];
for (const id of missingIcons) market.prices[id]={price:100,worldPrice:200,ok:true};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({items:{602460007:{id:602460007,name:'Sealed Abyssal Waves Wings'}},settings:{autoRefresh:false},questPrices:{'EU-1316':market}}));
global.fetch=async()=>{throw Error("offline fixture")};
require('../main');
setTimeout(()=>app.exit(2),30000);
app.on('browser-window-created',(_,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    try{
      await new Promise(r=>setTimeout(r,900));
      for(const q of ['602460008','Sealed Dead Ego Wings','Ürün #602460008','Item #602460008']){
        await js('openTrades('+JSON.stringify(q)+')');
        const text=await js("document.querySelector('.trade-results .must-card').innerText");
        assert.match(text,/Üretim Malzemeleri/);
        assert.match(text,/Sealed Dead Ego Wings/);
        assert.match(text,/148\.888/);
        assert.equal(await js("document.querySelector('.must-trade-grid .must-card img').src"),'https://aion2hub.com/api/icon/items/602460008');
      }
      for (const id of missingIcons) {
        await js("openTrades('" + id + "')");
        assert.equal(await js("document.querySelector('.must-trade-grid .must-card img').src"), 'https://aion2hub.com/api/icon/items/' + id);
        assert.doesNotMatch(await js("document.querySelector('.must-trade-grid .must-card').innerText"), /(?:Ürün|Item) #/);
      }
      const urls = await js("(() => { const img=iconEl({id:514310199,image:'https://example.invalid/item.png'}); const first=img.src; img.dispatchEvent(new Event('error')); return [first,img.src]; })()");
      assert.deepEqual(urls,['https://example.invalid/item.png','https://aion2hub.com/api/icon/items/514310199']);
      const cdn='https://assets.playnccdn.com/static-aion2-gamedata/resources/';
      for(const [id,old,expected] of [
        [531110012,'icon_Divine_Power.png','Icon_Divine_Power.png'],
        ['533380004','null.png','Icon_Item_Craft_Elevate_Housing_lv3_01.png'],
        [533380004,'new-master.png','new-master.png']
      ]){
        const item = {id,image:cdn+old};
        assert.equal(await js('iconEl('+JSON.stringify(item)+').src'),cdn+expected);
      }
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});