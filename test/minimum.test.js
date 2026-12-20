const assert=require('node:assert/strict');
const {minimumPrices}=require('../renderer/cost');
assert.deepEqual(minimumPrices(10000),{local:11112,world:12501});
assert.deepEqual(minimumPrices(720),{local:801,world:901});
assert.deepEqual(minimumPrices(0),{local:1,world:1});
assert.deepEqual(minimumPrices(0.8),{local:1,world:2});
assert.equal(minimumPrices(null),null);
for(let cost=0;cost<20000;cost++){
  const prices=minimumPrices(cost);
  for(const [key,keep] of [['world',8],['local',9]]){
    assert.ok(prices[key]*keep>cost*10);
    assert.ok((prices[key]-1)*keep<=cost*10);
  }
}
console.log('Minimum profitable prices passed');
