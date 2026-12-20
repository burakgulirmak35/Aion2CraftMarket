const assert = require('assert');
const { fetchItemNames } = require('../market.js');
// Made-up Questlog answers for items missing from the official dictionary.
const db = {
  '1': { name: 'Artwork: Test', mainCategory: 'pantheon', subCategory: 'artwork', exchangeType: 'exchangeable' },
  '2': { name: 'Sealed Test Wings', icon: '/assets/Game/UI/Icon_A.Icon_A', mainCategory: 'misc', subCategory: 'conversionresource', exchangeType: 'none' },
  '3': { name: '' }
};
const urls = [];
const getJson = async (url) => {
  urls.push(url);
  const input = JSON.parse(decodeURIComponent(url.split('input=')[1]));
  if (input.id === '4') throw Error('HTTP 500');
  return { result: { data: db[input.id] || null } };
};
fetchItemNames(['1', '2', '3', '4', 'x', '1'], 'de-DE', getJson).then(found => {
  assert.deepStrictEqual(Object.keys(found).sort(), ['1', '2']);
  assert.strictEqual(found['1'].name, 'Artwork: Test');
  assert.strictEqual(found['1'].category, 'Artwork'); assert.strictEqual(found['1'].cat1, 'Usable_001'); assert.strictEqual(found['1'].image, '');
  assert.strictEqual(found['2'].image, 'https://cdn.questlog.gg/aion-2/assets/Game/UI/Icon_A.webp');
  assert.strictEqual(found['2'].category, 'Conversion Material'); assert.strictEqual(found['2'].tradable, false);
  assert.strictEqual(urls.length, 4, 'bad ids and duplicates are not requested');
  assert(urls.every(u => u.includes('%22language%22%3A%22de%22')));
  console.log('item names: all tests passed');
});
