// In-game overlay: the selected items show in a click-through, unfocusable window at the bottom right.
const {app,BrowserWindow,screen}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-overlay-'));
app.setPath('userData',dir);
const prices={610610013:{price:4499,worldPrice:4588,ok:true},610670042:{price:null,worldPrice:7490,worldListings:9,ok:true}};
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false,watchlist:['610610013','610670042']},
  questPrices:{'EU-1316':{at:new Date().toISOString(),prices}},alerts:[]}));
global.fetch=async()=>{throw Error('offline fixture')};
require('../main');
setTimeout(()=>app.exit(2),30000);
let first=true;
app.on('browser-window-created',(_,win)=>{
  if(!first)return;first=false;
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    const js=code=>win.webContents.executeJavaScript(code);
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const overlay=()=>BrowserWindow.getAllWindows().find(w=>w!==win);
    try{
      await sleep(1500);
      await js("changeWatch('610610013',true);changeWatch('610670042',true);1");
      await sleep(300);
      assert.equal(overlay()?.isVisible()??false,false,'off by default');
      await js("$('#overlayToggle').click();1");
      await sleep(300);
      if(win.isFocused())assert.equal(overlay()?.isVisible()??false,false,'hidden while the app has focus');
      win.hide(); // the app goes to the background, as when switching to the game
      for(let i=0;i<40&&!(overlay()?.isVisible());i++)await sleep(100);
      const o=overlay();
      assert.ok(o&&o.isVisible(),'overlay shown while the app is in the background');
      assert.equal(o.isFocusable(),false);assert.equal(o.isAlwaysOnTop(),true);
      const b=o.getBounds(),area=screen.getPrimaryDisplay().workArea;
      assert.ok(b.x+b.width<=area.x+area.width && b.x+b.width>area.x+area.width-40,'right edge');
      assert.ok(b.y+b.height<=area.y+area.height && b.y+b.height>area.y+area.height-40,'bottom edge');
      for(let i=0;i<40;i++){if(await o.webContents.executeJavaScript("document.querySelectorAll('.row').length===2"))break;await sleep(100);}
      const text=await o.webContents.executeJavaScript("document.getElementById('box').innerText");
      console.log(text.replace(/\n/g,' | '));
      assert.match(text,/Odyle/);assert.match(text,/4\.499/);assert.match(text,/7\.490/);assert.match(text,/World/);
      assert.equal(await js("state.store.settings.overlay"),true);
      await js("$('#overlayToggle').click();1");await sleep(300);
      assert.equal(o.isVisible(),false,'turned off');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
