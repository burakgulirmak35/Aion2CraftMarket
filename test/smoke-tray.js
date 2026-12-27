// The window's X hides the app to the tray instead of quitting; Quit from the tray (app.quit) closes it.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-tray-'));
app.setPath('userData',dir);
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false}}));
global.fetch=()=>Promise.reject(Error('offline fixture'));
require('../main');
setTimeout(()=>app.exit(2),30000);
let n=0;
app.on('browser-window-created',(_,win)=>{
  if(n++)return;
  win.hide();
  win.webContents.once('did-finish-load',async()=>{
    try{
      win.close();
      await new Promise(r=>setTimeout(r,500));
      assert.equal(win.isDestroyed(),false,'X keeps the app running');
      assert.equal(win.isVisible(),false,'window hidden to the tray');
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'aion2-data.json'),'utf8')).trayHintShown,true,'tray hint shown once');
      let quit=false;
      app.once('will-quit',e=>{quit=true;e.preventDefault();});
      app.quit();
      await new Promise(r=>setTimeout(r,500));
      assert.equal(quit,true,'Quit closes the app');
      console.log('tray ok');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
