const { app } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'aion-gear-'));
app.setPath('userData', dir);
const cases = [['Equip_Weapon','110120021'], ['Equip_Armor','210120021'], ['Equip_Accessory','310130013']];
const prices = Object.fromEntries(cases.map(([,id]) => [id, {price:12345, worldPrice:23456, ok:true}]));
const seed = require('../data/seed.json');
for (const [,id] of cases) {
  for (const {itemId} of seed.recipes[id][0].ingredients) prices[itemId] = {price:10, ok:true};
}
fs.writeFileSync(path.join(dir, 'aion2-data.json'), JSON.stringify({
  settings: {autoRefresh:false}, questPrices: {'EU-1316': {at:new Date().toISOString(), prices}}
}));
global.fetch = async () => { throw Error('offline fixture'); };
require('../main');
setTimeout(() => app.exit(2), 30000);
app.on('browser-window-created', (_, win) => {
  win.hide();
  win.webContents.once('did-finish-load', async () => {
    const js = code => win.webContents.executeJavaScript(code);
    try {
      await js(`new Promise(resolve => {
        const timer = setInterval(() => {
          if (state.market.has('110120021') && document.querySelector('.cat')) {
            clearInterval(timer); document.querySelector('.welcome-btn')?.click(); resolve(true);
          }
        }, 50);
      })`);
      for (const [group,id] of cases) {
        const count = Object.keys(seed.recipes).filter(key => key.startsWith(id.slice(0,2))
          && seed.recipes[key].some(r => r.type === 'craft' && r.ingredients.length)).length;
        assert.equal(await js(`Number([...document.querySelectorAll('.cat')].find(el =>
          el.querySelector('.grow').textContent === groupLabels()['${group}']).querySelector('.cnt').textContent)`), count);
        const result = await js(`(() => {
          $('#searchInput').value = '';
          setTab('craft');
          [...document.querySelectorAll('.cat .grow')].find(el => el.textContent === groupLabels()['${group}']).click();
          const popup = !!document.querySelector('#modalRoot .category-popup') && document.querySelector('#modalRoot .modal h2').textContent.startsWith(groupLabels()['${group}']);
          closeModal();
          const name = item('${id}').name;
          $('#searchInput').value = name;
          doSearch();
          [...document.querySelectorAll('#searchResults li')].find(el => el.textContent.includes(name)).click();
          const box = $('#canvasWrap').getBoundingClientRect(), root = $('#tree .root').getBoundingClientRect();
          const names = [...document.querySelectorAll('#tree .card-name')].map(el => el.textContent);
          const ingredients = recipesOf('${id}')[0].ingredients;
          return [popup, state.rootId, root.top >= box.top && root.bottom <= box.bottom,
            ingredients.every(g => names.includes(item(g.itemId).name)), priceOf('${id}'),
            !!$('#tree .method'), $('#tree .root .card-prices').textContent];
        })()`);
        console.log(group, count, result[6]);
        assert.deepEqual(result.slice(0,6), [true,id,true,true,12345,true]);
        assert.ok(await js("$('#tree .method').classList.contains('best')"));
        assert.match(result[6].replace(/\D/g,''), /23456/);
      }
      assert.ok(await js(`(() => {
        setTab('search');
        $('#searchInput').value = 'greatsword'; doSearch();
        return $('#searchResults').textContent.includes(item('110120021').name);
      })()`));
      assert.ok(await js(`(() => {
        openItem('110120021');
        const count = document.querySelectorAll('#tree .method').length;
        $('#tree .expand-btn').click();
        return document.querySelectorAll('#tree .method').length > count;
      })()`));
      assert.equal(await js("sidebarGroup(item('510126003'))"), 'Usable_001');
      assert.equal(await js("sidebarGroup({id:110000000, cat1:'Equip_Weapon'})"), null);
      console.log('gear tree smoke passed');
      app.exit(0);
    } catch (err) { console.error(err); app.exit(1); }
  });
});
