const {BrowserWindow} = require('electron');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const number = s => /^[+−-]?(?:\d{1,3}(?:[., ]\d{3})+|\d+)%?$/.test(s) ?
  Number(s.replace(/[., %]/g,'').replace('−','-')) : null;

function parse(text) {
  const lines = text.split(/\s*\n\s*|\t/).map(s=>s.trim()).filter(Boolean);
  const start = lines.indexOf('Margin');
  if(start<0 || !text.includes('Prices from Bakarma.')) return [];
  const rows=[];
  for(let i=start+1;i<lines.length-4;i++){
    if(!/^(Armorsmithing|Blacksmithing|Handicrafting|Housing|Alchemy|Cooking)$/.test(lines[i])) continue;
    const [cost,sale,profit,margin]=lines.slice(i+1,i+5).map(number);
    if([cost,sale,profit,margin].includes(null)||!lines[i+4].endsWith('%')||Math.abs(sale-cost-profit)>2) continue;
    const detail=lines[i-1].includes('success')||lines[i-1].includes('Lv ');
    rows.push({name:lines[i-(detail?2:1)],detail:detail?lines[i-1]:'',job:lines[i],cost,sale,profit,margin});
  }
  return rows;
}
async function fetchPage(page) {
  if(!Number.isInteger(page)||page<1||page>100) throw Error('Geçersiz sayfa');
  const win=new BrowserWindow({show:false,width:1600,height:1000,webPreferences:{
    sandbox:true,contextIsolation:true,nodeIntegration:false,partition:'questlog',backgroundThrottling:false
  }});
  const wc=win.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.session.setPermissionRequestHandler((a,b,cb)=>cb(false));
  wc.on('will-navigate',e=>e.preventDefault());
  const timer=setTimeout(()=>{if(!win.isDestroyed())win.destroy()},45000);
  try {
    await win.loadURL('https://questlog.gg/aion-2/en-nc/crafting?server=1316&page='+page);
    let last='';
    for(let i=0;i<35;i++){
      await sleep(950);
      const text=await wc.executeJavaScript("document.querySelector('main')?.innerText || ''");
      const rows=parse(text);
      if(rows.length && text===last) return {rows,page,at:Date.now()};
      last=text;
    }
    throw Error('Bakarma tablosu okunamadı.');
  } finally {clearTimeout(timer); if(!win.isDestroyed())win.destroy()}
}
module.exports={fetchPage,parse};
