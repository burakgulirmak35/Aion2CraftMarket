// MustCraft: the toolbar button glows and opens a MustBuy-style list of profitable crafts, most profitable first.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-mustcraft-'));
app.setPath('userData',dir);
const prices={110120021:{ok:true,price:480000,median7d:500000,listings:2},511000001:{ok:true,price:200,median7d:1000,listings:2},610610013:{ok:true,price:3000,median7d:4500,listings:5},610670042:{ok:true,price:4000,median7d:4000,worldPrice:9000,worldMedian7d:7000,listings:3,worldListings:4}};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false},questPrices:{'EU-1316':{at:new Date().toISOString(),worldId:63,prices}}}));
const now=Date.now();
const marketNameFix=id=>'#'+id;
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
      assert.equal(await js("!!document.getElementById('suggestBtn')"),false,'old Suggestions button is gone');
      assert.equal(await js("document.getElementById('mustCraftBtn').textContent"),'⭐ MustCraft');
      for(const id of ['mustBuyBtn','mustCraftBtn'])
        assert.match(await js(`getComputedStyle(document.getElementById('${id}'),'::after').animationName`),/^must-glow/,id+' glows');
      // fixed profit rows: gear, a consumable sold on World, a thin-margin one, a loss and a possible RMT listing
      await js(`computeProfitRows=()=>[
        {id:'110120021',sell:500000,sellWhere:'server',net:450000,unitBuy:300000,profit:150000,profitBest:null},
        {id:'511000001',sell:20000,sellWhere:'world',net:16000,unitBuy:12000,profit:4000,unitBest:10000,profitBest:6000},
        {id:'610610013',sell:5000,sellWhere:'server',net:4500,unitBuy:4200,profit:300,profitBest:null},
        {id:'610670042',sell:5000,sellWhere:'server',net:4500,unitBuy:6000,profit:-1500,profitBest:null},
        {id:'610670046',sell:90000,sellWhere:'server',net:81000,unitBuy:1000,profit:80000,profitBest:null,rmt:{}}];1`);
      await js("document.getElementById('mustCraftBtn').click();1");
      const rows=()=>js("JSON.stringify([...document.querySelectorAll('.must-craft-grid .must-card')].map(r=>[r.querySelector('.must-star')?.textContent||'',r.querySelector('.cell-item').textContent,r.querySelector('.card-sub').textContent,...[...r.querySelectorAll('.card-prices .v')].map(v=>v.textContent),r.querySelector('.must-big').textContent,r.querySelector('.sug-pct').textContent]))");
      for(let i=0;i<40&&!(await js("document.querySelectorAll('.must-craft-grid .cell-item').length>0"));i++)await sleep(100);
      let shown=JSON.parse(await rows());console.log(JSON.stringify(shown));
      // gear hidden by default, losses and RMT left out, best way used (6000 = 16000 - 10000)
      assert.equal(shown.length,2);
      assert.deepEqual(shown[0],['★','Ürün #511000001','Satış · World','10.000','16.000','+6.000','%60']);
      assert.equal(shown[1][0],'','300 on 4200 is under 20%, no star');
      // every card ends with the estimated time to sell (offline here: not enough data)
      assert.equal(await js("[...document.querySelectorAll('.must-craft-grid .must-card')].every(c=>c.lastElementChild.classList.contains('sell-time'))"),true,'time to sell at the bottom');
      for(let i=0;i<40&&(await js("!!document.querySelector('.must-craft-grid .sell-time.pending')"));i++)await sleep(100);
      assert.match(await js("document.querySelector('.must-craft-grid .sell-time').textContent"),/^⏱ Satış süresi: veri yetersiz/);
      // opportunity notifications: starred MustCraft at or over the threshold; the first check only remembers
      assert.deepEqual(JSON.parse(await js("JSON.stringify(opportunityRows(20).filter(r=>r.kind==='MustCraft').map(r=>r.id))")),['511000001']);
      assert.equal(await js("opportunityRows(70).filter(r=>r.kind==='MustCraft').length"),0,'under the threshold');
      assert.equal(await js("localStorage.removeItem('oppSeen:'+serverKey());checkOpportunities().length"),0,'first check is silent');
      assert.equal(await js("!!localStorage.getItem('oppSeen:'+serverKey())"),true,'remembered');
      assert.equal(await js("checkOpportunities().length"),0,'nothing new');
      assert.match(await js("document.querySelector('.must-buy .muted').textContent"),/^2 kârlı craft · 1 tanesi/);
      await js("[...document.querySelectorAll('.must-buy label')].find(l=>/Ekipman/.test(l.textContent)).querySelector('input').click();1");
      shown=JSON.parse(await rows());
      assert.equal(shown.length,3,'gear shown when ticked');assert.equal(shown[0][5],'+150.000','most profitable first');
      await js("[...document.querySelectorAll('.must-buy label')].find(l=>/yıldızlı/.test(l.textContent)).querySelector('input').click();1");
      assert.equal(JSON.parse(await rows()).length,2,'stars only');
      await js("document.querySelector('.must-craft-grid .must-card').click();1");
      for(let i=0;i<40&&!(await js("!!document.querySelector('.trade-history[open] .chart-svg')"));i++)await sleep(100);
      assert.equal(await js("!!document.querySelector('.trade-history[open] .chart-svg')"),true,'chart popup');
      await js("document.querySelector('.trade-history').close();document.querySelector('.must-craft-grid .must-tree').click();1");
      await sleep(300);
      assert.equal(await js("!!document.querySelector('#modalRoot .must-buy')"),false,'tree button closes the list');
      // the chart popup of a craftable item has a How to craft button that opens its tree
      await js("showTradeHistory({id:'110120021',it:item('110120021')});1");
      assert.equal(await js("!!document.querySelector('.trade-history[open] .how-craft')"),true,'how to craft button');
      await js("document.querySelector('.trade-history .how-craft').click();1");
      assert.equal(await js("!document.querySelector('.trade-history') && state.rootId==='110120021'"),true,'opens the craft tree');
      await js("showTradeHistory({id:'610670042',it:item('610670042')});1");
      assert.equal(await js("!!document.querySelector('.trade-history[open] .how-craft')"),false,'not for items without a recipe');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
