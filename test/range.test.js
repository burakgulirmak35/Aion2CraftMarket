// 24 hour low/high from Aion2.exchange sparklines (mocked network).
const assert = require('assert');
const { fetchRanges } = require('../market');

(async () => {
  const calls = [];
  const getJson = async url => {
    calls.push(url);
    if (url.endsWith('/servers')) return { servers: [{ server_id: 11316, game_server_key: 1316, region: 'EU' }] };
    const keys = new URL(url).searchParams.get('keys').split(',');
    assert.ok(keys.length <= 100, 'at most 100 ids per request');
    return { sparklines: keys.map(k => ({ item_key: Number(k), points: k === '7' ? [] : [{ price: 300 }, { price: null }, { price: 120 }, { price: 450 }] })) };
  };
  const ids = Array.from({ length: 250 }, (_, i) => i + 1);
  const r = await fetchRanges({ region: 'EU', serverId: 1316 }, getJson, [...ids, '3', 'x']);
  assert.strictEqual(calls.filter(u => u.includes('sparklines')).length, 3, '250 ids -> 3 requests');
  assert.deepStrictEqual(r.ranges[1], { low: 120, high: 450, samples: 3 });
  assert.strictEqual(r.ranges[7], undefined, 'no points, no range');
  assert.strictEqual(Object.keys(r.ranges).length, 249);

  await assert.rejects(fetchRanges({ region: 'EU', serverId: 1316 }, async url => {
    if (url.endsWith('/servers')) return { servers: [{ server_id: 1, game_server_key: 1316, region: 'EU' }] };
    throw Error('down');
  }, [1]), /alınamadı/);
  console.log('24h range tests passed');
})().catch(e => { console.error(e); process.exit(1); });
