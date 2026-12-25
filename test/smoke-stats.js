// Main Stats guide: one button opens and closes a popup with what every stat gives.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-stats-'));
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
      await new Promise(r=>setTimeout(r,1000));
      assert.equal(await js("$('#statsPanel').hidden"),true);
      await js("$('#statsBtn').click();1");
      assert.equal(await js("$('#statsPanel').hidden"),false,'opens');
      const rows=await js("[...document.querySelectorAll('#statsPanel tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' '))");
      console.log(rows.join('\n'));
      assert.equal(rows.length,16);
      assert.ok(rows.some(r=>/Justice Nezekan Savunma \(Defense\) \+%0,1 · Perfect şansı/.test(r)),'Justice');
      for(const name of ['Might','Dexterity','Precision','Willpower','Intelligence','Constitution','Freedom','Illusion','Life','Time','Space','Destiny','Wisdom','Death','Destruction'])
        assert.ok(rows.some(r=>r.startsWith(name+' ')),name);
      await js("$('#statsBtn').click();1");
      assert.equal(await js("$('#statsPanel').hidden"),true,'same button closes');
      await js("setLanguage('en');$('#statsBtn').click();1");
      assert.match(await js("$('#statsPanel').innerText"),/Defense \+0\.1% · Perfect Chance \+0\.1%/);
      await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));1");
      assert.equal(await js("$('#statsPanel').hidden"),true,'Escape closes');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
