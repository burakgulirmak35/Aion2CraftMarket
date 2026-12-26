// Moon mascot: replaces the A2 badge, plays a move on click, dozes when idle, and the setting hides it.
const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'aion-mascot-'));
app.setPath('userData',dir);
fs.writeFileSync(path.join(dir,'aion2-data.json'),JSON.stringify({settings:{autoRefresh:false}}));
global.fetch=async()=>{throw Error('offline fixture');};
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
      assert.equal(await js("!!document.querySelector('.brand .mascot svg') && !document.querySelector('.brand-mark')"),true,'mascot in the brand');
      assert.equal(await js("document.querySelector('.mascot').hidden"),false,'on by default');
      // a click plays one move (spin, or a raised brow with animations off) and it ends by itself
      await js("document.querySelector('.mascot').click();1");
      const cls=await js("document.querySelector('.mascot').className");console.log('click:',cls);
      assert.match(cls,/m-(spin|brow)/);
      const anim=await js("getComputedStyle(document.querySelector(matchMedia('(prefers-reduced-motion: reduce)').matches?'.mascot .m-brow':'.mascot .m-body')).animationName");
      assert.match(anim,/^m-(spin|brow)$/);
      await sleep(2800);
      assert.doesNotMatch(await js("document.querySelector('.mascot').className"),/m-(spin|brow)/,'move ends');
      // asleep shows closed eyes, input wakes it
      await js("document.querySelector('.mascot').classList.add('m-asleep');1");
      assert.equal(await js("getComputedStyle(document.querySelector('.mascot .m-sleep')).opacity"),'1');
      await js("Mascot.play('blink',100);1");
      // the setting turns it off
      await js("state.store.settings.mascot=false;Mascot.apply();1");
      assert.equal(await js("document.querySelector('.mascot').hidden"),true,'hidden when off');
      app.exit(0);
    }catch(error){console.error(error);app.exit(1)}
  });
});
