// GearCraft and ItemCraft: category grid, item list, search; picking an item opens its tree. The left panel is gone.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-craftpicker-'));
app.setPath('userData',dir);
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false}}));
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
      assert.equal(await js("getComputedStyle(document.querySelector('.sidebar')).display"),'none','left panel hidden');
      assert.equal(await js("!!document.querySelector('.topbar #goalBtn')"),true,'goal tile in the top bar');
      await js("$('#gearCraftBtn').click();1");
      const gear=JSON.parse(await js("JSON.stringify([...document.querySelectorAll('.craft-cat .craft-cat-name')].map(e=>e.textContent))"));
      console.log('gear',gear.join(', '));
      // without the downloaded dictionary the categories fall back to the group names
      assert.ok(gear.length>=3,'gear categories');
      assert.equal(await js("[...document.querySelectorAll('.craft-cat')].every(b=>b.querySelector('img.icon'))"),true,'icon on every category');
      await js("document.querySelector('.craft-cat').click();1");
      const guards=JSON.parse(await js("JSON.stringify([...document.querySelectorAll('.craft-pick .craft-pick-main > span')].map(e=>e.textContent))"));
      assert.ok(guards.length>3&&guards.every(n=>!/Odyle/.test(n)));
      // search across the whole kind
      await js("const s=document.querySelector('.craft-picker input');s.value='splendent true dragon lord guard';s.dispatchEvent(new Event('input'));1");
      const hits=JSON.parse(await js("JSON.stringify([...document.querySelectorAll('.craft-pick .craft-pick-main > span')].map(e=>e.textContent))"));
      console.log('search',hits.join(', '));
      assert.ok(hits.includes('Splendent True Dragon Lord Guard'));
      await js("[...document.querySelectorAll('.craft-pick')].find(b=>b.textContent.startsWith('Splendent True Dragon Lord Guard')).click();1");
      assert.equal(await js("state.rootId"),'115030017');assert.equal(await js("!document.querySelector('#modalRoot .modal')"),true);
      // ItemCraft has no equipment
      await js("$('#itemCraftBtn').click();1");
      const items=JSON.parse(await js("JSON.stringify([...document.querySelectorAll('.craft-cat .craft-cat-name')].map(e=>e.textContent))"));
      console.log('item',items.join(', '));
      assert.ok(!items.includes('Silahlar')&&items.length>=2);
      assert.equal(await js("craftableIds('item').some(id=>equipmentGroup(item(id)))"),false);
      assert.equal(await js("craftableIds('gear').every(id=>equipmentGroup(item(id)))"),true);
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
