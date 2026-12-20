const { app } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'aion-update-ui-')));
global.fetch = async () => { throw Error('offline fixture'); };
require('../main');
setTimeout(() => app.exit(2), 20000);
app.on('browser-window-created', (_, win) => {
  win.hide();
  win.webContents.once('did-finish-load', async () => {
    const js = code => win.webContents.executeJavaScript(code);
    try {
      const send = phase => win.webContents.send('update:progress', {phase, version:'0.10.0', percent:42});
      send('download');
      assert.equal(await js("document.querySelector('#appUpdate').open"), true);
      assert.equal(await js("document.querySelector('#appUpdate progress').value"), 42);
      assert.equal(await js("document.querySelector('#updateTitle').textContent"), 'Güncelleniyor…');
      assert(await js("document.querySelector('#appUpdate img').naturalWidth") > 0);
      await js("setLanguage('en')");
      send('install');
      assert.equal(await js("document.querySelector('#updateTitle').textContent"), 'Updating…');
      send('error');
      assert.equal(await js("document.querySelector('#appUpdate').open"), false);
      console.log('Update UI passed');
      app.exit(0);
    } catch (error) { console.error(error); app.exit(1); }
  });
});
