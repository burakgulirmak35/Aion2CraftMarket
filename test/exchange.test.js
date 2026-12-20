const assert=require('node:assert/strict');
const {fetchMarkets}=require('../market');
const settings={region:'EU',serverId:1316};
const seen=[];
async function get(url){
  const {hostname,pathname,searchParams}=new URL(url);
  if(hostname==='aion2.exchange'){
    if(pathname==='/api/servers') return {servers:[{region:'EU',game_server_key:1316,server_id:11316}]};
    assert.equal(searchParams.get('server'),'11316');
    const offset=Number(searchParams.get('offset'));
    seen.push(offset);
    return {offset,total:2,items:[{item_key:1+offset,listed:true,price:100+offset,listings:2}]};
  }
  if(pathname.endsWith('getServers'))return {result:{data:[{serverId:1316,region:'eu',race:1,world:false},{serverId:63,region:'eu',race:1,world:true}]}};
  assert.equal(JSON.parse(searchParams.get('input')).serverId,63);
  return {result:{data:[{itemId:1,minPrice:200,listings:3}]}};
}
(async()=>{
  const r=await fetchMarkets(settings,get,'exchange');
  assert.deepEqual(seen,[0,1]);
  assert.equal(r.source,'exchange');
  assert.equal(r.prices[1].price,100);
  assert.equal(r.prices[1].worldPrice,200);
  assert.equal(r.prices[2].worldPrice,null);
  await assert.rejects(fetchMarkets(settings,u=>u.includes('getListings')?Promise.reject(Error('offline')):get(u),'exchange'),/World/);
  console.log('Exchange + Questlog tests passed');
})();
