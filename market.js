'use strict';

const base = 'https://questlog.gg/aion-2/api/trpc/auctionHouse.';
const exchangeApi='https://aion2.exchange/api/';
async function exchangeServer(settings,getJson) {
  const {servers}=await getJson(exchangeApi+'servers');
  const server=servers?.find(s=>s.region.toUpperCase()===settings.region.toUpperCase() &&
    Number(s.game_server_key)===Number(settings.serverId));
  if(!server?.server_id) throw Error('Aion2.exchange üzerinde bu sunucu bulunamadı.');
  return server;
}
async function exchangeLocal(settings,getJson) {
  const api=exchangeApi;
  const server=await exchangeServer(settings,getJson);
  const local=new Map();
  let offset=0,total;
  do {
    const params=new URLSearchParams({sort:'name',order:'asc',window:'24h',limit:'100',offset:String(offset),server:String(server.server_id)});
    const page=await getJson(api+'items?'+params);
    if(!Array.isArray(page.items)||!page.items.length||Number(page.offset)!==offset||
      !Number.isSafeInteger(page.total)||page.total<1||page.total>50000)
      throw Error('Aion2.exchange ilan listesi tamamlanamadı.');
    total=page.total;
    for(const it of page.items){
      if(!it.listed || !(it.price>0) || !(it.listings>0))continue;
      local.set(it.item_key,{itemId:Number(it.item_key),minPrice:Number(it.price),
        listings:Number(it.listings),updatedAt:it.captured_at});
    }
    offset+=page.items.length;
    if(offset<total)await new Promise(resolve=>setTimeout(resolve,150));
  } while(offset<total);
  return [...local.values()];
}

async function fetchMarkets(settings, getJson, source='questlog') {
  async function rows(method) {
    const data = (await getJson(base + method))?.result?.data;
    if (!Array.isArray(data) || !data.length) throw Error('Questlog boş veya geçersiz yanıt verdi');
    return data;
  }
  const servers = await rows('getServers');
  const server = servers.find(s => s.world === false && s.serverId === Number(settings.serverId)
    && s.region === settings.region.toLowerCase());
  if (!server) throw Error('Questlog sunucuyu bulamadı');
  const worlds = servers.filter(s => s.world === true && s.region === server.region && s.race === server.race);
  if (worlds.length !== 1) throw Error('World Market eşleştirilemedi');
  const listings = s => rows('getListings?input=' + encodeURIComponent(JSON.stringify({serverId:s.serverId})));
  const localName=source==='exchange'?'Aion2.exchange':'Questlog';
  const localRequest=source==='exchange'?exchangeLocal(settings,getJson):listings(server);
  const [local, global] = await Promise.all([
    localRequest.catch(()=>{throw Error(localName+' Local fiyatları alınamadı.');}),
    listings(worlds[0]).catch(()=>{throw Error('World fiyatları Questlog’dan alınamadı.');})
  ]);
  const prices = {};
  function add(items, world) {
    let count = 0;
    for (const it of items) {
      if (!Number.isSafeInteger(it.itemId) || it.itemId <= 0 ||
          !Number.isSafeInteger(it.minPrice) || it.minPrice <= 0 || !(it.listings > 0)) continue;
      const p = prices[it.itemId] ??= {ok:true, price:null, worldPrice:null};
      if (world) Object.assign(p,{worldPrice:it.minPrice,worldListings:it.listings,worldAt:it.updatedAt},
        it.median7d>0?{worldMedian7d:it.median7d}:{});
      else Object.assign(p,{price:it.minPrice,listings:it.listings,capturedAt:it.updatedAt,onMarket:true},
        it.median7d>0?{median7d:it.median7d}:{});
      count++;
    }
    if (!count) throw Error((world || source==='questlog'?'Questlog':'Aion2.exchange')+' ilan fiyatları doğrulanamadı');
    return count;
  }
  return {source,serverCount:add(local,false),worldCount:add(global,true),worldId:worlds[0].serverId,
    at:new Date().toISOString(), prices};
}
// Lowest and highest Local listing price of the last 24 hours, from Aion2.exchange hourly snapshots.
// No public source publishes completed sales, so the hourly cheapest listing is the closest measure.
const RANGE_CHUNK=100; // the API accepts at most 100 item ids per request
async function fetchRanges(settings,getJson,ids) {
  const server=await exchangeServer(settings,getJson);
  const keys=[...new Set(ids.map(Number))].filter(n=>Number.isSafeInteger(n)&&n>0);
  const chunks=[];
  for(let i=0;i<keys.length;i+=RANGE_CHUNK) chunks.push(keys.slice(i,i+RANGE_CHUNK));
  const ranges={};
  let next=0,failed=0;
  const worker=async()=>{
    while(next<chunks.length){
      const chunk=chunks[next++];
      const params=new URLSearchParams({server:String(server.server_id),window:'24h',keys:chunk.join(',')});
      let data=null;
      for(let attempt=0;attempt<2 && !data;attempt++){
        try{data=await getJson(exchangeApi+'sparklines?'+params);}
        catch{await new Promise(resolve=>setTimeout(resolve,800));}
      }
      if(!Array.isArray(data?.sparklines)){failed++;continue;}
      for(const line of data.sparklines){
        const prices=(line.points||[]).map(p=>Number(p.price)).filter(p=>Number.isFinite(p)&&p>0);
        if(prices.length) ranges[line.item_key]={low:Math.min(...prices),high:Math.max(...prices),samples:prices.length};
      }
    }
  };
  await Promise.all([worker(),worker(),worker()]);
  if(chunks.length && failed===chunks.length) throw Error('Son 24 saat fiyatları alınamadı.');
  return {at:new Date().toISOString(),source:'Aion2.exchange',ranges};
}

// Questlog hourly points contain [timestamp, low, high, average, listings]
// for the cheapest listed unit, not completed transactions.
async function fetchItemRange(itemId, serverId, getJson) {
  if (![itemId, serverId].every(n => Number.isSafeInteger(n) && n > 0))
    throw Error('Invalid item or server');
  const input = JSON.stringify({itemId, serverId, market:'market', range:'24h'});
  const data = (await getJson(base + 'getItemHistory?input=' + encodeURIComponent(input)))?.result?.data;
  if (!Array.isArray(data?.points)) throw Error('Invalid price history');
  let low = Infinity, high = 0;
  for (const point of data.points) {
    if (!Array.isArray(point)) continue;
    const [, min, max] = point;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) continue;
    low = Math.min(low, min);
    high = Math.max(high, max);
  }
  return high ? {low, high} : null;
}
// Hourly cheapest-listing history for one item: points are [timestamp, low, high, average, listings].
const HISTORY_RANGES=['24h','7d','30d'];
async function fetchItemHistory(itemId, serverId, range, getJson) {
  if (![itemId, serverId].every(n => Number.isSafeInteger(n) && n > 0) || !HISTORY_RANGES.includes(range))
    throw Error('Invalid item, server or range');
  const input = JSON.stringify({itemId, serverId, market:'market', range});
  const data = (await getJson(base + 'getItemHistory?input=' + encodeURIComponent(input)))?.result?.data;
  if (!Array.isArray(data?.points)) throw Error('Invalid price history');
  return data.points.filter(p => Array.isArray(p) && p.length >= 2).map(p => p.slice(0, 5).map(Number));
}
// Some listed items (new artworks, sealed wings) are missing from the official dictionary.
// Questlog's item database has their name and icon.
const QUESTLOG_DB='https://questlog.gg/aion-2/api/trpc/database.getItem?input=';
const QUESTLOG_CDN='https://cdn.questlog.gg/aion-2';
const QUESTLOG_LANGS=['en','de','fr','es','pt','ja','ko'];
const SUBCATEGORY_NAMES={artwork:'Artwork',conversionresource:'Conversion Material'};
function titleCase(s){s=String(s||'');return SUBCATEGORY_NAMES[s.toLowerCase()]||s.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());}
async function fetchItemNames(ids, locale, getJson) {
  const lang=QUESTLOG_LANGS.includes(String(locale||'').slice(0,2))?String(locale).slice(0,2):'en';
  const list=[...new Set(ids.map(String))].filter(id=>/^\d{1,12}$/.test(id));
  const found={}; let next=0;
  const worker=async()=>{
    while(next<list.length){
      const id=list[next++];
      try{
        const d=(await getJson(QUESTLOG_DB+encodeURIComponent(JSON.stringify({id,language:lang})),10000))?.result?.data;
        if(!d||typeof d.name!=='string'||!d.name.trim())continue;
        const icon=typeof d.icon==='string'&&/^\/assets\/[\w/.-]+$/.test(d.icon)?QUESTLOG_CDN+d.icon.replace(/\.[^/.]+$/,'')+'.webp':'';
        found[id]={id:Number(id),name:d.name.trim().slice(0,200),image:icon,category:titleCase(d.subCategory||d.mainCategory),
          cat1:{pantheon:'Usable_001',misc:'Misc_001'}[d.mainCategory],
          tradable:d.exchangeType?d.exchangeType!=='none':undefined,nameSource:'questlog'};
      }catch{}
    }
  };
  await Promise.all([worker(),worker(),worker(),worker()]);
  return found;
}
module.exports = {fetchItemNames,fetchMarkets,fetchRanges,fetchItemRange,fetchItemHistory};
