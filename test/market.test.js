const assert=require('node:assert/strict');
const {fetchMarkets}=require('../market');
const settings={region:'EU',serverId:1316};
const servers=[
  {serverId:1316,region:'eu',race:1,world:false},
  {serverId:73,region:'eu',race:2,world:true},
  {serverId:63,region:'eu',race:1,world:true}
];
const get=async url=>{
  const id=JSON.parse(new URL(url).searchParams.get('input'))?.serverId;
  assert.ok(!id||[63,1316].includes(id));
  const row=(itemId,minPrice)=>({itemId,minPrice,listings:1});
  return {result:{data:!id?servers:id===63?[row(1,666),row(2,777)]:[row(1,990),row(3,2),row(4,0)]}};
};
(async()=>{
 const m=await fetchMarkets(settings,get);
 assert.equal(m.worldId,63);
 assert.equal(m.prices[1].price,990);
 assert.equal(m.prices[1].worldPrice,666);
 assert.equal(m.prices[2].price,null);
 assert.equal(m.prices[3].worldPrice,null);
 assert.equal(m.prices[4],undefined);
 await assert.rejects(fetchMarkets({...settings,region:'NAE'},get));
 await assert.rejects(fetchMarkets(settings,async u=>u.includes('getListings')?{result:{data:[]}}:get(u)));
 console.log('Questlog tests passed');
})();
