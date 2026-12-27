/* Aion2 Craft Market - renderer */
'use strict';

const state = {
  store: null,
  servers: [],
  rootId: null,
  selectedId: null,
  expanded: new Set(),   // tree paths of expanded ingredient nodes
  market: new Map(),

  tab: 'cats',
  categories: [],

  group: null,
  cat2: null,
  listLimit: 200
};

let METHOD_TYPES,SOURCE_TYPES,WHERE_TR,WHERE_LONG,SOURCE_LABELS_TR;
const MAX_DEPTH=8;
function refreshLabels(){
METHOD_TYPES = {
  craft: 'Craft',
  convert: uiText("Dönüşüm"),
  npc: uiText("NPC'den satın al"),
  other: uiText("Diğer")
};
SOURCE_TYPES = {
  drop: 'Drop', npc: 'NPC', gather: uiText("Toplama"), quest: uiText("Görev"), chest: uiText("Sandık"), craft: 'Craft', other: uiText("Diğer")
};

// Market taxes are fixed in the game: server market 10%, World Market 20%.

WHERE_TR = { server: 'Server', world: 'World', npc: 'NPC', gather: uiText("Toplama") };
WHERE_LONG = { server: 'Server market', world: 'World Market', npc: 'NPC', gather: uiText("Topla (bedava)") };
SOURCE_LABELS_TR = { 'Crafting': 'Craft', 'Gathering': uiText("Toplama"), 'Merchant NPC': uiText("NPC tüccar"), 'Monster Drop': 'Drop', 'Drop': 'Drop', 'Quest': uiText("Görev"), 'Quest Reward': uiText("Görev ödülü"), 'Chest': uiText("Sandık"), 'Reward Chest': uiText("Sandık"), 'Conversion': uiText("Dönüşüm"), 'Looted from monsters': uiText("Canavar drop"), 'Trade Shop': uiText("Takas dükkanı"), 'Substance Morph': uiText("Dönüşüm"), 'Sanctuary': uiText("Sığınak"), 'Expedition': uiText("Sefer"), 'Field event': uiText("Alan etkinliği"), 'Achievements': uiText("Başarım"), 'Hidden Cube': uiText("Gizli küp"), 'Daeva Pass': 'Daeva Pass', 'Growth Support': uiText("Gelişim desteği") };
}
refreshLabels();
const srcLabel = (s) => (s.label && (SOURCE_LABELS_TR[s.label] || s.label)) || SOURCE_TYPES[s.type] || s.type;

// ---------- helpers ----------
const $ = (s) => document.querySelector(s);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const fmt = (n) => (n == null || !isFinite(n)) ? '—' : Math.round(n).toLocaleString(uiText("tr-TR"));
const errText = (e) => uiError(String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': /, '').replace(/^(TypeError|Error): /, ''));
const uid = () => Math.random().toString(36).slice(2, 10);
function toast(msg,warning=false) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('notice',warning); t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), warning?6500:2600);
}
function item(id) {
  return state.store.items[String(id)] || { id, name: `#${id}`, image: '', grade: '', category: '' };
}
function iconEl(it, cls = '') {
  const img = h('img', { class: `icon ${cls} bgrade-${it.grade || 'none'}`, alt: '', draggable: 'false' });
  const primary = /^https:\/\//.test(it.image || '') ? it.image : '';
  const fallback = /^\d{9}$/.test(it.id) ? 'https://aion2hub.com/api/icon/items/' + it.id : '';
  // NC's dictionary uses the wrong filename case for Heroic Resilience.
  // Carpentry Master has null.png. Use the same skill's Expert art until NC supplies Master.
  const resources = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/';
  let source = primary;
  if (String(it.id) === '531110012' && (!primary || primary === resources + 'icon_Divine_Power.png')) {
    source = resources + 'Icon_Divine_Power.png';
  }
  if (String(it.id) === '533380004' && (!primary || primary.endsWith('/null.png'))) {
    source = resources + 'Icon_Item_Craft_Elevate_Housing_lv3_01.png';
    img.title = (it.name || 'Carpentry Upgrade: Master') + ' · ' + uiText('Geçici ikon (Expert)');
  }
  if (source && fallback && source !== fallback) {
    img.addEventListener('error', () => { img.src = fallback; }, { once: true });
  }
  if (source || fallback) {
    if (cls === 'sm') img.loading = 'lazy';
    img.src = source || fallback;
  }
  return img;
}
function serverKey() { const s = state.store.settings; return `${s.region}-${s.serverId}`; }
function useQuest() { return state.store.settings.priceSource === 'questlog'; }

function savedMarket() {
  return useQuest() ? state.store.questPrices?.[serverKey()] : null;
}
function sourceKey(){return serverKey() + ':' + state.store.settings.priceSource}
function resetMarket(){
  $('#suggestPopup').hidden = true;
  state.market.clear();
  profitState.rows=null; profitState.at=null; profitState.open.clear();
  loadSavedPrices();
  if (typeof onPricesLoaded === 'function') onPricesLoaded();
}
async function loadQuest(){
  try { await ensureFreshPrices(); }
  catch(e) { toast(uiText("Fiyatlar güncellenemedi. ")+(savedMarket()?uiText("Son kayıt gösteriliyor. "):'')+errText(e)); }
  renderTree(); renderDetail(); updatePriceStamp(); refreshList();
}
function recipesOf(id) { return state.store.recipes[String(id)] || []; }
function sourcesOf(id) { return state.store.sources[String(id)] || []; }
function manualPrice(id) {
  const m = state.store.manualPrices[serverKey()] || {};
  const v = m[String(id)];
  return v == null || v === '' ? null : Number(v);
}
function marketPrice(id) {
  const r = state.market.get(String(id));
  return r && r.ok && r.price != null ? r.price : null;
}

function serverPrice(id) {
  const m = manualPrice(id);
  if (m != null) return m;
  return useQuest() ? marketPrice(id) : null;
}
// Lowest and highest Local price of the last 24 hours (hourly cheapest listing, Aion2.exchange).
function range24h(id) {
  if (!useQuest()) return null;
  return state.store.priceRanges?.[serverKey()]?.ranges?.[String(id)] || null;
}
function rangeTitle() {
  const saved = state.store.priceRanges?.[serverKey()];
  return uiText("Son 24 saatte saatlik en ucuz Local ilan fiyatının en düşüğü ve en yükseği (Aion2.exchange). Oyun tamamlanan satışları yayınlamıyor.")
    + (saved ? ' · ' + new Date(saved.at).toLocaleString(uiText("tr-TR")) : '');
}
function rangeText(id) {
  const r = range24h(id);
  return r ? `${fmt(r.low)} – ${fmt(r.high)}` : '—';
}
function listingsOf(id) {
  const mk = state.market.get(String(id));
  return mk && mk.ok && mk.listings != null ? mk.listings : null;
}

// World prices always come from Questlog; prices typed in by hand in older versions are ignored.
function manualWorldPrice() { return null; }
function marketWorldPrice(id) {
  const r = state.market.get(String(id));
  return r && r.ok && r.worldPrice != null ? r.worldPrice : null;
}
function worldPrice(id) {
  const m = manualWorldPrice(id);
  if (m != null) return m;
  return useQuest() ? marketWorldPrice(id) : null;
}
// Buying: cheapest of server and World Market
function priceOf(id) {
  const a = serverPrice(id), b = worldPrice(id);
  if (a == null) return b;
  return b == null ? a : Math.min(a, b);
}
function buyWhere(id) {
  const a = serverPrice(id), b = worldPrice(id);
  if (a == null && b == null) return null;
  if (a == null) return 'world';
  if (b == null) return 'server';
  return b < a ? 'world' : 'server';
}
function bestSell(id) {
  return CostEngine.saleOptions(serverPrice(id), worldPrice(id)).best;
}
async function patch(p) { state.store = await window.api.patchStore(p); }

// ---------- servers ----------
function renderServerSelect() {
  const sel = $('#serverSelect');
  sel.replaceChildren();
  const groups = { 1: 'Elyos', 2: 'Asmodian' };
  for (const race of [1, 2]) {
    const og = h('optgroup', { label: groups[race] });
    for (const s of state.servers.filter(x => Number(x.raceId) === race)) {
      og.append(h('option', { value: s.serverId, text: s.serverName }));
    }
    sel.append(og);
  }
  sel.value = String(state.store.settings.serverId);
  $('#regionSelect').value = state.store.settings.region;

}

async function onServerChange(e) {
  const region = $('#regionSelect').value;
  let serverId = Number($('#serverSelect').value);
  if (e && e.target && e.target.id === 'regionSelect') {
    state.servers = await window.api.listServers(region).catch(() => []);
    if (!state.servers.some(x => Number(x.serverId) === serverId)) serverId = Number(state.servers[0]?.serverId || 0);
  }
  await patch({ settings: { region, serverId } });
  resetMarket();
  renderAll(); refreshList();
  if (useQuest()) loadQuest();
}

// ---------- search ----------
let searchTimer = null;
function onSearchInput() {
  if (state.tab !== 'search' && $('#searchInput').value.trim()) setTab('search');
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { state.listLimit = 200; doSearch(); }, 250);
}
function isMaterial(it) {
  if (it.cat1 && it.cat1 !== 'Misc_001') return false;
  const label = state.categories.find(c=>c.id==='Misc_001')?.child?.find(c=>c.id==='CraftResource')?.name;
  if (it.category && (it.category==='Crafting Material' || it.category===label)) return true;
  // Offline seed and localized dictionaries without the official category metadata.
  return /^(6105[137]|6107[1-4]|6305[1-57]|6307[1-4]|65059|6605[13])/.test(String(it.id));
}
function isTracked(it) {
  if(isMaterial(it)) return true;
  if(it.cat1) return it.cat1==='Usable_001';
  // Only known consumption families for offline seed entries without category metadata.
  return /^(510[1678]|511[03]|5135|5301|5310)/.test(String(it.id));
}
function materialIds(){
  const ids=new Set();
  const visit=id=>{
    for(const recipe of recipesOf(id)) for(const g of recipe.ingredients||[]){
      const key=String(g.itemId);
      if(!ids.has(key)){ids.add(key);visit(key);}
    }
  };
  for(const id of Object.keys(state.store.recipes)) if(recipeBrowserGroup(item(id)))visit(id);
  return ids;
}
function passFilters(it) {
  if ($('#fCraft').checked && !recipesOf(it.id).length) return false;
  if ($('#fTrade').checked && it.tradable === false) return false;
  return true;
}
function itemRow(it) {
  const craft = recipesOf(it.id).length;
  const mp = priceOf(it.id);
  return h('li', { onclick: () => openItem(it.id), class: String(it.id) === String(state.rootId) ? 'active' : '' },
    iconEl(it, 'sm'),
    h('div', { class: 'li-main' }, h('div', { class: `grade-${it.grade}`, text: it.name }),
      h('div', { class: 'meta', text: [it.category, it.tradable === false ? uiText("takas edilemez") : ''].filter(Boolean).join(' · ') })),
    h('div', { class: 'li-side' }, craft ? h('span', { class: 'mini-tag', title: `${craft}${uiText(" yapım yöntemi")}`, text: 'Craft' }) : null,
      mp != null ? h('span', { class: 'meta', text: fmt(mp) }) : null));
}
function renderList(items, title, total) {
  const list = $('#searchResults');
  $('#resultsTitle').textContent = title;
  const filtered = items.filter(passFilters);
  if (!filtered.length) { list.replaceChildren(h('li', { class: 'empty', text: uiText("Sonuç yok.") })); return; }
  const shown = filtered.slice(0, state.listLimit);
  const rows = shown.map(itemRow);
  if (filtered.length > shown.length) rows.push(h('li', { class: 'more', text: `+${filtered.length - shown.length}${uiText(" item daha göster")}`, onclick: () => { state.listLimit += 300; refreshList(); } }));
  list.replaceChildren(...rows);
  $('#resultsTitle').textContent = `${title} (${(total ?? filtered.length).toLocaleString(uiText("tr-TR"))})`;
}
function sortItems(arr) {
  return arr.sort((a, b) => (recipesOf(b.id).length ? 1 : 0) - (recipesOf(a.id).length ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
}
function doSearch(){ refreshList(); }
const gearIcons = { Equip_Weapon: '⚔️', Equip_Armor: '🛡️', Equip_Accessory: '💍' };
const gearPrefixes = { 11: 'Equip_Weapon', 21: 'Equip_Armor', 31: 'Equip_Accessory' };
function equipmentGroup(it) {
  const id = String(it.id);
  const category = it.cat1 || state.catalog?.get(id)?.cat1;
  if (category) return Object.hasOwn(gearIcons, category) ? category : null;
  return /^\d{9}$/.test(id) ? gearPrefixes[id.slice(0, 2)] : null;
}
function recipeBrowserGroup(it) {
  const gear = equipmentGroup(it);
  if (gear) return recipesOf(it.id).some(r => r.type === 'craft' && r.ingredients?.length) ? gear : null;
  if (!isTracked(it)) return null;
  return isMaterial(it) ? 'materials' : 'Usable_001';
}
function sidebarGroup(it) {
  if (state.tab === 'craft' && !recipesOf(it.id).length) return null;
  return recipeBrowserGroup(it);
}
function refreshList() {
  const query = $('#searchInput').value.trim().toLowerCase();
  const items = Object.values(state.store.items).filter(it => {
    const group = sidebarGroup(it);
    return group && (!state.group || state.group === group)
      && (!state.cat2 || it.category === state.cat2)
      && (!query || String(it.name || '').toLowerCase().includes(query));
  });
  renderList(sortItems(items), state.cat2 || groupLabels()[state.group] || uiText("Tümü"));
}
function renderCatTree(){
  const box=$('#catTree');
  box.hidden=state.tab==='search';
  if(box.hidden)return;
  const counts=new Map();
  const totals = new Map();
  const labels = groupLabels();
  for(const it of Object.values(state.store.items)){
    const group = sidebarGroup(it);
    if (!group || !passFilters(it)) continue;
    totals.set(group, (totals.get(group) || 0) + 1);
    if (group !== 'Usable_001') continue;
    if(it.category)counts.set(it.category,(counts.get(it.category)||0)+1);
  }
  const children=state.categories.find(c=>c.id==='Usable_001')?.child||[];
  const names=new Set([...children.map(ch=>ch.name),...counts.keys()]);
  function row(name,count,group='Usable_001'){
    const icon = gearIcons[group] || (group === 'materials' ? '⛏' : '🧪');
    return h('div',{class:'cat'+(name?' sub':''),onclick:()=>openCategoryPopup(group,name)},name?null:h('span',{class:'cat-ic',text:icon}),
      h('span',{class:'grow',text:name || labels[group]}),
      h('span',{class:'cnt',text:count.toLocaleString(uiText("tr-TR"))}));
  }
  const groups = ['materials', ...Object.keys(gearIcons), 'Usable_001'];
  box.replaceChildren(...groups.map(group => row(null, totals.get(group) || 0, group)),
    ...[...names].filter(n=>counts.has(n)).map(n=>row(n,counts.get(n))));
}
// Items of one category in a popup; the sidebar list is only used by the search tab.
function openCategoryPopup(group, name) {
  const all = sortItems(Object.values(state.store.items).filter(it => sidebarGroup(it) === group && (!name || it.category === name) && passFilters(it)));
  const search = h('input', { type: 'search', placeholder: uiText("Bu kategoride ara") });
  const list = h('ul', { class: 'item-list category-list' });
  let limit = 200;
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const found = q ? all.filter(it => String(it.name || '').toLowerCase().includes(q)) : all;
    if (!found.length) { list.replaceChildren(h('li', { class: 'empty', text: uiText("Sonuç yok.") })); return; }
    const rows = found.slice(0, limit).map(it => { const li = itemRow(it); li.addEventListener('click', closeModal); return li; });
    if (found.length > limit) rows.push(h('li', { class: 'more', text: `+${found.length - limit}${uiText(" item daha göster")}`, onclick: () => { limit += 300; draw(); } }));
    list.replaceChildren(...rows);
  };
  search.addEventListener('input', () => { limit = 200; draw(); });
  modal(`${name || groupLabels()[group]} (${all.length.toLocaleString(uiText("tr-TR"))})`, h('div', { class: 'category-popup' }, search, list),
    [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  draw();
}
function setTab(tab){
  state.tab=tab;state.group=null;state.cat2=null;state.listLimit=200;
  $('.sidebar').classList.toggle('cats-only',tab!=='search');
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  $('#searchInput').placeholder=uiText("Ürün veya malzeme ara");
  renderCatTree();refreshList();
}
// ---------- tree ----------
function openItem(id) {
  state.rootId = String(id);
  state.selectedId = String(id);
  state.expanded = new Set();
  state.collapsed = new Set();
  renderAll();
  const wrap = $('#canvasWrap');
  wrap.scrollTo({ left: 0, top: 0 });
  // Keep the root visible even when equipment has many ingredients.
  const root = $('#tree .root');
  if (root && equipmentGroup(item(id))) {
    const rect = root.getBoundingClientRect();
    wrap.scrollTop = rect.top - wrap.getBoundingClientRect().top + (rect.height - wrap.clientHeight) / 2;
  }
  if (useQuest()) loadQuest();
}

// ---------- Substance Morph ----------
// Routes live in data/morph.json: inputQty of input -> outputQty of output (e.g. 1 Fresh Targena -> 3 Targena).
// They count as an extra way to obtain the output in every cost calculation.
state.morphs = new Map(); // output id -> [route]
state.collapsed = new Set(); // tree paths of morphable items the user closed
async function loadMorphs() {
  const routes = await window.api.morphRoutes().catch(() => []);
  state.morphs = new Map();
  for (const r of routes || []) {
    const route = { output: String(r.output), input: String(r.input), inputQty: Math.max(1, Number(r.inputQty) || 1),
      outputQty: Math.max(1, Number(r.outputQty) || 1), level: r.level || null, bound: !!r.bound };
    if (!state.morphs.has(route.output)) state.morphs.set(route.output, []);
    state.morphs.get(route.output).push(route);
  }
}
function morphInputIds() { return new Set([...state.morphs.values()].flat().map(r => r.input)); }
// Store recipes plus morph routes, for the cost engine only (morphs are not editable recipes).
// Equipment crafts can fail and lose every material. The setting is the success rate in percent;
// the default (20%) means 4 failures and success on the 5th try, so one item costs 5 attempts.
const GEAR_SUCCESS_DEFAULT = 20;
function gearSuccessRate() {
  const v = Number(state.store.settings.gearCraftSuccess);
  return v > 0 && v <= 100 ? v : GEAR_SUCCESS_DEFAULT;
}
function gearAttempts() { return 100 / gearSuccessRate(); }
function withAttempts(recipes) {
  const k = gearAttempts();
  if (k === 1) return recipes;
  const all = {};
  for (const [id, list] of Object.entries(recipes)) {
    const gear = /^\d{9}$/.test(id) && equipmentGroup(item(id));
    all[id] = gear ? list.map(r => r.type === 'craft' ? { ...r, attempts: k } : r) : list;
  }
  return all;
}
function engineRecipes() {
  if (!state.morphs.size) return withAttempts(state.store.recipes);
  const all = withAttempts(state.store.recipes);
  for (const [id, routes] of state.morphs) {
    all[id] = [...(all[id] || []), ...routes.map(r => ({ id: 'morph:' + r.input, type: 'convert', name: 'Substance Morph', morph: true,
      outputQty: r.outputQty, bound: !!r.bound, fee: 0, ingredients: [{ itemId: r.input, qty: r.inputQty }] }))];
  }
  return all;
}
// Methods drawn in the crafting tree: saved recipes plus morph routes (read-only).
function treeRecipes(id) {
  return [...recipesOf(id), ...(engineRecipes()[String(id)] || []).filter(r => r.morph)];
}
function isMorphRecipe(recipeId) { return String(recipeId || '').startsWith('morph:'); }
function fill(key, vars) { return Object.entries(vars).reduce((t, [k, v]) => t.replaceAll('{' + k + '}', v), uiText(key)); }

// Arrow card: buy the item directly or buy the morph input and morph it. Shown even when prices are missing.
function morphHint(id) {
  const routes = state.morphs.get(String(id));
  if (!routes) return null;
  const name = item(id).name;
  const place = where => where === 'server' ? 'Local' : WHERE_TR[where] || '';
  const direct = buyPrice(id);
  const options = routes.map(r => {
    const p = buyPrice(r.input);
    return { ...r, name: item(r.input).name, unit: p == null ? null : p * r.inputQty / r.outputQty, where: buySource(r.input) };
  });
  const priced = options.filter(o => o.unit != null).sort((a, b) => a.unit - b.unit);
  const best = priced[0] || null;
  const better = best != null && (direct == null || best.unit < direct);
  const comparable = best != null && direct != null;
  const action = better ? fill("{name} al ve Morph yap", { name: best.name })
    : direct != null ? fill("Doğrudan {name} al", { name }) : uiText("Morph ile elde edilebilir");
  let reason;
  if (!comparable) reason = uiText("Fiyat eksik, karşılaştırma yapılamadı.");
  else if (Math.abs(direct - best.unit) < 0.5) reason = uiText("Fiyatlar eşit. Morph gerekmez.");
  else reason = fill("{name} adet başına {diff} Kina daha ucuz", { name: better ? best.name : name, diff: fmt(Math.abs(direct - best.unit)) });
  const line = (label, value, selected) => h('div', { class: 'morph-price' + (selected ? ' selected-price' : '') },
    h('span', { text: label }), h('span', { text: value == null ? uiText("fiyat yok") : fmt(value) }));
  return h('div', { class: 'morph-hint' + (better ? ' better' : '') },
    h('strong', { text: '→ ' + action }),
    line(name + (direct != null ? ' · ' + place(buySource(id)) : ''), direct, comparable && !better),
    options.map(o => line(`${o.name} ×${o.inputQty} → ${name} ×${o.outputQty}${o.where ? ' · ' + place(o.where) : ''}`, o.unit, better && o === best)),
    h('div', { class: 'morph-saving', text: reason }),
    h('small', { text: uiText("Fiyatlar adet başına. ") + options.map(o => 'Morph' + (o.level ? ' Lv ' + o.level : '') + ' · ' + o.inputQty + ' → ' + o.outputQty).join(' · ') }),
    better && best.bound ? h('small', { text: uiText("Morph bağlı (bound) item verir. Tarifin bağlı malzeme kabul ettiğini kontrol et.") }) : null);
}

// ---------- possible RMT ----------
// Very few listings at a price far above what the item should cost: often listed for real-money trading,
// not for players. The expected price is the lowest of the 7 day median, the other market, the last 24 hours
// and the crafting cost.
// Possible RMT: only items listed above 10,000,000 Kinah, with at most 2 listings, at least 50% above their
// average (the 7 day median on that market; without one, the cheapest other reference).
const RMT_MAX_LISTINGS = 2, RMT_RATIO = 1.5, RMT_MIN_PRICE = 10000000;
function rmtRisk(id, m, where, engine) {
  if (!m) return null;
  const world = where === 'world';
  if (world ? manualWorldPrice(id) != null : manualPrice(id) != null) return null;
  const price = world ? m.worldPrice : m.price, count = world ? m.worldListings : m.listings;
  if (!(price > RMT_MIN_PRICE) || count == null || count > RMT_MAX_LISTINGS) return null;
  const average = world ? m.worldMedian7d : m.median7d;
  const refs = average > 0 ? [average] : [world ? m.price : m.worldPrice, world ? null : range24h(id)?.low,
    engine ? engine.itemCost(id).craft : null].filter(v => v > 0 && v < price);
  if (!refs.length) return null;
  const expected = Math.min(...refs);
  return price >= expected * RMT_RATIO ? { price, expected, count, ratio: price / expected, where } : null;
}
function rmtTitle(r) {
  return fill("Olası RMT: sadece {count} ilan var ve fiyat ortalamanın %{pct} üstünde (ortalama ~{expected}). Bu fiyattan alıcı bulmak zor, gerçek para satışı için listelenmiş olabilir.",
    { count: r.count, pct: Math.round((r.ratio - 1) * 100), expected: fmt(r.expected) });
}
function rmtChip(r) { return r ? h('span', { class: 'rmt-chip', title: rmtTitle(r), text: '⚠ ' + uiText("Olası RMT") }) : null; }

function priceRows(id, cost) {
  const rows = [];
  const man = manualPrice(id);
  const mk = state.market.get(String(id));
  let marketText = '—', marketCls = 'none';
  if (man != null) { marketText = `${fmt(man)}${uiText(" (elle)")}`; marketCls = ''; }
  else if (!useQuest()) { marketText = uiText("fiyat gir"); }
  else if (useQuest() && savedMarket() && !mk?.price) {marketText=uiText("ilan yok");}
  else if (!mk) { marketText = uiText("yükleniyor…"); }
  else if (mk.ok && mk.price != null) { marketText = `${fmt(mk.price)}${mk.listings != null ? ` · ${mk.listings}${uiText(" ilan")}` : ''}`; marketCls = ''; }
  else { marketText = mk.error || uiText("markette yok"); }
  const w = worldPrice(id), n = npcPrice(id);
  const cheapest = buySource(id);
  const pick = (k) => cheapest === k ? 'cheap' : '';
  rows.push(h('span', { class: `k ${pick('server')}`, text: 'Server market' }), h('span', { class: `v ${marketCls} ${pick('server')}`, text: marketText }));
  rows.push(h('span', { class: `k ${pick('world')}`, text: 'World Market' }), h('span', { class: `v ${w == null ? 'none' : ''} ${pick('world')}`, text: w == null ? '—' : `${fmt(w)}${manualWorldPrice(id) != null ? uiText(" (elle)") : ''}` }));
  if (n != null) rows.push(h('span', { class: `k ${pick('npc')}`, text: 'NPC' }), h('span', { class: `v ${pick('npc')}`, text: fmt(n) }));
  if (cheapest && cheapest !== 'gather') rows.push(h('span', { class: 'k', text: uiText("En ucuz") }), h('span', { class: 'v good', text: `${WHERE_TR[cheapest]} · ${fmt(buyPrice(id))}` }));
  if (cost && cost.craft != null) {
    rows.push(h('span', { class: 'k', text: uiText("Üretim maliyeti") }), h('span', { class: `v ${cost.via === 'craft' ? 'good' : ''}`, text: fmt(cost.craft) }));
    const tries = cost.recipes[cost.bestRecipeId]?.attempts;
    if (tries > 1) rows.push(h('span', { class: 'k fail-note', text: fill("%{rate} başarı ile", { rate: +gearSuccessRate().toFixed(1) }) }),
      h('span', { class: 'v fail-note', title: uiText("Craft yanarsa bütün malzemeler gider. Ayarlardan başarı oranını değiştirebilirsin."), text: fill("{n} deneme · 1 deneme {one}", { n: +tries.toFixed(2), one: fmt(cost.recipes[cost.bestRecipeId].oneTry) }) }));
  }
  if (cost && cost.best != null && treeRecipes(id).length) {
    rows.push(h('span', { class: 'k', text: uiText("En ucuz yol") }), h('span', { class: 'v good', text: cost.via === 'buy' ? uiText("Satın al") : isMorphRecipe(cost.bestRecipeId) ? 'Morph' : uiText("Üret") }));
  }
  return h('div', { class: 'card-prices' }, rows);
}

function sourceChips(id) {
  const chips = sourcesOf(id).slice(0, 4).map(s => h('span', { class: `chip ${s.type}`, title: `${srcLabel(s)}: ${s.text}`, text: `${srcLabel(s)}: ${s.text}` }));
  if (recipesOf(id).length && !sourcesOf(id).some(s => s.type === 'craft')) chips.unshift(h('span', { class: 'chip craft', text: `Craft · ${recipesOf(id).length}${uiText(" yöntem")}` }));
  if (sourcesOf(id).length > 4) chips.push(h('span', { class: 'chip', text: `+${sourcesOf(id).length - 4}` }));
  return chips.length ? h('div', { class: 'sources' }, chips) : null;
}

let edges = [];
// "best": only the cheapest way to get each item is drawn; "all": every method can be opened.
state.treeMode = localStorage.getItem('treeMode') === 'best' ? 'best' : 'all';
function setTreeMode(mode) {
  state.treeMode = mode === 'best' ? 'best' : 'all';
  localStorage.setItem('treeMode', state.treeMode);
  for (const b of document.querySelectorAll('#pathBar button')) b.classList.toggle('active', b.dataset.mode === state.treeMode);
  renderTree();
}
function itemBranch(id, path, depth, engine, isRoot, qtyLabel) {
  id = String(id);
  const it = item(id);
  const cost = engine.itemCost(id);
  const bestOnly = state.treeMode === 'best';
  const recipes = bestOnly ? treeRecipes(id).filter(r => cost.via === 'craft' && r.id === cost.bestRecipeId) : treeRecipes(id);
  const pathKey = [...path, id].join('>');
  const cycle = path.includes(id);
  // Items that can be morphed open by themselves, so the morph arrows are visible right away.
  const morphable = state.morphs.has(id);
  const expanded = isRoot || (bestOnly ? recipes.length > 0 : morphable ? !state.collapsed.has(pathKey) : state.expanded.has(pathKey));
  const card = h('div', {
    class: `card ${isRoot ? 'root' : ''} ${state.selectedId === id ? 'selected' : ''} bgrade-${it.grade || 'none'}`,
    onclick: (e) => { e.stopPropagation(); state.selectedId = id; renderTree(); renderDetail(); },
    ondblclick: (e) => { e.stopPropagation(); openItem(id); },
    title: uiText("Tıkla: detay · Çift tıkla: bu itemi kök yap")
  },
    h('div', { class: 'card-head' }, iconEl(it), h('div', {},
      h('div', { class: `card-name grade-${it.grade}`, text: it.name }),
      h('div', { class: 'card-sub', text: [it.category, qtyLabel].filter(Boolean).join(' · ') }))),
    priceRows(id, cost),
    cycle ? h('div', { class: 'cycle-note', text: uiText("↻ Döngü: bu item zaten üst dalda var") }) : null
  );
  if (typeof starButton === 'function') card.append(starButton(id));
  if (!isRoot && !bestOnly && recipes.length && !cycle && depth < MAX_DEPTH) {
    card.append(h('button', {
      class: 'expand-btn', title: expanded ? uiText("Kapat") : uiText("Yapım yöntemlerini göster"), text: expanded ? '−' : '+',
      onclick: (e) => {
        e.stopPropagation();
        const set = morphable ? state.collapsed : state.expanded;
        if (expanded === morphable) set.add(pathKey); else set.delete(pathKey);
        renderTree();
      }
    }));
  }
  const branch = h('div', { class: 'branch' }, h('div', { class: 'node' }, card));
  if (expanded && !cycle && depth < MAX_DEPTH) {
    const kids = h('div', { class: 'children' });
    for (const r of recipes) {
      const rc = cost.recipes[r.id];
      const best = cost.bestRecipeId === r.id && cost.via === 'craft';
      const mBranch = methodBranch(id, r, rc, best, [...path, id], depth, engine);
      kids.append(mBranch.el);
      edges.push({ from: card, to: mBranch.card, best, label: '' });
    }
    if (isRoot && !bestOnly) {
      const add = h('button', { class: 'add-method', text: uiText("+ Yöntem ekle"), onclick: (e) => { e.stopPropagation(); openMethodEditor(id); } });
      kids.append(h('div', { class: 'branch' }, add));
      edges.push({ from: card, to: add, dashed: true });
    }
    if (kids.childElementCount) branch.append(kids);
  }
  return { el: branch, card };
}

// Verdict on a morph card: morph or buy the item directly, per unit.
function morphVerdict(itemId, rc) {
  const direct = buyPrice(itemId), morph = rc?.perUnit;
  if (morph == null || direct == null) return h('div', { class: 'morph-verdict muted', text: uiText("Fiyat eksik, karşılaştırma yapılamadı.") });
  const diff = Math.abs(direct - morph);
  if (diff < 0.5) return h('div', { class: 'morph-verdict muted', text: uiText("Fiyatlar eşit. Morph gerekmez.") });
  return morph < direct
    ? h('div', { class: 'morph-verdict good', text: fill("→ Morph yap: doğrudan almaktan {diff} ucuz", { diff: fmt(diff) }) })
    : h('div', { class: 'morph-verdict bad', text: fill("Doğrudan al: {diff} daha ucuz", { diff: fmt(diff) }) });
}

function methodBranch(itemId, r, rc, best, path, depth, engine) {
  const type = r.type || 'craft';
  const input = r.morph ? item(r.ingredients[0].itemId) : null;
  const card = h('div', {
    class: `card method ${best ? 'best' : ''} ${r.morph ? 'morph' : ''}`,
    onclick: r.morph ? (e) => e.stopPropagation() : (e) => { e.stopPropagation(); openMethodEditor(itemId, r.id); },
    title: r.morph ? 'Substance Morph' : uiText("Düzenlemek için tıkla")
  },
    h('div', {}, h('span', { class: `tag ${r.morph ? 'morph' : type}`, text: r.morph ? 'Morph' : METHOD_TYPES[type] || type }),
      h('span', { text: r.morph ? fill("{name} al, çevir", { name: input.name }) : r.name || '' })),
    r.morph ? h('div', { class: 'card-sub', text: `${r.ingredients[0].qty} ${input.name} → ${r.outputQty || 1} ${item(itemId).name}` }) : null,
    h('div', { class: 'card-prices' },
      h('span', { class: 'k', text: uiText("Çıktı") }), h('span', { class: 'v', text: `×${r.outputQty || 1}` }),
      Number(r.fee) ? [h('span', { class: 'k', text: type === 'npc' ? uiText("NPC fiyatı") : uiText("Ücret") }), h('span', { class: 'v', text: fmt(Number(r.fee)) })] : null,
      h('span', { class: 'k', text: uiText("Toplam") }), h('span', { class: `v ${rc?.total != null ? '' : 'none'}`, text: rc?.total != null ? fmt(rc.total) : `${uiText("eksik fiyat (")}${rc?.missing.length || 0})` }),
      h('span', { class: 'k', text: uiText("Adet başı") }), h('span', { class: `v ${best ? 'good' : ''}`, text: fmt(rc?.perUnit) }),
      r.morph ? [h('span', { class: 'k', text: uiText("Doğrudan alış") }), h('span', { class: 'v', text: fmt(buyPrice(itemId)) })] : null
    ),
    r.morph ? morphVerdict(itemId, rc) : null,
    best ? h('div', { class: 'best-flag', text: uiText("★ En ucuz yöntem") }) : null
  );
  const el = h('div', { class: 'branch' }, h('div', { class: 'node' }, card));
  const ings = r.ingredients || [];
  if (ings.length) {
    const kids = h('div', { class: 'children' });
    for (const ing of ings) {
      const b = itemBranch(ing.itemId, path, depth + 1, engine, false, `×${ing.qty}`);
      kids.append(b.el);
      edges.push({ from: card, to: b.card, best, label: `×${ing.qty}` });
    }
    el.append(kids);
  }
  return { el, card };
}

function renderTree() {
  const tree = $('#tree');
  const hasRoot = !!state.rootId;
  $('#emptyState').style.display = hasRoot ? 'none' : '';
  $('#pathBar').hidden = !hasRoot;
  edges = [];
  tree.replaceChildren();
  if (!hasRoot) { $('#edges').replaceChildren(); return; }
  const engine = CostEngine.createEngine({ recipes: engineRecipes(), priceOf });
  tree.append(itemBranch(state.rootId, [], 0, engine, true).el);
  requestAnimationFrame(drawEdges);
}

function drawEdges() {
  const svg = $('#edges');
  const canvas = $('#canvas');
  // shrink the old svg first, or its size feeds back into the canvas size after a zoom change
  svg.setAttribute('width', 0); svg.setAttribute('height', 0);
  const base = canvas.getBoundingClientRect();
  const z = treeZoom();
  svg.setAttribute('width', Math.max(canvas.scrollWidth, Math.ceil(base.width / z)));
  svg.setAttribute('height', Math.max(canvas.scrollHeight, Math.ceil(base.height / z)));
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const defs = mk('defs', {});
  for (const [id, color] of [['arrow', '#4a5a80'], ['arrowBest', '#3ecf8e']]) {
    const m = mk('marker', { id, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
    m.append(mk('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: color, stroke: 'none' }));
    defs.append(m);
  }
  const nodes = [defs];
  for (const e of edges) {
    const a = e.from.getBoundingClientRect(), b = e.to.getBoundingClientRect();
    const x1 = (a.right - base.left) / z + 13, y1 = (a.top + a.height / 2 - base.top) / z;
    const x2 = (b.left - base.left) / z - 2, y2 = (b.top + b.height / 2 - base.top) / z;
    const dx = Math.max(30, (x2 - x1) / 2);
    const p = mk('path', { d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`, class: e.best ? 'best' : '', 'marker-end': `url(#${e.best ? 'arrowBest' : 'arrow'})` });
    if (e.dashed) p.setAttribute('stroke-dasharray', '5 5');
    nodes.push(p);
    if (e.label) {
      const lx = x2 - 34, ly = y2 - 6;
      nodes.push(mk('rect', { x: lx - 3, y: ly - 11, width: 30, height: 15, rx: 4, class: 'edge-label-bg' }));
      const t = mk('text', { x: lx, y: ly, class: e.best ? 'best' : '' }); t.textContent = e.label; nodes.push(t);
    }
  }
  svg.replaceChildren(...nodes);
}

// ---------- detail panel ----------
function renderDetail() {
  refreshGoal();
  const panel = $('#detail');
  const id = state.selectedId;
  if (!id) { panel.replaceChildren(); return; }
  const it = item(id);
  const engine = CostEngine.createEngine({ recipes: engineRecipes(), priceOf });
  const cost = engine.itemCost(id);
  const mk = state.market.get(String(id));
  const man = manualPrice(id);

  const manualInput = h('input', { type: 'number', min: '0', step: '1', placeholder: uiText("örn. 10495"), value: man ?? '', class: 'grow' });
  const saveManual = async () => {
    const key = serverKey();
    const all = { ...state.store.manualPrices };
    const m = { ...(all[key] || {}) };
    const v = manualInput.value.trim();
    if (v === '') delete m[id]; else m[id] = Number(v);
    all[key] = m;
    await patch({ manualPrices: all });
    renderTree(); renderDetail();
  };
  manualInput.addEventListener('change', saveManual);

  const srv = state.servers.find(s => String(s.serverId) === String(state.store.settings.serverId));
  panel.replaceChildren(h('div', {},
    h('div', { class: 'head' }, iconEl(it, 'lg'), h('div', {},
      h('div', { class: `name grade-${it.grade}`, text: it.name }),
      h('div', { class: 'muted', text: [it.grade, it.category, `ID ${id}`].filter(Boolean).join(' · ') }),
      it.tradable === false ? h('div', { class: 'small', style: 'color:var(--warn)', text: uiText("Takas edilemez") }) : null)),
    it.description ? h('div', { class: 'desc', text: it.description }) : null,

    h('h3', { text: `${uiText("Fiyat · ")}${state.store.settings.region} ${srv ? srv.serverName : ''}` }),
    h('div', { class: 'box kv' },
      h('span', { class: 'k', text: 'Local · '+localSource() }),
      h('span', { class: 'v', text: !useQuest() ? uiText("kapalı") : mk ? (mk.ok && mk.price != null ? fmt(mk.price) : (mk.error || uiText("yok"))) : savedMarket()?uiText("ilan yok"):uiText("yükleniyor…") }),
      mk && mk.ok && mk.listings != null ? [h('span', { class: 'k', text: uiText("İlan sayısı") }), h('span', { class: 'v', text: String(mk.listings) })] : null,
      mk && mk.ok && mk.avgSale28d != null ? [h('span', { class: 'k', text: uiText("28 gün ort. satış") }), h('span', { class: 'v', text: fmt(mk.avgSale28d) })] : null,
      mk && mk.ok && mk.capturedAt ? [h('span', { class: 'k', text: uiText("Veri zamanı") }), h('span', { class: 'v small', text: new Date(mk.capturedAt).toLocaleString(uiText("tr-TR")) })] : null,
      range24h(id) ? [h('span', { class: 'k', title: rangeTitle(), text: uiText("Son 24 saat · en düşük") }), h('span', { class: 'v', title: rangeTitle(), text: fmt(range24h(id).low) }),
        h('span', { class: 'k', title: rangeTitle(), text: uiText("Son 24 saat · en yüksek") }), h('span', { class: 'v', title: rangeTitle(), text: fmt(range24h(id).high) })] : null,
      worldPrice(id) != null ? [h('span', { class: 'k', text: 'World Market' }), h('span', { class: 'v', text: `${fmt(worldPrice(id))}${manualWorldPrice(id) != null ? uiText(" (elle)") : ''}` })] : null,
      useQuest() && mk?.worldAt ? [h('span',{class:'k',text:'World · '+mk.worldListings+uiText(" ilan")}),h('span',{class:'v small',text:new Date(mk.worldAt).toLocaleString(uiText("tr-TR"))})] : null,
      bestSell(id) ? [h('span', { class: 'k', text: uiText("En iyi satış yeri") }), h('span', { class: 'v good', text: `${WHERE_TR[bestSell(id).where]} · net ${fmt(bestSell(id).net)}` })] : null,
      h('span', { class: 'k', text: uiText("Üretim maliyeti") }), h('span', { class: 'v', text: fmt(cost.craft) }),
      cost.recipes[cost.bestRecipeId]?.attempts > 1 ? [h('span', { class: 'k fail-note', text: uiText("Yanma dahil") }),
        h('span', { class: 'v fail-note', text: fill("%{rate} başarı · {n} deneme · 1 deneme {one}", { rate: +gearSuccessRate().toFixed(1), n: +cost.recipes[cost.bestRecipeId].attempts.toFixed(2), one: fmt(cost.recipes[cost.bestRecipeId].oneTry) }) })] : null,
      h('span', { class: 'k', text: uiText("Hesapta kullanılan") }), h('span', { class: 'v good', text: cost.best == null ? '—' : `${fmt(cost.best)} (${cost.via === 'buy' ? uiText("satın al") : isMorphRecipe(cost.bestRecipeId) ? 'Morph' : uiText("üret")})` })
    ),
    ['server', 'world'].map(where => { const r = rmtRisk(id, mk, where, engine); return r ? h('div', { class: 'rmt-note', text: '⚠ ' + (where === 'world' ? 'World · ' : 'Local · ') + rmtTitle(r) }) : null; }),
    morphHint(id),
    typeof detailTools === 'function' ? detailTools(id) : null,
    h('div', { class: 'row' }, h('span', { class: 'muted', text: uiText("Elle fiyat") }), manualInput, man != null ? h('button', { class: 'btn small', text: uiText("Sil"), onclick: () => { manualInput.value = ''; saveManual(); } }) : null),
    h('div', { class: 'small muted', text: uiText("Elle fiyat bu server için market fiyatının yerine geçer. World fiyatı %20 vergiyle hesaplanır, alışta ve satışta hangisi iyiyse o kullanılır.") }),

    h('h3', {}, h('span', { text: uiText("Yapım yöntemleri") }), h('button', { class: 'btn small', text: uiText("+ Ekle"), onclick: () => openMethodEditor(id) })),
    recipesOf(id).length ? recipesOf(id).map(r => {
      const rc = cost.recipes[r.id];
      return h('div', { class: 'box' },
        h('div', { class: 'row' }, h('span', { class: `tag ${r.type}`, text: METHOD_TYPES[r.type] || r.type }), h('span', { class: 'grow', text: r.name || '' }),
          h('button', { class: 'btn small', text: uiText("Düzenle"), onclick: () => openMethodEditor(id, r.id) })),
        (r.ingredients || []).map(ing => { const w = buySource(ing.itemId), p = buyPrice(ing.itemId); return h('div', { class: 'ing-row' }, iconEl(item(ing.itemId), 'sm'), h('span', { class: 'nm', text: item(ing.itemId).name }), h('span', { class: 'muted', text: `×${ing.qty}` }),
          w ? h('span', { class: `chip-where where-${w}`, title: p != null ? `${uiText("adet ")}${fmt(p)}` : '', text: WHERE_TR[w] }) : null); }),
        h('div', { class: 'small muted', text: `${uiText("Çıktı ×")}${r.outputQty || 1}${uiText(" · adet başı ")}${fmt(rc?.perUnit)}` }));
    }) : h('div', { class: 'muted small', text: uiText("Bu item için kayıtlı yöntem yok.") }),

    h('h3', {}, h('span', { text: uiText("Elde etme yolları") }), h('button', { class: 'btn small', text: uiText("+ Ekle"), onclick: () => openSourceEditor(id) })),
    sourcesOf(id).length ? sourcesOf(id).map((s, i) => h('div', { class: 'row' },
      h('span', { class: `chip ${s.type}`, text: srcLabel(s) }), h('span', { class: 'grow', text: s.text }),
      h('button', { class: 'btn small danger', text: '✕', title: uiText("Sil"), onclick: async () => {
        const all = { ...state.store.sources }; all[id] = sourcesOf(id).filter((_, j) => j !== i); await patch({ sources: all }); renderAll();
      } }))) : h('div', { class: 'muted small', text: uiText("Henüz eklenmedi (drop, NPC, toplama, görev…).") })
  ));
}

// ---------- modals ----------
function closeModal() { $('#modalRoot').replaceChildren(); }
function modal(title, body, actions) {
  const root = h('div', { class: 'modal-backdrop', onmousedown: (e) => { if (e.target === root) closeModal(); } },
    h('div', { class: 'modal' }, h('h2', { text: title }), body, h('div', { class: 'actions' }, actions)));
  $('#modalRoot').replaceChildren(root);
  const first = root.querySelector('input,select'); if (first) first.focus();
}

function itemPicker(onPick) {
  const input = h('input', { type: 'search', placeholder: uiText("Malzeme ara…") });
  const list = h('ul', { class: 'item-list picker-results' });
  let t = null, seq = 0;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const q = input.value.trim(); if (q.length < 2) { list.replaceChildren(); return; }
      const my = ++seq;
      try {
        const res = await window.api.searchItems({ keyword: q, size: 25 });
        if (my !== seq) return;
        state.store = await window.api.getStore();
        list.replaceChildren(...res.items.map(it => h('li', { onclick: () => { onPick(it); input.value = ''; list.replaceChildren(); } },
          iconEl(it, 'sm'), h('span', { class: `grade-${it.grade}`, text: it.name }), h('span', { class: 'meta', text: it.category || '' }))));
      } catch (e) { list.replaceChildren(h('li', { class: 'empty', text: `${uiText("Arama başarısız: ")}${errText(e)}` })); }
    }, 300);
  });
  return h('div', {}, input, list);
}

function openMethodEditor(itemId, recipeId) {
  const existing = recipesOf(itemId).find(r => r.id === recipeId);
  const draft = existing ? JSON.parse(JSON.stringify(existing)) : { id: uid(), type: 'craft', name: '', outputQty: 1, fee: 0, ingredients: [] };
  const typeSel = h('select', {}, Object.entries(METHOD_TYPES).map(([k, v]) => h('option', { value: k, text: v })));
  typeSel.value = draft.type;
  const nameIn = h('input', { type: 'text', value: draft.name || '', placeholder: uiText("örn. Alchemy, Uzman tarif, NPC Mirra") });
  const outIn = h('input', { type: 'number', min: '1', value: draft.outputQty || 1 });
  const feeIn = h('input', { type: 'number', min: '0', value: draft.fee || 0 });
  const ingBox = h('div', { class: 'box' });
  const renderIngs = () => {
    ingBox.replaceChildren(...(draft.ingredients.length ? draft.ingredients.map((ing, i) => {
      const q = h('input', { type: 'number', min: '1', value: ing.qty, style: 'width:70px' });
      q.addEventListener('change', () => { ing.qty = Math.max(1, Number(q.value) || 1); });
      return h('div', { class: 'ing-row' }, iconEl(item(ing.itemId), 'sm'), h('span', { class: 'nm', text: item(ing.itemId).name }), h('span', { class: 'muted', text: '×' }), q,
        h('button', { class: 'btn small danger', text: '✕', onclick: () => { draft.ingredients.splice(i, 1); renderIngs(); } }));
    }) : [h('div', { class: 'muted small', text: uiText("Malzeme yok. Aşağıdan ara ve ekle.") })]));
  };
  renderIngs();
  const picker = itemPicker((it) => {
    if (String(it.id) === String(itemId)) { toast(uiText("Item kendi malzemesi olamaz")); return; }
    const ex = draft.ingredients.find(x => String(x.itemId) === String(it.id));
    if (ex) ex.qty += 1; else draft.ingredients.push({ itemId: String(it.id), qty: 1 });
    renderIngs();
  });

  const save = async () => {
    draft.type = typeSel.value; draft.name = nameIn.value.trim();
    draft.outputQty = Math.max(1, Number(outIn.value) || 1); draft.fee = Math.max(0, Number(feeIn.value) || 0);
    const all = { ...state.store.recipes };
    const list = [...recipesOf(itemId)];
    const idx = list.findIndex(r => r.id === draft.id);
    if (idx >= 0) list[idx] = draft; else list.push(draft);
    all[String(itemId)] = list;
    await patch({ recipes: all });
    closeModal(); renderAll(); if (useQuest()) loadQuest();
  };
  const del = async () => {
    const all = { ...state.store.recipes };
    all[String(itemId)] = recipesOf(itemId).filter(r => r.id !== draft.id);
    if (!all[String(itemId)].length) delete all[String(itemId)];
    await patch({ recipes: all });
    closeModal(); renderAll();
  };
  modal(`${existing ? uiText("Yöntemi düzenle") : uiText("Yöntem ekle")} · ${item(itemId).name}`,
    h('div', {},
      h('div', { class: 'row' },
        h('label', { class: 'field grow' }, h('span', { text: uiText("Tür") }), typeSel),
        h('label', { class: 'field grow' }, h('span', { text: uiText("Çıktı adedi") }), outIn),
        h('label', { class: 'field grow' }, h('span', { text: uiText("Ücret / NPC fiyatı (kinah)") }), feeIn)),
      h('label', { class: 'field' }, h('span', { text: uiText("Açıklama (isteğe bağlı)") }), nameIn),
      h('div', { class: 'field' }, h('span', { text: uiText("Malzemeler") }), ingBox, picker)
    ),
    [existing ? h('button', { class: 'btn danger', text: uiText("Sil"), onclick: del }) : null,
     h('button', { class: 'btn', text: uiText("Vazgeç"), onclick: closeModal }),
     h('button', { class: 'btn primary', text: uiText("Kaydet"), onclick: save })]);
}

function openSourceEditor(itemId) {
  const typeSel = h('select', {}, Object.entries(SOURCE_TYPES).map(([k, v]) => h('option', { value: k, text: v })));
  const textIn = h('input', { type: 'text', placeholder: uiText("örn. Kahrun Kalesi bossu, NPC Mirra (Sanctum), Altgard Odunu") });
  const save = async () => {
    const text = textIn.value.trim(); if (!text) { toast(uiText("Bir açıklama yaz")); return; }
    const all = { ...state.store.sources };
    all[String(itemId)] = [...sourcesOf(itemId), { type: typeSel.value, text }];
    await patch({ sources: all });
    closeModal(); renderAll();
  };
  textIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  modal(`${uiText("Elde etme yolu ekle · ")}${item(itemId).name}`,
    h('div', {}, h('label', { class: 'field' }, h('span', { text: uiText("Tür") }), typeSel), h('label', { class: 'field' }, h('span', { text: uiText("Nereden") }), textIn)),
    [h('button', { class: 'btn', text: uiText("Vazgeç"), onclick: closeModal }), h('button', { class: 'btn primary', text: uiText("Ekle"), onclick: save })]);
}

function openSettings() {
  const s = state.store.settings;
  const language = h('select', {},
    h('option', { value: 'tr', lang: 'tr', text: 'Türkçe' }),
    h('option', { value: 'en', lang: 'en', text: 'English' }));
  language.value = uiLanguage;
  const loc = h('select', {}, [['en-US', 'English'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['pt-BR', 'Português'], ['ja-JP', '日本語'], ['ko-KR', '한국어']].map(([v, t]) => h('option', { value: v, text: t })));
  loc.value = s.locale;
  const src = h('select', {}, h('option',{value:'questlog',text:uiText("Elle giriş + çevrimiçi fiyatlar")}), h('option', { value: 'manual', text: uiText("Sadece elle giriş") }));
  src.value = s.priceSource;

  const cache = h('input', { type: 'number', min: '1', value: s.priceCacheMinutes || 10 });
  const auto = h('input', { type: 'checkbox' }); auto.checked = s.autoRefresh !== false;
  const mascot = h('input', { type: 'checkbox' }); mascot.checked = s.mascot !== false;
  const opp = h('input', { type: 'checkbox' }); opp.checked = s.oppNotify !== false;
  const oppMin = h('input', { type: 'number', min: '1', max: '1000', step: '1', value: opportunityMin(), style: 'width:80px' });
  const gearRate = h('input', { type: 'number', min: '1', max: '100', step: '1', value: gearSuccessRate() });
  modal(uiText("Ayarlar"), h('div', {},
    h('label', { class: 'field' }, h('span', { text: uiText("Arayüz dili") }), language),
    h('label', { class: 'field' }, h('span', { text: uiText("Item dili (resmi Aion 2 sözlüğü)") }), loc),
    h('label', { class: 'field' }, h('span', { text: uiText("Fiyat kaynağı") }), src),

    h('label', { class: 'field' }, h('span', { text: uiText("Fiyat önbelleği (dakika)") }), cache),
    h('label', { class: 'field' }, h('span', { text: uiText("Ekipman craft başarı oranı (%)") }), gearRate),
    h('div', { class: 'small muted', text: uiText("Silah, zırh, guard ve aksesuar craftları yanabilir, yanınca bütün malzemeler gider. %20 = 4 kez yanar, 5. denemede tutar: maliyet 5 denemenin toplamı olur. Malzeme ve tüketim craftlarında yanma hesaplanmaz.") }),
    h('label', { class: 'row' }, auto, h('span', { text: uiText("Fiyatları 5 dakikada bir yenile ve 2 al-sat + 2 craft önerisi göster") })),
    h('label', { class: 'row' }, mascot, h('span', { text: uiText("Üst çubuktaki ay maskotu (ara sıra komik hareketler)") })),
    h('div', { class: 'row' }, h('label', { class: 'row' }, opp, h('span', { text: uiText("Yeni yıldızlı MustBuy, MustCraft ve MustTrade fırsatlarında Windows bildirimi · en az %") })), oppMin),
    h('div', { class: 'small muted', text: uiText("Fiyatlar her yenilendiğinde bakılır (uygulama tepsideyken de). MustCraft ve MustTrade için kâr yüzdesi, MustBuy için haftalık fiyatın ne kadar altında olduğu.") }),
    h('div', { class: 'row' }, h('button', { class: 'btn', text: uiText("Tüm ürünlerin sözlüğünü yenile"), onclick: () => { closeModal(); runItemSync(true); } }),
      h('span', { class: 'small muted', text: `${Object.values(state.store.items).filter(recipeBrowserGroup).length.toLocaleString(uiText("tr-TR"))}${uiText(" ürün ve malzeme kayıtlı")}${state.store.seedInfo ? ` · ${Object.keys(state.store.recipes).filter(id=>recipeBrowserGroup(item(id))).length}${uiText(" tarifli item (aion2hub, ")}${String(state.store.seedInfo.generatedAt || '').slice(0, 10)})` : ''}` })),
    h('div', { class: 'small muted', text: uiText("Local ve World fiyatları Questlog’dan alınır. Elle girilen Local fiyatlar önceliklidir.") })
  ), [h('button', { class: 'btn', text: uiText("Vazgeç"), onclick: closeModal }), h('button', { class: 'btn primary', text: uiText("Kaydet"), onclick: async () => {
    await patch({ settings: { locale: loc.value, priceSource: src.value, priceCacheMinutes: Math.max(1, Number(cache.value) || 10), autoRefresh: auto.checked, mascot: mascot.checked, oppNotify: opp.checked, oppMinPct: Math.min(1000, Math.max(1, Number(oppMin.value) || OPP_MIN_DEFAULT)),
      gearCraftSuccess: Math.min(100, Math.max(1, Number(gearRate.value) || GEAR_SUCCESS_DEFAULT)) } });
    setLanguage(language.value);
    if (typeof Mascot !== 'undefined') Mascot.apply();
    scheduleAutoRefresh();

    resetMarket(); closeModal(); renderAll(); refreshList();
    if (useQuest()) loadQuest();
  } })]);
}

// ---------- canvas zoom ----------
const ZOOM_MIN = 0.3, ZOOM_MAX = 2, ZOOM_KEY = 'treeZoom';
let zoomLevel = (() => { const v = Number(localStorage.getItem(ZOOM_KEY)); return v >= ZOOM_MIN && v <= ZOOM_MAX ? v : 1; })();
function treeZoom() { return zoomLevel; }
// Sets the zoom; (cx, cy) is a point in the wrap's viewport that stays under the cursor.
function setTreeZoom(next, cx, cy) {
  const wrap = $('#canvasWrap'), canvas = $('#canvas');
  next = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)) * 100) / 100;
  const prev = zoomLevel;
  if (cx == null) { cx = wrap.clientWidth / 2; cy = wrap.clientHeight / 2; }
  const ax = (wrap.scrollLeft + cx) / prev, ay = (wrap.scrollTop + cy) / prev;
  zoomLevel = next;
  canvas.style.zoom = next === 1 ? '' : String(next);
  // keep the zoomed canvas exactly as large as the view, so zooming in on a small tree adds no empty scroll area
  sizeCanvasToView();
  wrap.scrollLeft = ax * next - cx;
  wrap.scrollTop = ay * next - cy;
  localStorage.setItem(ZOOM_KEY, String(next));
  const lvl = $('#zoomReset'); if (lvl) lvl.textContent = Math.round(next * 100) + '%';
  requestAnimationFrame(drawEdges);
}
function sizeCanvasToView() {
  const wrap = $('#canvasWrap'), canvas = $('#canvas');
  if (zoomLevel === 1) { canvas.style.minWidth = canvas.style.minHeight = ''; return; }
  canvas.style.minWidth = (wrap.clientWidth / zoomLevel) + 'px';
  canvas.style.minHeight = (wrap.clientHeight / zoomLevel) + 'px';
}
function fitTreeZoom() {
  const wrap = $('#canvasWrap'), canvas = $('#canvas');
  const r = canvas.getBoundingClientRect();
  const w = r.width / zoomLevel, hgt = r.height / zoomLevel;
  if (!w || !hgt) return;
  setTreeZoom(Math.min(1, wrap.clientWidth / w, wrap.clientHeight / hgt));
  wrap.scrollTo({ left: 0, top: 0 });
}
function enableZoom() {
  const wrap = $('#canvasWrap');
  setTreeZoom(zoomLevel, 0, 0);
  wrap.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = wrap.getBoundingClientRect();
    setTreeZoom(zoomLevel * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  $('#zoomIn').addEventListener('click', () => setTreeZoom(zoomLevel + 0.1));
  $('#zoomOut').addEventListener('click', () => setTreeZoom(zoomLevel - 0.1));
  $('#zoomReset').addEventListener('click', () => setTreeZoom(1));
  $('#zoomFit').addEventListener('click', fitTreeZoom);
  for (const b of document.querySelectorAll('#pathBar button')) {
    b.classList.toggle('active', b.dataset.mode === state.treeMode);
    b.addEventListener('click', () => setTreeMode(b.dataset.mode));
  }
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || e.target.closest('input,textarea,select')) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); setTreeZoom(zoomLevel + 0.1); }
    else if (e.key === '-') { e.preventDefault(); setTreeZoom(zoomLevel - 0.1); }
    else if (e.key === '0') { e.preventDefault(); setTreeZoom(1); }
  });
}

// ---------- canvas drag-to-pan ----------
function enablePan() {
  const wrap = $('#canvasWrap');
  let sx = 0, sy = 0, sl = 0, st = 0, down = false;
  wrap.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.target.closest('.card,.add-method,button,input,select')) return;
    down = true; sx = e.clientX; sy = e.clientY; sl = wrap.scrollLeft; st = wrap.scrollTop; wrap.classList.add('dragging');
  });
  window.addEventListener('mousemove', (e) => { if (!down) return; wrap.scrollLeft = sl - (e.clientX - sx); wrap.scrollTop = st - (e.clientY - sy); });
  window.addEventListener('mouseup', () => { down = false; wrap.classList.remove('dragging'); });
}

// ---------- bulk price refresh ----------
function localSource(){return savedMarket()?.source==='exchange'?'Aion2.exchange':'Questlog';}
function sourceLabel(){return localSource()==='Questlog'?'Questlog':'Aion2.exchange + Questlog';}
async function refreshFrom(){
  if(!useQuest()){toast(uiText("Ayarlar bölümünden çevrimiçi fiyatları aç."));return;}
  const btn=$('#refreshPricesBtn');
  const label=btn.textContent;
  btn.textContent=uiText("⟳ Alınıyor…");
  try{
    await refreshAllPrices();
    updateProfitRows();
    renderTree();renderDetail();refreshList();updatePriceStamp();
    toast(uiText("Local ve World fiyatları Questlog’dan alındı. Kâr hesaplandı."));
  }catch(e){toast(uiText("Fiyatlar güncellenemedi. ")+errText(e),true);}
  finally{btn.textContent=label;}
}

let refreshing=null;
function refreshAllPrices(source='questlog'){
  if(refreshing && refreshing.key===sourceKey())return refreshing.promise;
  const controls=['#refreshPricesBtn','#regionSelect','#serverSelect','#settingsBtn'].map($);
  controls.forEach(c=>c.disabled=true);
  const request={key:sourceKey()};
  refreshing=request;
  request.promise=downloadPrices(source).finally(()=>{
    if(refreshing===request){refreshing=null;controls.forEach(c=>c.disabled=false);}
  });
  return request.promise;
}
async function downloadPrices(sourceName) {
  const source=sourceKey();
  const r = await window.api.questMarkets(sourceName);

  if (!r.ok) throw new Error(r.error);
  // The 24 hour low/high is extra information: keep the new prices even if it fails.
  await window.api.priceRanges().catch(e=>console.warn('24h ranges:',errText(e)));
  const latest = await window.api.getStore();
  if(source!==sourceKey()) throw Error(uiText("Sunucu değişti"));
  state.store = latest;
  resetMarket();
  return r;
}
function loadSavedPrices() {
  const saved = savedMarket();
  if (!saved || !useQuest()) return null;
  const materials=materialIds();
  const morphIds = morphInputIds();
  for (const [id,v] of Object.entries(saved.prices || {})) {
    // Craftable gear is part of the profit ranking, so its price is kept as well.
    if(materials.has(id)||isTracked(item(id))||recipesOf(id).length||morphIds.has(id)) state.market.set(id,v);
  }
  return saved.at;
}

// ---------- profit calculator ----------

const profitState = { running: false, rows: null, at: null, hideMissing: false, sort: 'profit', open: new Set() };
const PROFIT_PAGE = 100;

// Item groups shared by the profit ranking and the trade list.
const ITEM_GROUP_KEYS = ['Equip_Weapon','Equip_Armor','Equip_Accessory','Usable_001','Usable_Skin','Housing','Misc_001'];
function groupLabels() {
  return { Equip_Weapon: uiText("Silahlar"), Equip_Armor: uiText("Zırhlar"), Equip_Accessory: uiText("Aksesuarlar"), Usable_001: uiText("Tüketim"),
    Usable_Skin: uiText("Görünüm"), Housing: uiText("Ev / Arsa"), Misc_001: uiText("Diğer malzemeler"), materials: uiText("Üretim Malzemeleri"), other: uiText("Diğer") };
}
function itemGroup(it) {
  if (isMaterial(it)) return 'materials';
  const cat1 = it.cat1 || state.catalog?.get(String(it.id))?.cat1;
  return ITEM_GROUP_KEYS.includes(cat1) ? cat1 : equipmentGroup(it) || 'other';
}
async function loadCatalog() {
  if (!state.catalog) state.catalog = new Map((await window.api.tradeCatalog().catch(() => [])).map(it => [String(it.id), it]));
  return state.catalog;
}

function isGatherable(id) { return sourcesOf(id).some(x => x.type === 'gather'); }
async function openGatheringPanel() {
  const catalog = await loadCatalog();
  const materials = new Map(Object.entries(state.store.items).filter(([id, it]) =>
    it.grade === 'Common' && (it.category === 'Gathering Material' || isGatherable(id))));
  // These two common herbs are missing from the bundled gathering sources.
  for (const id of ['610670043', '610670044']) {
    if (!materials.has(id) && catalog.has(id)) materials.set(id, catalog.get(id));
  }

  const box = h('div', { class: 'profit-table-wrap gathering' });
  function priceCell(price, net, best) {
    return h('td', { class: price == null ? 'num none' : net === best ? 'num pos' : 'num', text: fmt(price) });
  }
  function draw() {
    const rows = Array.from(materials, ([id, it]) => {
      const local = serverPrice(id), world = worldPrice(id);
      // Compare each listed price independently, even when World undercuts Local.
      const { sNet } = CostEngine.saleOptions(local, null);
      const { wNet } = CostEngine.saleOptions(null, world);
      return { it, local, world, sNet, wNet, best: Math.max(sNet ?? -1, wNet ?? -1) };
    }).sort((a, b) => b.best - a.best || a.it.name.localeCompare(b.it.name));
    box.replaceChildren(h('table', { class: 'profit' },
      h('thead', {}, h('tr', {}, h('th', { text: uiText('Malzeme') }),
        h('th', { text: 'Local (Kina)' }), h('th', { text: 'World (Kina)' }))),
      h('tbody', {}, rows.map(({ it, local, world, sNet, wNet, best }, index) => h('tr', { class: 'clickable', title: uiText("En ucuz elde etme yolunu göster"), onclick: () => openAcquisition(String(it.id), openGatheringPanel) },
        h('td', {}, h('div', { class: 'cell-item' },
          h('span', { class: 'muted', text: best < 0 ? '' : index + 1 }), iconEl(it, 'sm'), it.name)),
        priceCell(local, sNet, best), priceCell(world, wNet, best))))));
  }
  box.addEventListener('pricesupdated', draw);
  draw();
  modal('Gathering', h('div', {},
    h('div', { class: 'muted small', text: uiText('Birim fiyatlar (Kina) · Yeşil fiyat en yüksek net geliri verir. Sıralama vergi sonrasına göredir (Local %10, World %20).') }), box),
    [h('button', { class: 'btn', text: uiText('Kapat'), onclick: closeModal })]);
}

function npcPrice(id) {
  const fees = recipesOf(id).filter(r => r.type === 'npc' && !(r.ingredients || []).length).map(r => Number(r.fee)).filter(n => n > 0);
  return fees.length ? Math.min(...fees) : null;
}
// price used when buying a material: manual > market > NPC merchant > (optional) gathered for free
function profitPriceOf(id) {
  const p = priceOf(id);
  if (p != null) return p;
  if (state.store.settings.gatherFree && isGatherable(id)) return 0;
  return null;
}
function buyPrice(id) {
  const p = profitPriceOf(id), n = npcPrice(id);
  if (p == null) return n;
  return n == null ? p : Math.min(p, n);
}
function buySource(id) {
  const p = profitPriceOf(id), n = npcPrice(id);
  if (n != null && (p == null || n <= p)) return 'npc';
  if (p == null) return null;
  return priceOf(id) == null ? 'gather' : buyWhere(id);
}
function computeProfitRows() {
  const engine = CostEngine.createEngine({ recipes: engineRecipes(), priceOf: profitPriceOf });
  const rows = [];
  // Every craftable item: consumables, materials and gear.
  for (const id of Object.keys(state.store.recipes)) {
    const crafts = recipesOf(id).filter(r => r.type !== 'npc' && (r.ingredients || []).length);
    if (!crafts.length) continue;
    const sp = serverPrice(id), wp = worldPrice(id);
    const { best: bs, sNet, wNet, localExcluded } = CostEngine.saleOptions(sp,wp);
    const sell = bs ? bs.price : null;
    const mk = state.market.get(String(id));
    for (const r of crafts) {
      const out = Math.max(1, Number(r.outputQty) || 1);
      let buyCost = Number(r.fee) || 0; const missing = []; const from = { server: 0, world: 0, npc: 0, gather: 0 };
      for (const g of r.ingredients || []) {
        const p = buyPrice(g.itemId);
        if (p == null) missing.push(g.itemId); else { buyCost += p * (Number(g.qty) || 0); const w = buySource(g.itemId); if (w) from[w]++; }
      }
      const rc = engine.recipeCost(r);
      const net = bs ? bs.net : null;
      const unitBuy = missing.length ? null : buyCost / out;
      const unitBest = rc.perUnit;

      rows.push({ id, recipe: r, sell, sellWhere: bs ? bs.where : null, from, rmt: bs ? rmtRisk(id, mk, bs.where, engine) : null,
        sPrice: sp, sNet, wPrice: wp, wNet, localExcluded, wManual: manualWorldPrice(id) != null, listings: bs?.where==='world' ? (mk?.worldListings ?? null) : listingsOf(id), net,
        unitBuy, missing, unitBest,
        profit: net != null && unitBuy != null ? net - unitBuy : null,
        profitBest: net != null && unitBest != null ? net - unitBest : null });
    }
  }
  return rows;
}

function fromText(from) {
  return Object.entries(from || {}).filter(([, n]) => n).map(([k, n]) => `${WHERE_TR[k]} ${n}`).join(' · ') || '—';
}

// Per ingredient: where to buy it (server market, World Market, NPC or gather) and what it costs
function ingredientWhere(id) {
  const s = serverPrice(id), w = worldPrice(id), n = npcPrice(id);
  const where = buySource(id);
  return { s, w, n, where, unit: buyPrice(id) };
}
function priceFloor(cost,world,heading=uiText("Kâr için en düşük satış")) {
  const min=CostEngine.minimumPrices(cost);
  if(!min)return null;
  const blocked=world!=null && min.local>world;
  return h('div',{class:'floor'},
    h('small',{text:heading}),
    h('div',{class:blocked?'limited':'',title:blocked?uiText("World fiyatı daha düşük olduğu için bu Local fiyatıyla satış zor olabilir."):uiText("%10 kesinti"),text:'Local '+fmt(min.local)+(blocked?' *':'')}),
    h('div',{title:uiText("%20 kesinti"),text:'World '+fmt(min.world)}));
}
function ingredientBreakdown(r) {
  const out = Math.max(1, Number(r.recipe.outputQty) || 1);
  const cell = (v, on) => h('td', { class: `num ${on ? 'pick' : 'muted'}`, text: v == null ? '—' : fmt(v) });
  const rows = (r.recipe.ingredients || []).map(g => {
    const it = item(g.itemId), q = Number(g.qty) || 0, x = ingredientWhere(g.itemId);
    return h('tr', {},
      h('td', {}, h('div', { class: 'cell-item' }, iconEl(it, 'sm'), h('span', { class: `grade-${it.grade}`, text: it.name }))),
      h('td', { class: 'num', text: `×${q}` }),
      cell(x.s, x.where === 'server'), cell(x.w, x.where === 'world'), cell(x.n, x.where === 'npc'),
      h('td', {}, x.where ? h('span', { class: `chip-where where-${x.where}`, text: WHERE_LONG[x.where] }) : h('span', { class: 'none', text: uiText("fiyat yok") })),
      h('td', { class: 'num', text: x.unit == null ? '—' : fmt(x.unit * q) }));
  });
  return h('div', { class: 'ing-box' },
    h('div',{class:'floor-pair'}, priceFloor(r.unitBuy,r.wPrice,uiText("Malzemeleri satın alırsan")),priceFloor(r.unitBest,r.wPrice,uiText("En ucuz üretim yoluyla"))),
    h('table', { class: 'ing-table' },
      h('thead', {}, h('tr', {}, h('th', { text: uiText("Malzeme") }), h('th', { text: uiText("Adet") }), h('th', { text: 'Server' }), h('th', { text: 'World' }), h('th', { text: 'NPC' }), h('th', { text: uiText("Buradan al") }), h('th', { text: uiText("Toplam") }))),
      h('tbody', {}, rows)),
    h('div', { class: 'row', style: 'margin-top:6px' },
      h('span', { class: 'muted small', text: `${r.recipe.fee ? `${uiText("Ücret ")}${fmt(r.recipe.fee)} · ` : ''}${uiText("Çıktı ×")}${out}${r.unitBuy != null ? `${uiText(" · adet başı maliyet ")}${fmt(r.unitBuy)}` : ''}${r.sellWhere ? `${uiText(" · sat: ")}${WHERE_LONG[r.sellWhere]}` : ''}` }),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn small', text: uiText("Craft ağacını aç"), onclick: (e) => { e.stopPropagation(); closeModal(); openItem(r.id); } })));
}

function updateProfitRows() {
  profitState.rows = computeProfitRows();
  const snapshot = savedMarket();
  profitState.at = snapshot ? Date.parse(snapshot.at) : Date.now();
}

function openProfitPanel() {
  profitState.sort='profit';
  if (!useQuest() || savedMarket()) updateProfitRows();
  if (!useQuest() && !Object.keys(state.store.manualPrices[serverKey()] || {}).length && !Object.keys(state.store.manualWorldPrices[serverKey()] || {}).length) {
    toast(uiText("Ayarlar bölümünden çevrimiçi fiyatları aç veya elle fiyat gir."));
  }
  const status = h('span', { class: 'muted small' });
  const tableBox = h('div', { class: 'profit-table-wrap' });
  const pages = h('div', { class: 'trade-pages' });
  let page = 0;
  const search = h('input', { type: 'search', class: 'profit-search', placeholder: uiText("Ürün adı veya ID ara"), oninput: () => { page = 0; draw(); } });
  const labels = groupLabels();
  const category = h('select', { 'aria-label': uiText("Kategori"), onchange: () => { page = 0; draw(); } },
    h('option', { value: 'all', text: uiText("Tümü") }), [...ITEM_GROUP_KEYS, 'materials', 'other'].map(k => h('option', { value: k, text: labels[k] })));
  const hideCb = h('input', { type: 'checkbox' }); hideCb.checked = profitState.hideMissing;
  const gatherCb = gatherToggle(() => { if (profitState.rows) { profitState.rows = computeProfitRows(); draw(); } });
  const worldInput = (r) => r.wPrice != null ? fmt(r.wPrice) : '—';
  const draw = () => {
    pages.replaceChildren();
    if (!profitState.rows) { tableBox.replaceChildren(h('div', { class: 'muted', style: 'padding:20px', text: uiText("Fiyatları yenile. Üretilebilir ürünler ve malzemeler kontrol edilir.") })); return; }
    const query = search.value.toLowerCase().trim();
    let rows = profitState.rows.filter(r => (category.value === 'all' || itemGroup(item(r.id)) === category.value) &&
      (!query || String(item(r.id).name || '').toLowerCase().includes(query) || r.id.includes(query) || String(r.recipe.name || '').toLowerCase().includes(query)));
    const matching = rows;
    const onMarket = rows.filter(r => r.sell != null);
    // A search shows every match, like the trade list.
    if (profitState.hideMissing && !query) rows = rows.filter(r => r.sell != null && (r.profit != null || r.profitBest != null));
    const key = profitState.sort;
    const val = (r) => key === 'pct' ? ((r.profit ?? r.profitBest) / ((r.unitBuy ?? r.unitBest) || 1)) : key === 'best' ? r.profitBest : r.profit;
    rows = [...rows].sort((a, b) => (val(b) ?? -Infinity) - (val(a) ?? -Infinity));
    const money = (n, cls) => h('td', { class: `num ${cls || ''}`, text: fmt(n) });
    const pl = (n) => h('td', { class: `num ${n == null ? 'none' : n >= 0 ? 'pos' : 'neg'}`, text: n == null ? '—' : (n >= 0 ? '+' : '') + fmt(n) });
    const th = (t, k) => h('th', { class: k ? `sortable ${profitState.sort === k ? 'on' : ''}` : '', text: k && profitState.sort===k ? t+' ▾' : t, onclick: k ? () => { profitState.sort = k; draw(); } : null });
    if (!rows.length) {
      tableBox.replaceChildren(h('div', { class: 'muted', style: 'padding:20px', text: uiText("Sonuç yok.") }));
    } else {
    const pageCount = Math.ceil(rows.length / PROFIT_PAGE);
    page = Math.min(page, pageCount - 1);
    if (pageCount > 1) pages.replaceChildren(
      h('button', { class: 'btn small', text: uiText("‹ Önceki"), disabled: page === 0, onclick: () => { page--; draw(); tableBox.scrollTop = 0; } }),
      h('span', { text: (page + 1) + ' / ' + pageCount + ' · ' + rows.length + uiText(" sonuç") }),
      h('button', { class: 'btn small', text: uiText("Sonraki ›"), disabled: page === pageCount - 1, onclick: () => { page++; draw(); tableBox.scrollTop = 0; } }));
    tableBox.replaceChildren(h('table', { class: 'profit' },
      h('thead', {}, h('tr', {}, th(uiText("Ürün")), th(uiText("Server fiyat")), th(uiText("Server net (%10)")), th(uiText("World fiyat")), th(uiText("World net (%20)")), th(uiText("Sat")), th(uiText("İlan")), th(uiText("Son 24 saat (Local)")), th(uiText("Malzeme maliyeti")), th(uiText("Malzemeler nereden")), th(uiText("Kâr / zarar"), 'profit'), th('%', 'pct'), th(uiText("En ucuz yolla maliyet")), th(uiText("En ucuz yolla kâr"), 'best'))),
      h('tbody', {}, rows.slice(page * PROFIT_PAGE, page * PROFIT_PAGE + PROFIT_PAGE).flatMap(r => {
        const it = item(r.id);
        const pct = r.profit != null && r.unitBuy ? (r.profit / r.unitBuy) * 100 : null;
        const rk = `${r.id}:${r.recipe.id}`;
        const isOpen = profitState.open.has(rk);
        const tr = h('tr', { class: isOpen ? 'open' : '', onclick: () => { if (isOpen) profitState.open.delete(rk); else profitState.open.add(rk); const top = tableBox.scrollTop; draw(); tableBox.scrollTop = top; }, title: uiText("Malzemelerin nereden alınacağını göster") },
          h('td', {}, h('div', { class: 'cell-item' }, iconEl(it, 'sm'), h('div', {}, h('div', { class: `grade-${it.grade}`, text: it.name }), h('div', { class: 'muted small', text: r.recipe.name || '' }), rmtChip(r.rmt)))),
          money(r.sPrice), r.localExcluded ? h('td', {class:'num muted', text:'—', title:uiText("World daha ucuz. Server ilanı satış hesabına alınmadı.")}) : money(r.sNet, r.sellWhere === 'server' ? 'best-sell' : 'muted'),
          h('td', { class: 'num', title: uiText("World Market fiyatı (Questlog)") }, worldInput(r)),
          money(r.wNet, r.sellWhere === 'world' ? 'best-sell' : 'muted'),
          h('td', { class: `num where-${r.sellWhere || ''}`, text: WHERE_TR[r.sellWhere] || '—' }), h('td', { class: 'num muted', text: r.listings ?? '—' }),
          h('td', { class: 'num small', title: rangeTitle(), text: rangeText(r.id) }),
          r.unitBuy != null ? h('td',{class:'num'},fmt(r.unitBuy),priceFloor(r.unitBuy,r.wPrice,uiText("Minimum satış"))) : h('td', { class: 'num none', text: `${r.missing.length}${uiText(" malzeme markette yok")}` }),
          h('td', { class: 'num muted small', text: fromText(r.from) }),
          pl(r.profit), h('td', { class: `num ${pct == null ? 'none' : pct >= 0 ? 'pos' : 'neg'}`, text: pct == null ? '—' : `${pct.toFixed(1)}%` }),
          h('td',{class:'num'},fmt(r.unitBest),priceFloor(r.unitBest,r.wPrice,uiText("Minimum satış"))), pl(r.profitBest));
        if (!isOpen) return tr;
        return [tr, h('tr', { class: 'ing-detail' }, h('td', { colspan: '16' }, ingredientBreakdown(r)))];
      }))));
    }
    const prof = matching.filter(r => r.profit != null && r.profit > 0).length;
    status.textContent = `${onMarket.length}${uiText(" item markette · ")}${prof}${uiText(" tanesi kârlı · ")}${profitState.at ? new Date(profitState.at).toLocaleTimeString(uiText("tr-TR")) : ''}`;
  };
  const run = async () => {
    if (profitState.running) return;
    profitState.running = true; btn.disabled = true;
    if (useQuest()) {
      status.textContent = uiText("Local ve World fiyatları alınıyor…");
      try { await refreshAllPrices(); updatePriceStamp(); }
      catch (e) {
        profitState.running=false; btn.disabled=false;
        status.textContent=uiText("Fiyatlar güncellenemedi. ")+errText(e);
        return;
      }
    }

    updateProfitRows();
    profitState.running = false; btn.disabled = false;
    draw(); renderTree();
  };
  const btn = h('button', { class: 'btn primary', text: useQuest()?uiText("Fiyatları yenile"):uiText("Hesapla"), onclick: run });
  hideCb.addEventListener('change', () => { profitState.hideMissing = hideCb.checked; draw(); });
  const srv = state.servers.find(x => String(x.serverId) === String(state.store.settings.serverId));
  modal(`${uiText("Kâr Sıralaması · ")}${state.store.settings.region} ${srv ? srv.serverName : ''}`, h('div', {},
    h('div', { class: 'row' }, btn, search, category,
      h('label', { class: 'row' }, hideCb, h('span', { class: 'muted', text: uiText("Sadece hesaplanabilenleri göster") })), gatherCb, h('span', { class: 'grow' }), status),
    h('div', { class: 'small muted', text: uiText("Minimum satış, birim maliyeti vergi sonrası aşan ilk tam Kina fiyatıdır. * Local alt sınırı World ilanından yüksek. World daha ucuzsa yalnızca World satışı hesaplanır. Diğer durumlarda Server (%10) ve World (%20) kesintileri sonrası en yüksek net gelir seçilir. World fiyatları Questlog'dan gelir. Malzeme maliyeti: her malzeme marketten ya da NPC'den hangisi ucuzsa. En ucuz yol: alt malzemeleri craft etmek daha ucuzsa onu kullanır. Elle girdiğin fiyatlar market fiyatının yerine geçer. Combo / Splendent şansı hesaba katılmaz.") }),
    tableBox, pages), []);
  document.querySelector('.modal').classList.add('wide');
  tableBox.addEventListener('pricesupdated', () => {
    const redraw = () => {
      if (!tableBox.isConnected) return;
      const top = tableBox.scrollTop;
      draw();
      tableBox.scrollTop = top;
    };
    const editing = tableBox.querySelector('.world-in:focus');
    if (editing) editing.addEventListener('blur', redraw, { once: true });
    else redraw();
  });
  draw();
  if (!state.catalog) loadCatalog().then(() => { if (tableBox.isConnected) draw(); });
}

// ---------- most profitable recipes ----------
const SUGGESTION_LIMIT = 50;
async function ensureFreshPrices() {
  if (!useQuest()) return;
  const saved = savedMarket();
  const ageMin = saved ? (Date.now() - new Date(saved.at).getTime()) / 60000 : Infinity;
  if (ageMin <= (state.store.settings.priceCacheMinutes || 10)) return;
  await refreshAllPrices();
  updatePriceStamp();
}

function gatherToggle(onChange) {
  const cb = h('input', { type: 'checkbox' }); cb.checked = !!state.store.settings.gatherFree;
  cb.addEventListener('change', async () => { await patch({ settings: { gatherFree: cb.checked } }); onChange(); });
  return h('label', { class: 'row', title: uiText("Markette satılmayan toplama malzemelerini (bitki, maden…) kendin topladığını varsayıp maliyetini 0 sayar") }, cb, h('span', { class: 'muted', text: uiText("Toplanan malzemeler bedava") }));
}

// A sale price far above its 7 day median is usually one overpriced listing nobody buys.
const SPIKE_RATIO = 2;
function isPriceSpike(price, median) { return median > 0 && price > median * SPIKE_RATIO; }
function sellSpike(r) {
  const m = state.market.get(String(r.id));
  if (!m) return false;
  if (r.sellWhere === 'world') return manualWorldPrice(r.id) == null && isPriceSpike(r.sell, m.worldMedian7d);
  return manualPrice(r.id) == null && isPriceSpike(r.sell, m.median7d);
}

function includeGear() { return state.store.settings.suggestGear !== false; }
function allowedSuggestion(id) {
  return includeGear() || !equipmentGroup(item(id));
}

function gearToggle(onChange) {
  const cb = h('input', { type: 'checkbox' });
  cb.checked = includeGear();
  cb.addEventListener('change', async () => {
    cb.disabled = true;
    try {
      await patch({ settings: { suggestGear: cb.checked } });
    } catch (e) {
      cb.checked = includeGear();
      toast(errText(e), true);
      return;
    } finally { cb.disabled = false; }
    if (cb.isConnected) onChange();
    if (!$('#suggestPopup').hidden) showSuggestionPopup();
  });
  return h('label', { class: 'row' }, cb, h('span', { class: 'muted', text: uiText("Silah ve ekipmanları dahil et") }));
}

// Most profitable crafts, one row per item (its best recipe).
function craftSuggestions(limit, profits = computeProfitRows()) {
  const rows = profits.filter(r => allowedSuggestion(r.id)).map(r => {
    const useBest = r.profitBest != null && (r.profit == null || r.profitBest > r.profit);
    return { ...r, top: useBest ? r.profitBest : r.profit, topCost: useBest ? r.unitBest : r.unitBuy, viaBest: useBest };
  }).filter(r => r.top != null && r.top > 0 && r.sell != null && !sellSpike(r) && !r.rmt);
  const byItem = new Map();
  for (const r of rows) if (!byItem.has(r.id) || byItem.get(r.id).top < r.top) byItem.set(r.id, r);
  return { top: [...byItem.values()].sort((a, b) => b.top - a.top).slice(0, limit), profitable: byItem.size };
}

// Best Local -> World resales at the latest prices. Items with a single World listing are skipped:
// one listing is easy to undercut and often a typo.
// Items with a Local price but no World listing right now: use the median of the cheapest World listing
// over the last 7 days (Questlog history) so they can still be suggested, clearly marked.
// Questlog records listing prices, not completed sales.
const PAST_WORLD_MIN_HOURS = 3, PAST_WORLD_MAX_ITEMS = 60;
const pastWorld = new Map();
async function loadPastWorld() {
  const snapshot = savedMarket();
  if (!snapshot || typeof loadHistory !== 'function') return;
  const ids = Object.entries(snapshot.prices || {})
    .filter(([id, m]) => (manualPrice(id) ?? m.price) > 0 && !((manualWorldPrice(id) ?? m.worldPrice) > 0) && !pastWorld.has(serverKey() + ':' + id))
    .map(([id]) => id).filter(id => item(id)?.tradable !== false && allowedSuggestion(id)).slice(0, PAST_WORLD_MAX_ITEMS);
  await Promise.all(ids.map(async id => {
    const points = await loadHistory(id, true, '7d').catch(() => null);
    const kept = points?.length ? Planner.trimOutliers(points).kept : [];
    const lows = kept.map(p => p.low).sort((a, b) => a - b);
    pastWorld.set(serverKey() + ':' + id, lows.length >= PAST_WORLD_MIN_HOURS
      ? { value: lows[Math.floor(lows.length / 2)], hours: lows.length, last: kept[kept.length - 1].t } : null);
  }));
}
function tradeSuggestions(limit) {
  const snapshot = savedMarket();
  if (!snapshot) return [];
  const out = [];
  for (const [id, m] of Object.entries(snapshot.prices || {})) {
    const local = manualPrice(id) ?? m.price;
    let world = manualWorldPrice(id) ?? m.worldPrice, past = null;
    if (local > 0 && !(world > 0)) {
      past = pastWorld.get(serverKey() + ':' + id);
      if (!past) continue;
      world = past.value;
      const it = state.store.items[id] || state.catalog?.get(id) || { id, name: uiText("Ürün #") + id };
      if (it.tradable === false || !allowedSuggestion(id)) continue;
      const est = CostEngine.tradeEstimate(local, world, null, 1);
      if (est.profit > 0) out.push({ id, it, local, world, past, ...est });
      continue;
    }
    if (local == null || world == null || (m.worldListings ?? 0) < 2) continue;
    if (manualWorldPrice(id) == null && isPriceSpike(world, m.worldMedian7d)) continue;
    if (rmtRisk(id, m, 'world')) continue;
    const it = state.store.items[id] || state.catalog?.get(id) || { id, name: uiText("Ürün #") + id };
    if (it.tradable === false || !allowedSuggestion(id)) continue;
    const est = CostEngine.tradeEstimate(local, world, null, 1);
    if (est.profit > 0) out.push({ id, it, local, world, ...est });
  }
  return out.sort((a, b) => b.profit - a.profit).slice(0, limit);
}

// Two floating cards side by side, 5 trade and 5 craft suggestions, refreshed with the prices.
const POPUP_COUNT = 5;
// Minimized suggestion cards stay minimized (a small button at the bottom right) across automatic refreshes.
const popupMinimized = { trades: false, craft: false };
async function showSuggestionPopup(profits) {
  const box = $('#suggestPopup');
  if (!useQuest() || !savedMarket()) { box.hidden = true; return; }
  const snapshot = savedMarket();
  await loadCatalog();
  if (!useQuest() || savedMarket() !== snapshot || state.store.settings.autoRefresh === false) return;
  await loadPastWorld().catch(() => null);
  if (savedMarket() !== snapshot) return;
  const trades = tradeSuggestions(POPUP_COUNT), crafts = craftSuggestions(POPUP_COUNT, profits).top;
  if (!trades.length && !crafts.length) { box.hidden = true; return; }
  const entry = (it, line, onclick) => h('button', { class: 'pop-item', onclick },
    iconEl(it, 'sm'),
    h('span', { class: 'pop-main' }, h('span', { class: `grade-${it.grade || ''}`, text: it.name }), h('small', { text: line })));
  const time = new Date(savedMarket().at).toLocaleTimeString(uiText("tr-TR"), { hour: '2-digit', minute: '2-digit' });
  const card = (key, title, list, empty) => {
    const close = node => { node.remove(); if (!box.children.length) box.hidden = true; };
    const el = h('div', { class: 'suggest-popup', 'data-key': key },
      h('header', {}, h('strong', { text: title + ' · ' + time }),
        h('span', { class: 'pop-actions' },
          h('button', { class: 'btn ghost small pop-min', 'aria-label': uiText("Küçült"), title: uiText("Küçült"), text: '–', onclick: () => { popupMinimized[key] = true; el.replaceWith(mini); } }),
          h('button', { class: 'btn ghost small', 'aria-label': uiText("Kapat"), text: '×', onclick: () => close(el) }))),
      list.length ? list : h('div', { class: 'muted small', text: empty }));
    const mini = h('button', { class: 'suggest-mini', 'data-key': key, title: uiText("Aç"), onclick: () => { popupMinimized[key] = false; mini.replaceWith(el); } },
      h('span', { text: '▴ ' + title }), h('span', { class: 'suggest-mini-count', text: String(list.length) }));
    return popupMinimized[key] ? mini : el;
  };
  box.replaceChildren(
    card('trades', uiText("Al-Sat"), trades.map(t => entry(t.it,
      t.past ? `${uiText("Local al ")}${fmt(t.local)} → ${uiText("World sat ~")}${fmt(t.world)} · +${fmt(t.profit)} · ⚠ ${fill("World'de şu an ilan yok. Fiyat son 7 günün en ucuz ilanlarının ortancası ({hours} saat).", { hours: t.past.hours })}`
      : `${uiText("Local al ")}${fmt(t.local)} → ${uiText("World sat ")}${fmt(t.world)} · +${fmt(t.profit)}${range24h(t.id) ? ' · ' + uiText("24s ") + rangeText(t.id) : ''}`,
      () => { box.hidden = true; openTrades(t.it.name); })), uiText("Şu an kârlı al-sat yok.")),
    card('craft', 'Craft', crafts.map(c => entry(item(c.id),
      `+${fmt(c.top)} · ${uiText("sat: ")}${WHERE_LONG[c.sellWhere] || ''} ${fmt(c.sell)}${c.viaBest ? ' · ' + uiText("en ucuz yol") : ''}`,
      () => { box.hidden = true; openItem(c.id); })), uiText("Şu an kârlı craft yok.")));
  box.hidden = false;
}

const AUTO_REFRESH_MS = 5 * 60 * 1000;
let autoTimer = null;
function scheduleAutoRefresh() {
  clearInterval(autoTimer); autoTimer = null;
  if (useQuest() && state.store.settings.autoRefresh !== false) autoTimer = setInterval(autoRefresh, AUTO_REFRESH_MS);
}
async function autoRefresh() {
  if (!useQuest() || refreshing) return;
  try { await refreshAllPrices(); }
  catch (e) { toast(uiText("Otomatik yenileme başarısız. ") + errText(e), true); return; }
  updateProfitRows();
  document.querySelector('.profit-table-wrap')?.dispatchEvent(new Event('pricesupdated'));
  updatePriceStamp(); renderTree(); renderDetail(); refreshList();
  await showSuggestionPopup(profitState.rows);
  try { checkOpportunities(); } catch (e) { console.warn('Opportunities:', e); }
  if (typeof Mascot !== 'undefined') Mascot.cheer();
}

async function openSuggest() {
  const body = h('div', { class: 'suggest-grid' }, h('div', { class: 'muted', style: 'padding:20px', text: uiText("Hesaplanıyor…") }));
  const status = h('div', { class: 'small muted' });
  const srv = state.servers.find(x => String(x.serverId) === String(state.store.settings.serverId));
  modal(`${uiText("En kârlı ürünler · İlk ")}${SUGGESTION_LIMIT} · ${state.store.settings.region} ${srv ? srv.serverName : ''}`, h('div', {}, h('div', { class: 'row' }, gatherToggle(draw), gearToggle(draw), h('span', { class: 'grow' })), status, body), [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  document.querySelector('.modal').classList.add('wide');
  let warning = "";
  try { await Promise.all([ensureFreshPrices(), loadCatalog()]); }
  catch (e) { status.textContent = `${uiText("Fiyatlar güncellenemedi (")}${errText(e)}${uiText("), kayıtlı fiyatlar kullanılıyor.")}`; }
  warning = status.textContent ? uiText("Güncelleme başarısız · ") : '';
  draw();
  function draw() {
    if (!body.isConnected) return;
    renderSuggestions(body, status, warning);
  }
}

function renderSuggestions(body, status, warning) {
  const tax = uiText("Server %10 · World %20");
  const { top, profitable } = craftSuggestions(SUGGESTION_LIMIT);
  const byItem = { size: profitable };
  const saved = savedMarket();
  status.textContent = warning + `${uiText(includeGear() ? "Bütün craft itemleri · vergi " : "Ekipman hariç · vergi ")}${tax} · ${saved ? uiText("fiyatlar ") + new Date(saved.at).toLocaleTimeString(uiText("tr-TR"), { hour: '2-digit', minute: '2-digit' }) : uiText("elle girilen fiyatlar")} · ${byItem.size}${uiText(" kârlı ürün bulundu · ")}${top.length}${uiText(" öneri")}`;
  if (!top.length) {
    const all = computeProfitRows().filter(r => allowedSuggestion(r.id));
    const sellable = new Set(all.filter(r => r.sell != null).map(r => r.id)).size;
    const calc = new Set(all.filter(r => r.profit != null || r.profitBest != null).map(r => r.id)).size;
    body.replaceChildren(h('div', { class: 'muted', style: 'padding:20px', text: `${uiText("Şu an kârlı bir item bulunamadı. Markette satış fiyatı olan ")}${sellable}${uiText(" craft item'ından ")}${calc}${uiText(" tanesinin bütün malzeme fiyatları biliniyor, hepsi zararda. Eksik malzemelerin fiyatını elle girebilir ya da \"Toplanan malzemeler bedava\"yı açabilirsin.")}` }));
    return;
  }
  body.replaceChildren(...top.map((r, i) => {
    const it = item(r.id);
    const pct = r.topCost ? (r.top / r.topCost) * 100 : null;
    const warn = r.listings != null && r.listings <= 2;
    return h('div', { class: 'sug-card', onclick: () => { closeModal(); openItem(r.id); }, title: uiText("Craft ağacını aç") },
      h('div', { class: 'sug-rank', text: `#${i + 1}` }),
      h('div', { class: 'card-head' }, iconEl(it), h('div', { class: 'li-main' }, h('div', { class: `card-name grade-${it.grade}`, text: it.name }), h('div', { class: 'card-sub', text: r.recipe.name || '' }))),
      saleAdvice(r),
      priceFloor(r.topCost,r.wPrice),
      h('div', { class: 'sug-profit', text: `+${fmt(r.top)}` }),
      h('div', { class: 'sug-pct', text: pct != null ? uiPercent(pct.toFixed(0))+uiText(" kâr") : '' }),
      h('div', { class: 'card-prices' },
        h('span', { class: 'k', text: `${uiText("Satış · ")}${WHERE_TR[r.sellWhere] || ''}` }), h('span', { class: 'v', text: fmt(r.sell) }),
        h('span', { class: 'k', text: uiText("Vergi sonrası") }), h('span', { class: 'v', text: fmt(r.net) }),
        h('span', { class: 'k', text: r.viaBest ? uiText("Maliyet (en ucuz yol)") : uiText("Malzeme maliyeti") }), h('span', { class: 'v', text: fmt(r.topCost) }),
        h('span', { class: 'k', text: uiText("Malzemeler") }), h('span', { class: 'v small', text: fromText(r.from) }),
        h('span', { class: 'k', text: uiText("İlan sayısı") }), h('span', { class: `v ${warn ? 'warn' : ''}`, text: r.listings ?? '—' })),
      warn ? h('div', { class: 'cycle-note', text: uiText("Az ilan var, fiyat yanıltıcı olabilir") }) : null,
      r.viaBest ? h('div', { class: 'small muted', style: 'margin-top:4px', text: uiText("Bazı alt malzemeleri craft etmek daha ucuz") }) : null);
  }));
}

async function runItemSync(force) {
  const all = Object.values(state.store.items);
  if (!force && state.store.itemsSyncedAt && ['Usable_001','Misc_001','Equip_Weapon','Equip_Armor','Equip_Accessory','Usable_Skin','Housing'].every(c=>all.some(i=>i.cat1===c))) return;
  const st = $('#syncStatus');
  window.api.onSyncProgress((p) => {
    st.textContent = p.finished ? (p.error ? uiText("item listesi indirilemedi") : '') : `${uiText("item listesi ")}${Math.round(100 * p.done / (p.total || 1))}%`;
  });
  const r = await window.api.syncAllItems();
  state.store = await window.api.getStore();
  if (r && r.ok) { loadSavedPrices(); toast(`${r.count.toLocaleString(uiText("tr-TR"))}${uiText(" item indirildi")}`); state.categories = await window.api.listCategories().catch(() => state.categories); renderAll(); refreshList(); }
}

function productCounts(){
  const products=[...state.market].filter(([id])=>isTracked(item(id)));
  return {serverCount:products.filter(([,v])=>v.price!=null).length,worldCount:products.filter(([,v])=>v.worldPrice!=null).length};
}
function updatePriceStamp() {
  const counts=productCounts();
  const saved = savedMarket();
  const b = $('#priceSourceBadge');
  if (!useQuest()) { document.querySelectorAll('.source').forEach(c=>c.classList.remove('selected')); b.textContent = uiText("Malzemeler · Elle giriş"); b.title=uiText("Malzeme fiyatlarını aç"); return; }
  if(useQuest()){b.textContent=saved?uiText("Malzemeler · ")+counts.serverCount+' S / '+counts.worldCount+' W · '+new Date(saved.at).toLocaleTimeString(uiText("tr-TR"),{hour:'2-digit',minute:'2-digit'}):uiText("Questlog · veri yok"); b.title='Local · '+localSource()+' | World · Questlog';
  $('#refreshPricesBtn').classList.toggle('selected',!!saved);return;}

}

function renderAll() { renderServerSelect(); updatePriceStamp(); renderCatTree(); renderTree(); renderDetail(); }

// ---------- boot ----------
async function boot() {
  state.store = await window.api.getStore();
  state.servers = await window.api.listServers(state.store.settings.region).catch(() => []);
  state.categories = await window.api.listCategories().catch(() => []);
  await loadMorphs();
  loadSavedPrices();
  renderAll();
  if (typeof onPricesLoaded === 'function') onPricesLoaded();
  if (useQuest()) loadQuest().then(() => { if (state.store.settings.autoRefresh !== false) showSuggestionPopup(); });
  // an opportunity notification opens its list
  window.api.onNotifyClick?.(action => { closeModal(); ({ MustBuy: openMustBuy, MustCraft: openMustCraft, MustTrade: () => openTrades() })[action]?.(); });
  scheduleAutoRefresh();
  $('#regionSelect').addEventListener('change', onServerChange);
  $('#serverSelect').addEventListener('change', onServerChange);
  $('#searchInput').addEventListener('input', onSearchInput);
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('#fCraft').addEventListener('change', () => { renderCatTree(); refreshList(); });
  $('#fTrade').addEventListener('change', () => {renderCatTree();refreshList();});
  $('#settingsBtn').addEventListener('click', openSettings);
  $('#gatheringBtn').addEventListener('click', openGatheringPanel);
  $('#profitBtn').addEventListener('click', openProfitPanel);
  $('#tradeBtn').addEventListener('click', openTrades);
  $('#mustCraftBtn').addEventListener('click', () => openMustCraft());
  $('#refreshPricesBtn').addEventListener('click',refreshFrom);
  $('#exportBtn').addEventListener('click', async () => { const p = await window.api.exportData(); if (p) toast(uiText("Dışa aktarıldı")); });
  $('#importBtn').addEventListener('click', async () => { const s = await window.api.importData(); if (s) { state.store = s; renderAll(); toast(uiText("İçe aktarıldı")); } });
  window.addEventListener('resize', () => { sizeCanvasToView(); requestAnimationFrame(drawEdges); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  enablePan();
  enableZoom();
  setTab('cats');
  runItemSync(false);
}
const updateDialog = $('#appUpdate');
updateDialog.addEventListener('cancel', event => event.preventDefault());
window.api.onUpdate(({ phase, version, percent }) => {
  if (phase === 'error') {
    updateDialog.close();
    toast(uiText('Güncelleme başarısız. Mevcut sürüm kullanılmaya devam ediyor.'), true);
    return;
  }
  $('#updateTitle').textContent = uiText('Güncelleniyor…');
  $('#updateDetail').textContent = 'v' + version + ' · ' +
    (phase === 'install' ? uiText('Yeniden başlatılıyor…') : uiPercent(percent));
  $('#appUpdate progress').value = percent;
  if (!updateDialog.open) updateDialog.showModal();
});
// Start after planning.js has registered the watchlist and price alerts.
window.addEventListener("DOMContentLoaded", boot, { once: true });

function openQuest(){
  const status=h('p'), list=h('tbody');
  const search=h('input',{type:'search',placeholder:uiText("Tarif veya meslek ara"),oninput:render});
  const refresh=h('button',{class:'btn primary',text:uiText("Yenile"),onclick:load});
  let data;
  const names=new Map();
  for(const [id,item] of Object.entries(state.store.items)){
    if(!item.name || !recipeBrowserGroup(item)) continue;
    const name=item.name.trim().toLowerCase();
    names.set(name,names.has(name)?null:id);
  }
  const baseName=name=>name.replace(/\s*×\s*\d+$/u,"").trim().toLowerCase();
  function recipeLink(name){
    const id=names.get(baseName(name));
    if(!id)return name;
    return h('button',{class:'recipeLink',text:name,title:uiText("Üretim ağacını aç"),onclick:()=>{
      closeModal();openItem(id);
    }});
  }
  const key='questlog:bakarma:v1';
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved?.rows?.length)show(saved,true);
  } catch {}
  function render(){
    const q=search.value.toLowerCase().trim();
    const rows=data?.rows.filter(r=>(r.name+' '+r.job).toLowerCase().includes(q))||[];
    list.replaceChildren(...rows.map(r=>h('tr',{},
      h('td',{},recipeLink(r.name),h('small',{text:r.detail})),h('td',{text:r.job}),
      ...[r.cost,r.sale,r.profit,r.margin].map((n,i)=>h('td',{text:fmt(n)+(i===3?'%':''),class:i>=2?'gain':''})))));
  }
  function show(value,offline){
    data={...value,rows:value.rows.filter(r=>names.has(baseName(r.name)))};
    status.textContent=(offline?uiText("Bağlantı kurulamadı. Kayıtlı sonuçlar"):'Questlog')+' · '+data.rows.length+uiText(" tarif · ")+new Date(data.at).toLocaleString(uiText("tr-TR"));
    render();
  }
  async function load(){
    refresh.disabled=true;
    status.textContent=data?uiText("Kayıtlı tablo gösteriliyor · Yenileniyor…"):uiText("Bakarma fiyatları alınıyor…");
    try{show(await window.api.questBakarma(),false); try{localStorage.setItem(key,JSON.stringify(data))}catch{}}
    catch{if(data)show(data,true);else status.textContent=uiText("Questlog verisi alınamadı.")}
    finally{refresh.disabled=false}
  }
  modal(uiText("Questlog · Bakarma ilk 50 içindeki ürün ve malzemeler"),h('div',{class:'quest'},
    h('p',{text:uiText("Satış tutarı kesinti sonrasıdır. Başarı olasılığı Questlog tarafından hesaba katılır. World Market fiyatları bu tabloda yer almaz.")}),
    h('div',{class:'row'},search,refresh,h('button',{class:'btn',text:uiText("Kapat"),onclick:closeModal})),status,
    h('table',{},h('thead',{},h('tr',{},[uiText("Tarif"),uiText("Meslek"),uiText("Maliyet"),uiText("Net satış"),uiText("Kâr"),uiText("Marj")].map(text=>h('th',{text})))),list)),[]);
  load();
}
$('#questBtn').onclick=openQuest;

// Ingredient coverage for the active market snapshot, including missing listings.
function openMaterials(){
  const ids=materialIds();
  for(const it of Object.values(state.store.items)) if(isMaterial(it)) ids.add(String(it.id));
  const rows = [...ids].map(id=>{
    const mk = useQuest() ? state.market.get(id) : null;
    return {id,name:item(id).name || id,mk,price:buyPrice(id),source:buySource(id),
      server:serverPrice(id),world:worldPrice(id)};
  }).sort((a,b)=>Number(b.price!=null)-Number(a.price!=null)||a.name.localeCompare(b.name));
  const body=h('tbody'),info=h('p',{class:'small muted'});
  const search=h('input',{type:'search',placeholder:uiText("Malzeme veya ID ara"),oninput:draw});
  const options=[
    [uiText("Tümü"),()=>true],[uiText("İlanı olanlar"),x=>x.mk?.price!=null||x.mk?.worldPrice!=null],
    [uiText("İki pazarda da ilanı olanlar"),x=>x.mk?.price!=null&&x.mk?.worldPrice!=null],
    [uiText("İlanı olmayanlar"),x=>x.mk?.price==null&&x.mk?.worldPrice==null],
    [uiText("Alış fiyatı eksik"),x=>x.price==null]
  ];
  const filter=h('select',{onchange:draw},options.map(([text],value)=>h('option',{value,text})));
  const snapshot=savedMarket();
  const label=useQuest()?sourceLabel():uiText("Elle giriş");
  const listed=rows.filter(options[1][1]).length;
  function cell(value,manual,at,count,active){
    return h('td',{class:active?'gain':'',title:at?new Date(at).toLocaleString(uiText("tr-TR")):''},fmt(value),
      manual?h('small',{text:uiText("elle")}):count?h('small',{text:count+uiText(" ilan")}):null);
  }
  function draw(){
    const query=search.value.toLowerCase().trim();
    const visible=rows.filter(options[filter.selectedIndex][1]).filter(x=>x.name.toLowerCase().includes(query)||x.id.includes(query));
    info.textContent=visible.length+uiText(" satır · ")+listed+'/'+rows.length+uiText(" malzemede ilan var · ")+label+
      (snapshot?uiText(" · Son indirme ")+new Date(snapshot.at).toLocaleString(uiText("tr-TR")):'')+uiText(" · — fiyat yok");
    body.replaceChildren(...visible.map(x=>h('tr',{},
      h('td',{},h('button',{class:'recipeLink',text:x.name,onclick:()=>{closeModal();openItem(x.id)}}),h('small',{text:x.id})),
      cell(x.server,manualPrice(x.id)!=null,x.mk?.capturedAt,x.mk?.listings,x.source==='server'),
      cell(x.world,manualWorldPrice(x.id)!=null,x.mk?.worldAt,x.mk?.worldListings,x.source==='world'),
      cell(npcPrice(x.id),false,null,null,x.source==='npc'),
      h('td',{text:WHERE_TR[x.source]||'—'}),h('td',{text:fmt(x.price)}))));
  }
  modal(uiText("Malzeme fiyatları · ")+$('#serverSelect').selectedOptions[0]?.textContent,h('div',{class:'quest'},
    h('div',{class:'row'},search,filter,h('button',{class:'btn',text:uiText("Kapat"),onclick:closeModal})),info,
    h('table',{},h('thead',{},h('tr',{},[uiText("Malzeme"),'Server','World','NPC',uiText("Alım yeri"),uiText("Birim maliyet")].map(text=>h('th',{text})))),body)),[]);
  draw();
}
$('#priceSourceBadge').onclick=openMaterials;



function saleAdvice(r) {
  const world=r.sellWhere==='world';
  const title=world?uiText("World’de sat"):uiText("Local’de sat");
  let reason;
  if(r.localExcluded) reason=uiText("World fiyatı daha düşük. Alıcılar Local ilanını tercih etmeyebilir.");
  else if(r.sPrice==null || r.wPrice==null) reason=world?uiText("Local fiyatı yok."):uiText("World fiyatı yok.");
  else {
    const gain=Math.abs(r.wNet-r.sNet);
    reason=gain<0.5?uiText("İki pazarda net gelir aynı."):uiText("Vergi sonrası ")+fmt(gain)+uiText(" Kina daha fazla kazanırsın.");
  }
  return h('div',{class:'sale-advice '+r.sellWhere},
    h('strong',{text:uiText("Öneri · ")+title}),h('div',{text:reason}));
}

function showTradeHistory(r) {
  const dialog=h('dialog',{class:'trade-history','aria-labelledby':'history-title'});
  const body=h('tbody',{'aria-live':'polite'});
  dialog.append(
    h('div',{class:'history-head'},iconEl(r.it,'sm'),
      h('strong',{id:'history-title',text:r.it.name}),
      // craftable items: open the craft tree (how to craft it) from here
      recipesOf(r.id).some(x=>x.type!=='npc'&&(x.ingredients||[]).length)?h('button',{class:'btn primary how-craft',text:uiText("🌳 Nasıl craftlanır"),title:uiText("Craft ağacını aç"),onclick:()=>{dialog.close();closeModal();openItem(String(r.id));}}):null,
      h('button',{class:'btn',text:uiText("Kapat"),onclick:()=>dialog.close()})),
    h('p',{text:uiText("Son 24 saat · Birim fiyat (Kina)")}),
    h('table',{},h('thead',{},h('tr',{},['Pazar','En düşük','En yüksek'].map(label=>h('th',{text:uiText(label)})))),body),
    // last week's chart below the 24h table
    (()=>{historyRange.value='7d';const s=historySection(r.id);return s?h('div',{class:'trade-chart'},s):'';})(),
    h('p',{class:'muted',text:uiText("Questlog’da kaydedilen en ucuz ilanların fiyat aralığıdır. Gerçekleşen satışlar gösterilmez.")}));
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  dialog.addEventListener('close',()=>dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  for (const market of ['Local','World']) {
    const row=h('tr',{},h('th',{scope:'row',text:market}));
    const message=text=>row.replaceChildren(row.firstChild,h('td',{colspan:2,class:'muted',text}));
    body.append(row);
    if(!useQuest()){message(uiText("Otomatik fiyatlar kapalı"));continue;}
    message(uiText("Yükleniyor…"));
    window.api.itemRange(r.id,market==='World').then(range=>{
      if(!range){message(uiText("İlan verisi yok"));return;}
      row.replaceChildren(row.firstChild,h('td',{text:fmt(range.low)}),h('td',{text:fmt(range.high)}));
    }).catch(()=>message(uiText("Geçmiş alınamadı")));
  }
}

async function openTrades(initialQuery=''){
  const server=state.servers.find(x=>String(x.serverId)===String(state.store.settings.serverId));
  const status=h('div',{class:'muted',text:uiText("Fiyatlar kontrol ediliyor…")});
  const search=h('input',{type:'search',placeholder:uiText("Ürün adı veya ID ara"),oninput:draw});
  if(typeof initialQuery==='string')search.value=initialQuery;
  const groups={Equip_Weapon:uiText("Silahlar"),Equip_Armor:uiText("Zırhlar"),Equip_Accessory:uiText("Aksesuarlar"),Usable_001:uiText("Tüketim"),Usable_Skin:uiText("Görünüm"),Housing:uiText("Ev / Arsa"),Misc_001:uiText("Diğer malzemeler")};
  const category=h('select',{'aria-label':uiText("Kategori"),onchange:draw},
    [uiText("Tümü"),...Object.values(groups),uiText("Üretim Malzemeleri"),uiText("Diğer")].map(text=>h('option',{text,value:text})));
  const profitable=h('input',{type:'checkbox',onchange:draw});
  profitable.checked=true;
  const qty=h('input',{type:'number',value:1,min:1,max:99999,step:1,oninput:draw});
  const sort=h('select',{onchange:draw},h('option',{value:'profit',text:uiText("En yüksek net kâr")}),h('option',{value:'percent',text:uiText("En yüksek getiri (%)")}));
  const results=h('div',{class:'trade-results suggest-grid must-grid must-trade-grid'});
  const pages=h('div',{class:'trade-pages'});
  let page=0;
  let rows=[],ready=false;
  modal('⭐ MustTrade · '+(server?.serverName||serverKey())+' → World',
    h('div',{class:'trades'},
      h('div',{class:'trade-tools'},search,category,sort,h('label',{},profitable,uiText(" Yalnızca kârlılar")),h('label',{},uiText("Adet "),qty),h('button',{class:'btn',text:uiText("Kapat"),onclick:closeModal})),
      status,results,pages,
      h('div',{class:'small muted',text:uiText("Minimum satış, alış maliyetini vergi sonrası aşan ilk tam Kina fiyatıdır. Local %10, World %20 kesilir. * Local alt sınırı World ilanından yüksek. Getiri ve toplam kâr World satışına göredir. World daha ucuzsa Local kârı gösterilmez. Tüm adetler aynı fiyattan alınıp satılırsa geçerlidir. İlan sayısı stok adedi değildir. Satış ve yeniden takas imkânını oyunda kontrol et.")})
    ),[]);
  results.closest('.modal').classList.add('wide');
  let warning='';
  try{ await ensureFreshPrices(); }
  catch {warning=uiText("Güncelleme başarısız. ");}
  if(!results.isConnected)return;
  // Merge the full trade catalog locally without changing the crafting dictionary.
  const snapshot=savedMarket();
  const catalog=new Map(await loadCatalog());
  if(!results.isConnected)return;
  for(const it of Object.values(state.store.items)){
    const id=String(it.id);
    const base = catalog.get(id);
    catalog.set(id,{...base,...it,name:it.name||base?.name||uiText('Ürün #')+id,image:it.image||base?.image,cat1:it.cat1||base?.cat1});
  }
  for(const id of Object.keys(snapshot?.prices||{})){
    if(!catalog.has(id))catalog.set(id,{id,name:uiText("Ürün #")+id});
  }
  for(const [id,it] of catalog){
    const market=snapshot?.prices?.[id];
    if(it.tradable===false && !market)continue;
    const group=isMaterial(it)?uiText("Üretim Malzemeleri"):groups[it.cat1]||uiText("Diğer");
    const local=manualPrice(id)??market?.price,world=manualWorldPrice(id)??market?.worldPrice;
    const past=world==null&&local>0?pastWorld.get(serverKey()+':'+id):null;
    rows.push({it,id,market,group,local,world:world??past?.value??null,past});
  }
  const stamp=snapshot?uiText("Son indirme ")+new Date(snapshot.at).toLocaleString(uiText("tr-TR")):uiText("Elle girilen fiyatlar");
  ready=true;
  draw();
  // Items with a Local price but no World listing: load the 7 day World price, then redraw.
  loadPastWorld().then(()=>{ if(!results.isConnected)return; for(const r of rows){ if(r.world==null&&r.local>0){ const p=pastWorld.get(serverKey()+':'+r.id); if(p){r.past=p;r.world=p.value;} } } draw(true); }).catch(()=>{});

  function draw(keepPage){
    if(!ready)return;
    pages.replaceChildren();
    if(keepPage!==true)page=0;
    const n=qty.valueAsNumber;
    if(!Number.isInteger(n)||n<1||n>99999){results.textContent=uiText("1 ile 99.999 arasında bir adet gir.");return;}
    const query=search.value.trim().replace(/^(?:ürün|item|product)?\s*#\s*(?=\d+$)/iu, '').toLowerCase();
    const matching=rows.filter(r=>(category.value===uiText("Tümü")||category.value===r.group) &&
      (r.it.name.toLowerCase().includes(query)||r.id.includes(query)));
    const recalc=r=>Object.assign(r,CostEngine.tradeEstimate(r.local,r.world,null,n));
    matching.forEach(recalc);
    const visible=matching.filter(r=>!profitable.checked||r.profit>0||query)
      .sort((a,b)=>(b[sort.value]??-Infinity)-(a[sort.value]??-Infinity));
    function counts(){
      status.textContent=warning+matching.filter(r=>r.profit>0).length+uiText(" fırsat · ")+matching.length+uiText(" ürün · ")+stamp;
    }
    counts();
    if(!visible.length){
      results.textContent=matching.length?uiText("Bu grupta kârlı fırsat yok. Tüm ürünler için “Yalnızca kârlılar” seçimini kaldır."):uiText("Eşleşen ürün yok.");
      return;
    }
    const money=v=>v==null?'—':v.toLocaleString(uiText("tr-TR"),{maximumFractionDigits:1});
    const engine=CostEngine.createEngine({ recipes: engineRecipes(), priceOf });
    const listing=(price,count)=>money(price)+(count==null?'':' · '+count+uiText(" ilan"));
    // MustTrade cards: a star marks a return of 20% or more.
    function tradeCard(r){

      const figures=[[uiText("Local alış"),listing(r.local,r.market?.listings)],
        [r.past?uiText("World satış ~"):uiText("World satış"),r.past?money(r.world):listing(r.world,r.market?.worldListings)],
        [uiText("Min. satış / adet"),r.cost==null?'—':'World '+fmt(CostEngine.minimumPrices(r.cost)?.world??0)]];
      if(n>1)figures.push([uiText("World kâr × ")+fmt(n),money(r.totalProfit)]);
      const rmt=rmtRisk(r.id,r.market,'server',engine)||rmtRisk(r.id,r.market,'world',engine);
      const star=r.profit>0&&r.percent>=20&&!rmt;
      const card=mustCard(r.id,star,r.group,
        h('div',{class:'must-big-row'},h('span',{class:'sug-profit must-big '+(r.profit>0?'pos':r.profit<0?'neg':''),text:r.profit==null?'—':(r.profit>0?'+':'')+money(r.profit)}),
          h('span',{class:'sug-pct',text:r.percent==null?'':uiPercent(money(r.percent))})),
        figures,
        (r.past||rmt)?h('div',{class:'must-notes'},r.past?h('div',{class:'small warn',text:'⚠ '+fill("World'de şu an ilan yok. Fiyat son 7 günün en ucuz ilanlarının ortancası ({hours} saat).",{hours:r.past.hours})}):null,rmtChip(rmt)):null,true);
      card.dataset.trade=r.id;
      return card;
    }
    const pageCount=Math.ceil(visible.length/100);
    page=Math.min(page,pageCount-1);
    if(pageCount>1)pages.replaceChildren(
      h('button',{class:'btn small',text:uiText("‹ Önceki"),disabled:page===0,onclick:()=>{page--;draw(true)}}),
      h('span',{text:(page+1)+' / '+pageCount+' · '+visible.length+uiText(" sonuç")}),
      h('button',{class:'btn small',text:uiText("Sonraki ›"),disabled:page===pageCount-1,onclick:()=>{page++;draw(true)}}));
    results.scrollTop=0;
    results.replaceChildren(...visible.slice(page*100,page*100+100).map(tradeCard));
  }
}
