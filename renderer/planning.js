/* Aion2 Craft Market - planning tools: shopping list, batch craft, price alerts, price history, profit log, Odyle watch */
'use strict';

const MARKET_LABEL = () => ({ server: 'Local', world: 'World', any: uiText("Local veya World"), npc: 'NPC', other: uiText("Diğer") });

// Latest snapshot price, without manual overrides (alerts and the watch follow the market).
function snapshotPrice(id, market) {
  const m = savedMarket()?.prices?.[String(id)];
  if (!m) return null;
  const v = market === 'world' ? m.worldPrice : m.price;
  return v > 0 ? v : null;
}
function marketName(id) { return state.store.items[String(id)]?.name || state.catalog?.get(String(id))?.name || uiText("Ürün #") + id; }

// Search over the downloaded dictionary and the trade catalog, no network needed.
function localItemPicker(onPick, placeholder = uiText("Ürün veya malzeme ara")) {
  const input = h('input', { type: 'search', placeholder });
  const list = h('ul', { class: 'item-list picker-results' });
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) { list.replaceChildren(); return; }
    const seen = new Set(), found = [];
    const pool = [...Object.values(state.store.items), ...(state.catalog ? state.catalog.values() : [])];
    for (const it of pool) {
      const id = String(it.id);
      if (seen.has(id) || !String(it.name || '').toLowerCase().includes(q) && id !== q) continue;
      seen.add(id); found.push(state.store.items[id] || it);
      if (found.length >= 20) break;
    }
    list.replaceChildren(...(found.length ? found.map(it => h('li', { onclick: () => { onPick(String(it.id)); input.value = ''; list.replaceChildren(); } },
      iconEl(it, 'sm'), h('span', { class: `grade-${it.grade || ''}`, text: it.name }), h('span', { class: 'meta', text: it.category || '' })))
      : [h('li', { class: 'empty', text: uiText("Sonuç yok.") })]));
  });
  return h('div', { class: 'local-picker' }, input, list);
}

// ---------- shopping list and batch craft ----------
function shoppingState() {
  const s = state.store.shopping || {};
  return { targets: s.targets || [], checked: s.checked || {}, deep: s.deep !== false };
}
async function saveShopping(next) { await patch({ shopping: next }); updateToolBadges(); }
async function addToShopping(id, qty) {
  const s = shoppingState();
  const targets = s.targets.map(t => ({ ...t }));
  const cur = targets.find(t => String(t.itemId) === String(id));
  if (cur) cur.qty += qty; else targets.push({ itemId: String(id), qty });
  await saveShopping({ ...s, targets });
  toast(fill("{name} ×{qty} alışveriş listesine eklendi", { name: marketName(id), qty: fmt(qty) }));
}
function shoppingPlan(targets, deep) {
  const engine = CostEngine.createEngine({ recipes: engineRecipes(), priceOf: buyPrice });
  const info = (id) => {
    const where = buySource(id), mk = state.market.get(String(id)) || savedMarket()?.prices?.[String(id)];
    return { unit: buyPrice(id), where,
      listings: where === 'server' ? (mk?.listings ?? null) : where === 'world' ? (mk?.worldListings ?? null) : null,
      median: where === 'server' ? mk?.median7d : where === 'world' ? mk?.worldMedian7d : null };
  };
  const plan = Planner.planShopping({ targets, engine, recipesOf: treeRecipes, info, deep });
  // What the crafted targets bring in after tax, at today's best sale price.
  let revenue = 0, revenueMissing = [];
  plan.sales = targets.map(t => {
    const craft = plan.crafts.find(c => c.itemId === String(t.itemId));
    const made = craft?.made ?? t.qty;
    const sale = craft?.recipe?.morph ? null : bestSell(t.itemId);
    const mk = state.market.get(String(t.itemId));
    const listings = sale?.where === 'world' ? mk?.worldListings : mk?.listings;
    if (sale) revenue += sale.net * made; else revenueMissing.push(String(t.itemId));
    return { itemId: String(t.itemId), qty: t.qty, made, sale, listings: listings ?? null, crowded: sale && listings != null && made > listings * 3 };
  });
  plan.bound = plan.crafts.some(c => c.recipe?.morph && c.recipe.bound);
  plan.revenue = revenueMissing.length ? null : revenue;
  plan.profit = plan.revenue != null && plan.total != null ? plan.revenue - plan.total : null;
  plan.profitEstimate = plan.revenue != null && plan.estimate != null ? plan.revenue - plan.estimate : null;
  return plan;
}

function planSummary(plan, extra = []) {
  const pl = (n) => h('span', { class: `v ${n == null ? '' : n >= 0 ? 'good' : 'bad'}`, text: n == null ? '—' : (n >= 0 ? '+' : '') + fmt(n) });
  return h('div', { class: 'box kv' },
    h('span', { class: 'k', text: uiText("Malzeme + ücret (şu anki fiyat)") }), h('span', { class: 'v', text: plan.total == null ? fill("{n} fiyat eksik", { n: plan.missing.length }) : fmt(plan.total) }),
    plan.thin.length && plan.estimate !== plan.total ? [h('span', { class: 'k', title: uiText("İhtiyacın ilan sayısından fazla olan malzemelerde fazlası 7 günlük medyan fiyattan hesaplanır. İlan sayısı stok adedi değildir, bu yüzden kaba bir tahmindir."), text: uiText("Tahmini (ilan derinliğiyle)") }),
      h('span', { class: 'v warn', text: fmt(plan.estimate) })] : null,
    h('span', { class: 'k', text: uiText("Satış (vergi sonrası)") }), h('span', { class: 'v', text: fmt(plan.revenue) }),
    h('span', { class: 'k', text: uiText("Kâr") }), pl(plan.profit),
    plan.thin.length && plan.estimate !== plan.total ? [h('span', { class: 'k', text: uiText("Kâr (tahmini)") }), pl(plan.profitEstimate)] : null,
    extra);
}
function planWarnings(plan) {
  const notes = [];
  if (plan.bound) notes.push(uiText("Morph bağlı (bound) item verir. Tarifin bağlı malzeme kabul ettiğini kontrol et."));
  if (plan.sales.some(s => !s.sale && plan.crafts.find(c => c.itemId === s.itemId)?.recipe?.morph)) notes.push(uiText("Morph ile yapılan item bağlı olduğu için satış gelirine sayılmadı."));
  if (plan.thin.length) notes.push(fill("Az ilan: {names}. Bu kadar adet için fiyat yükselebilir.", { names: plan.thin.map(marketName).join(', ') }));
  for (const s of plan.sales) if (s.crowded) notes.push(fill("{name}: {made} adet satmak için markette sadece {n} ilan var, fiyat düşebilir.", { name: marketName(s.itemId), made: fmt(s.made), n: s.listings }));
  return notes.map(text => h('div', { class: 'cycle-note', text }));
}

// Detail panel: craft N of this item.
const batchQty = new Map();
function batchSection(id) {
  if (!treeRecipes(id).some(r => (r.ingredients || []).length)) return null;
  const qty = batchQty.get(String(id)) || 10;
  const input = h('input', { type: 'number', min: '1', max: '99999', step: '1', value: qty, class: 'qty-in' });
  const out = h('div');
  const draw = () => {
    const n = Math.max(1, Math.min(99999, Math.floor(Number(input.value) || 1)));
    batchQty.set(String(id), n);
    const plan = shoppingPlan([{ itemId: String(id), qty: n }], shoppingState().deep);
    const unit = plan.profit != null ? plan.profit / (plan.sales[0]?.made || n) : null;
    out.replaceChildren(planSummary(plan, unit != null ? [h('span', { class: 'k', text: uiText("Adet başı kâr") }), h('span', { class: 'v', text: (unit >= 0 ? '+' : '') + fmt(unit) })] : []), ...planWarnings(plan),
      plan.crafts.length > 1 ? h('div', { class: 'small muted', text: uiText("Alt malzemeler de craft ediliyor: ") + plan.crafts.slice(1).map(c => `${marketName(c.itemId)} ×${fmt(c.made)}`).join(', ') }) : null);
  };
  input.addEventListener('input', draw);
  draw();
  return [h('h3', {}, h('span', { text: uiText("Toplu craft") })),
    h('div', { class: 'row' }, h('span', { class: 'muted', text: uiText("Adet") }), input),
    out];
}

function openShopping() {
  const body = h('div', { class: 'shopping' });
  const draw = () => {
    if (!body.isConnected && body.parentNode) return;
    const s = shoppingState();
    const deepCb = h('input', { type: 'checkbox' }); deepCb.checked = s.deep;
    deepCb.addEventListener('change', async () => { await saveShopping({ ...shoppingState(), deep: deepCb.checked }); draw(); });
    const picker = localItemPicker(async (id) => { await addToShopping(id, 1); draw(); }, uiText("Craft edilecek ürünü ara ve ekle"));
    if (!s.targets.length) {
      body.replaceChildren(picker, h('div', { class: 'muted', style: 'padding:16px 0', text: uiText("Liste boş. Bir ürün ara ya da ürünün detayındaki \"Toplu craft\" bölümünden ekle.") }));
      return;
    }
    const plan = shoppingPlan(s.targets, s.deep);
    const setQty = async (i, v) => { const targets = s.targets.map(t => ({ ...t })); targets[i].qty = Math.max(1, Math.floor(Number(v) || 1)); await saveShopping({ ...s, targets }); draw(); };
    const remove = async (i) => { await saveShopping({ ...s, targets: s.targets.filter((_, j) => j !== i) }); draw(); };
    const toggle = async (id, on) => { const checked = { ...s.checked }; if (on) checked[id] = true; else delete checked[id]; await saveShopping({ ...s, checked }); draw(); };
    const remaining = plan.buys.filter(b => !s.checked[b.itemId]).reduce((sum, b) => sum + (b.total || 0), 0);
    const targetRows = s.targets.map((t, i) => {
      const q = h('input', { type: 'number', min: '1', step: '1', value: t.qty, class: 'qty-in' });
      q.addEventListener('change', () => setQty(i, q.value));
      const sale = plan.sales[i];
      return h('tr', {},
        h('td', {}, h('button', { class: 'recipeLink', text: marketName(t.itemId), onclick: () => { closeModal(); openItem(t.itemId); } })),
        h('td', {}, q),
        h('td', { class: 'num', text: sale?.made != null && sale.made !== t.qty ? `${fmt(sale.made)}` : fmt(t.qty) }),
        h('td', { class: 'num', text: sale?.sale ? `${WHERE_TR[sale.sale.where]} ${fmt(sale.sale.price)}` : '—' }),
        h('td', {}, h('button', { class: 'btn small danger', text: '✕', title: uiText("Sil"), onclick: () => remove(i) })));
    });
    const buyRows = plan.buys.sort((a, b) => (b.total || 0) - (a.total || 0)).map(b => {
      const cb = h('input', { type: 'checkbox' }); cb.checked = !!s.checked[b.itemId];
      cb.addEventListener('change', () => toggle(b.itemId, cb.checked));
      return h('tr', { class: s.checked[b.itemId] ? 'done' : '' },
        h('td', {}, cb),
        h('td', {}, h('div', { class: 'cell-item' }, iconEl(item(b.itemId), 'sm'), h('span', { class: `grade-${item(b.itemId).grade || ''}`, text: marketName(b.itemId) }))),
        h('td', { class: 'num', text: '×' + fmt(b.qty) }),
        h('td', {}, b.where ? h('span', { class: `chip-where where-${b.where}`, text: WHERE_LONG[b.where] }) : h('span', { class: 'none', text: uiText("fiyat yok") })),
        h('td', { class: 'num', text: fmt(b.unit) }),
        h('td', { class: 'num', text: fmt(b.total) }),
        h('td', { class: 'num small ' + (b.thin ? 'warn' : 'muted'), title: b.thin ? fill("{qty} adet gerekiyor, {n} ilan var. Fazlası 7 günlük medyandan: {price}", { qty: fmt(b.qty), n: b.listings, price: fmt(b.laterUnit) }) : '',
          text: b.listings == null ? '—' : (b.thin ? '⚠ ' : '') + b.listings }));
    });
    body.replaceChildren(
      h('div', { class: 'row' }, picker, h('label', { class: 'row' }, deepCb, h('span', { class: 'muted', text: uiText("Daha ucuzsa alt malzemeleri de craft et") })), h('span', { class: 'grow' }),
        h('button', { class: 'btn', text: uiText("Alınanları kâr takibine yaz"), title: uiText("İşaretli malzemeleri şu anki fiyatlarıyla alış olarak kaydeder"), onclick: () => logChecked(plan) }),
        h('button', { class: 'btn danger', text: uiText("Listeyi temizle"), onclick: async () => { if (!confirm(uiText("Alışveriş listesi silinsin mi?"))) return; await saveShopping({ targets: [], checked: {}, deep: s.deep }); draw(); } })),
      h('div', { class: 'shop-grid' },
        h('div', {},
          h('h3', { text: uiText("Craft edilecekler") }),
          h('table', { class: 'shop-table' }, h('thead', {}, h('tr', {}, [uiText("Ürün"), uiText("Adet"), uiText("Çıkacak"), uiText("Satış"), ''].map(t => h('th', { text: t })))), h('tbody', {}, targetRows)),
          planSummary(plan, [h('span', { class: 'k', text: uiText("Kalan alışveriş") }), h('span', { class: 'v', text: fmt(remaining) })]),
          ...planWarnings(plan),
          plan.crafts.length ? [h('h3', { text: uiText("Craft sırası") }), h('ol', { class: 'craft-steps' }, [...plan.crafts].reverse().map(c =>
            h('li', {}, h('strong', { text: marketName(c.itemId) }), ` · ${fmt(c.runs)}${uiText(" kez")} → ×${fmt(c.made)}`,
              c.recipe?.morph ? h('span', { class: 'tag morph', text: 'Morph' }) : null, c.fee ? h('span', { class: 'muted small', text: ` · ${uiText("Ücret ")}${fmt(c.fee)}` }) : null)))] : null),
        h('div', {},
          h('h3', { text: fill("Alınacaklar ({done}/{all})", { done: plan.buys.filter(b => s.checked[b.itemId]).length, all: plan.buys.length }) }),
          h('table', { class: 'shop-table' }, h('thead', {}, h('tr', {}, ['', uiText("Malzeme"), uiText("Adet"), uiText("Nereden"), uiText("Birim"), uiText("Toplam"), uiText("İlan")].map(t => h('th', { text: t })))), h('tbody', {}, buyRows)))));
  };
  modal(uiText("Alışveriş listesi"), body, [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  document.querySelector('.modal').classList.add('wide');
  draw();
}
async function logChecked(plan) {
  const s = shoppingState();
  const done = plan.buys.filter(b => s.checked[b.itemId] && b.unit != null);
  if (!done.length) { toast(uiText("Önce aldığın malzemeleri işaretle.")); return; }
  const at = new Date().toISOString();
  await addLedger(done.map(b => ({ id: uid(), at, itemId: b.itemId, kind: 'buy', market: ['server', 'world', 'npc'].includes(b.where) ? b.where : 'other', qty: b.qty, unit: b.unit })));
  toast(fill("{n} alış kâr takibine yazıldı", { n: done.length }));
}

// ---------- price alerts ----------
function alertsList() { return state.store.alerts || []; }
async function saveAlerts(list) { await patch({ alerts: list }); updateToolBadges(); }
function alertText(a) {
  return `${MARKET_LABEL()[a.market] || a.market} ${a.op === 'above' ? '≥' : '≤'} ${fmt(a.price)}`;
}
function alertForm(itemId, onDone) {
  const op = h('select', {}, h('option', { value: 'below', text: uiText("altına düşerse") }), h('option', { value: 'above', text: uiText("üstüne çıkarsa") }));
  const market = h('select', {}, ['any', 'server', 'world'].map(m => h('option', { value: m, text: MARKET_LABEL()[m] })));
  const now = () => { const id = itemId(); return id ? (snapshotPrice(id, 'server') ?? snapshotPrice(id, 'world')) : null; };
  const price = h('input', { type: 'number', min: '1', step: '1', placeholder: uiText("Fiyat"), class: 'qty-in wide-in' });
  const save = async () => {
    const id = itemId(), p = Math.floor(Number(price.value));
    if (!id) { toast(uiText("Önce bir ürün seç.")); return; }
    if (!(p > 0)) { toast(uiText("Geçerli bir fiyat gir.")); price.focus(); return; }
    await saveAlerts([...alertsList(), { id: uid(), itemId: String(id), market: market.value, op: op.value, price: p, createdAt: new Date().toISOString() }]);
    price.value = '';
    toast(fill("Alarm kuruldu: {name} {cond}", { name: marketName(id), cond: alertText({ market: market.value, op: op.value, price: p }) }));
    checkPriceAlerts();
    onDone?.();
  };
  price.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  price.addEventListener('focus', () => { if (!price.value && now()) price.placeholder = fill("şu an {p}", { p: fmt(now()) }); });
  return h('div', { class: 'row wrap' }, market, op, price, h('button', { class: 'btn small primary', text: uiText("Alarm kur"), onclick: save }));
}
function alertSection(id) {
  const mine = alertsList().filter(a => a.itemId === String(id));
  return [h('h3', {}, h('span', { text: uiText("Fiyat alarmı") })),
    mine.map(a => h('div', { class: 'row alert-row' + (a.triggered ? ' fired' : '') }, h('span', { text: '🔔' }), h('span', { class: 'grow', text: alertText(a) + (a.triggered ? ' · ' + uiText("tetiklendi") : '') }),
      h('button', { class: 'btn small danger', text: '✕', title: uiText("Sil"), onclick: async () => { await saveAlerts(alertsList().filter(x => x.id !== a.id)); renderDetail(); } }))),
    alertForm(() => id, () => renderDetail())];
}
let alertsChecking = false;
async function checkPriceAlerts() {
  if (alertsChecking || !useQuest() || !savedMarket() || !alertsList().length) return;
  alertsChecking = true;
  try {
    const { fired, alerts } = Planner.checkAlerts(alertsList(), snapshotPrice);
    if (JSON.stringify(alerts) !== JSON.stringify(alertsList())) await saveAlerts(alerts);
    for (const a of fired) {
      const title = fill("Fiyat alarmı: {name}", { name: marketName(a.itemId) });
      const body = fill("Şu an {price} ({cond})", { price: fmt(a.current), cond: alertText(a) });
      showToolPopup('alert:' + a.id, title, body, () => openItem(a.itemId));
      window.api.notify(title, body).catch(() => {});
    }
  } finally { alertsChecking = false; }
}
function openAlerts() {
  const body = h('div');
  let picked = null;
  const pickedLabel = h('span', { class: 'muted', text: uiText("ürün seçilmedi") });
  const picker = localItemPicker(id => { picked = id; pickedLabel.textContent = marketName(id); pickedLabel.className = ''; });
  const draw = () => {
    const rows = alertsList().map(a => {
      const s = snapshotPrice(a.itemId, 'server'), w = snapshotPrice(a.itemId, 'world');
      return h('tr', { class: a.triggered ? 'fired' : '' },
        h('td', {}, h('button', { class: 'recipeLink', text: marketName(a.itemId), onclick: () => { closeModal(); openItem(a.itemId); } })),
        h('td', { text: alertText(a) }), h('td', { class: 'num', text: fmt(s) }), h('td', { class: 'num', text: fmt(w) }),
        h('td', { text: a.triggered ? `🔔 ${uiText("tetiklendi")} ${a.firedAt ? new Date(a.firedAt).toLocaleString(uiText("tr-TR")) : ''}` : uiText("bekliyor") }),
        h('td', {}, h('button', { class: 'btn small danger', text: '✕', title: uiText("Sil"), onclick: async () => { await saveAlerts(alertsList().filter(x => x.id !== a.id)); draw(); } })));
    });
    body.replaceChildren(
      h('div', { class: 'box' }, h('div', { class: 'row' }, h('strong', { text: uiText("Yeni alarm") }), pickedLabel), picker, alertForm(() => picked, draw)),
      rows.length ? h('table', { class: 'shop-table' }, h('thead', {}, h('tr', {}, [uiText("Ürün"), uiText("Koşul"), 'Local', 'World', uiText("Durum"), ''].map(t => h('th', { text: t })))), h('tbody', {}, rows))
        : h('div', { class: 'muted', text: uiText("Henüz alarm yok.") }),
      h('div', { class: 'small muted', text: uiText("Alarmlar fiyatlar her yenilendiğinde kontrol edilir (otomatik yenileme açıksa 5 dakikada bir). Tetiklenince ekranda kart ve Windows bildirimi çıkar. Fiyat koşulun dışına çıkınca alarm yeniden kurulur.") }));
  };
  modal(uiText("Fiyat alarmları"), body, [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  draw();
}

// Floating cards for alerts and the Odyle watch, one per key.
function showToolPopup(key, title, text, onOpen) {
  let box = $('#toolPopup');
  if (!box) { box = h('aside', { id: 'toolPopup', class: 'tool-popup', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  box.querySelector(`[data-key="${CSS.escape(key)}"]`)?.remove();
  const card = h('div', { class: 'tool-card', dataset: { key } },
    h('header', {}, h('strong', { text: title }), h('button', { class: 'btn ghost small', 'aria-label': uiText("Kapat"), text: '×', onclick: () => card.remove() })),
    h('div', { text }),
    onOpen ? h('button', { class: 'btn small', text: uiText("Aç"), onclick: () => { card.remove(); onOpen(); } }) : null);
  box.prepend(card);
  while (box.children.length > 4) box.lastChild.remove();
}

// ---------- price history ----------
const historyCache = new Map();
const HISTORY_TTL = 10 * 60 * 1000;
function loadHistory(id, world, range) {
  const key = `${serverKey()}:${id}:${world ? 'w' : 's'}:${range}`;
  const hit = historyCache.get(key);
  if (hit && Date.now() - hit.at < HISTORY_TTL) return hit.promise;
  const promise = window.api.priceHistory(Number(id), world, range).then(Planner.cleanHistory);
  historyCache.set(key, { at: Date.now(), promise });
  promise.catch(() => historyCache.delete(key));
  return promise;
}
const historyRange = { value: '7d' };
function historySection(id) {
  if (!useQuest()) return null;
  const chart = h('div', { class: 'price-chart' }, h('div', { class: 'muted small', text: uiText("Yükleniyor…") }));
  const info = h('div', { class: 'small' });
  const buttons = ['24h', '7d', '30d'].map(r => h('button', { class: 'btn small' + (historyRange.value === r ? ' on' : ''), text: { '24h': uiText("24s"), '7d': uiText("7g"), '30d': uiText("30g") }[r],
    onclick: () => { historyRange.value = r; buttons.forEach(b => b.classList.toggle('on', b === buttons[['24h', '7d', '30d'].indexOf(r)])); load(); } }));
  const load = async () => {
    const range = historyRange.value;
    const [local, world] = await Promise.all([loadHistory(id, false, range).catch(() => null), loadHistory(id, true, range).catch(() => null)]);
    if (!chart.isConnected || range !== historyRange.value) return;
    if (!local?.length && !world?.length) { chart.replaceChildren(h('div', { class: 'muted small', text: uiText("Bu dönem için ilan geçmişi yok.") })); info.replaceChildren(); return; }
    drawChart(chart, [{ name: 'Local', cls: 'local', points: local || [] }, { name: 'World', cls: 'world', points: world || [] }], range);
    const lines = [];
    for (const [name, pts] of [['Local', local], ['World', world]]) {
      if (!pts?.length) continue;
      const { kept, dropped } = Planner.trimOutliers(pts);
      const lows = kept.map(p => p.low);
      lines.push(h('div', {}, h('strong', { text: name + ': ' }), fill("en düşük {low} · en yüksek {high} · ortalama {avg}", { low: fmt(Math.min(...lows)), high: fmt(Math.max(...lows)), avg: fmt(lows.reduce((a, b) => a + b, 0) / lows.length) }),
        dropped.length ? h('span', { class: 'muted', title: uiText("Ortancanın 3 katından pahalı ya da 3'te birinden ucuz saatler (yanlış fiyat veya olası RMT) hesaba katılmadı."), text: ' · ' + fill("{n} uç saat hariç", { n: dropped.length }) }) : null));
    }
    if (range !== '24h' && local?.length) {
      const ch = Planner.cheapestHour(local);
      if (ch && ch.saving > 0.5) lines.push(h('div', { class: 'good', text: fill("En ucuz saat (Local): {hour}:00 civarı · ortalama {avg}, günün ortalamasından {pct} ucuz. En pahalı: {worst}:00.", {
        hour: String(ch.hour).padStart(2, '0'), avg: fmt(ch.avg), pct: uiPercent((100 * ch.saving / ch.overall).toFixed(1)), worst: String(ch.worstHour).padStart(2, '0') }) }));
    }
    info.replaceChildren(...lines);
  };
  load();
  return [h('h3', {}, h('span', { text: uiText("Fiyat geçmişi") }), h('span', { class: 'range-buttons' }, buttons)), chart, info,
    h('div', { class: 'small muted', text: uiText("Saatlik en ucuz ilan fiyatı (Questlog). Tamamlanan satışlar yayınlanmıyor.") })];
}
// Simple SVG line chart; hovering shows the nearest hour.
function drawChart(box, series, range) {
  const W = 320, H = 130, L = 46, R = 6, T = 8, B = 20;
  const all = series.flatMap(s => s.points);
  const t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t));
  const scale = Planner.trimOutliers(all).kept;
  let lo = Math.min(...scale.map(p => p.low)), hi = Math.max(...scale.map(p => p.low));
  if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const x = t => L + (t1 === t0 ? 0 : (t - t0) / (t1 - t0)) * (W - L - R);
  const y = v => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - T - B);
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg' });
  for (const v of [hi, (hi + lo) / 2, lo]) {
    svg.append(mk('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), mk('text', { x: L - 4, y: y(v) + 3, 'text-anchor': 'end', class: 'axis' }, fmt(v)));
  }
  const day = t => new Date(t).toLocaleString(uiText("tr-TR"), range === '24h' ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit' });
  svg.append(mk('text', { x: L, y: H - 5, class: 'axis' }, day(t0)), mk('text', { x: W - R, y: H - 5, 'text-anchor': 'end', class: 'axis' }, day(t1)));
  for (const s of series) {
    if (!s.points.length) continue;
    svg.append(mk('polyline', { points: s.points.map(p => `${x(p.t).toFixed(1)},${y(p.low).toFixed(1)}`).join(' '), class: 'line ' + s.cls }));
  }
  const cursor = mk('line', { y1: T, y2: H - B, class: 'cursor', visibility: 'hidden' });
  svg.append(cursor);
  const legend = () => series.filter(s => s.points.length).map(s => h('span', { class: 'legend ' + s.cls, text: '● ' + s.name + '  ' }));
  const tip = h('div', { class: 'chart-tip small muted' }, legend());
  svg.addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect();
    const t = t0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (t1 - t0);
    const near = series.map(s => s.points.length ? [s, s.points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))] : null).filter(Boolean);
    if (!near.length) return;
    cursor.setAttribute('x1', x(near[0][1].t)); cursor.setAttribute('x2', x(near[0][1].t)); cursor.setAttribute('visibility', 'visible');
    tip.textContent = new Date(near[0][1].t).toLocaleString(uiText("tr-TR"), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' · ' +
      near.map(([s, p]) => `${s.name} ${fmt(p.low)}${p.listings != null ? ` (${p.listings}${uiText(" ilan")})` : ''}`).join(' · ');
  });
  svg.addEventListener('mouseleave', () => { cursor.setAttribute('visibility', 'hidden'); tip.replaceChildren(...legend()); });
  box.replaceChildren(svg, tip);
}

// ---------- profit log ----------
function ledgerList() { return state.store.ledger || []; }
async function addLedger(entries) { await patch({ ledger: [...ledgerList(), ...entries] }); }
function ledgerForm(initialId, onSaved) {
  let picked = initialId ? String(initialId) : null;
  const label = h('strong', { text: picked ? marketName(picked) : uiText("ürün seçilmedi") });
  const kind = h('select', {}, h('option', { value: 'buy', text: uiText("Alış") }), h('option', { value: 'sell', text: uiText("Satış") }));
  const market = h('select', {}, ['server', 'world', 'npc', 'other'].map(m => h('option', { value: m, text: MARKET_LABEL()[m] })));
  const qty = h('input', { type: 'number', min: '1', step: '1', value: 1, class: 'qty-in' });
  const unit = h('input', { type: 'number', min: '0', step: '1', placeholder: uiText("Birim fiyat"), class: 'qty-in wide-in' });
  const pad = n => String(n).padStart(2, '0');
  const d = new Date();
  const when = h('input', { type: 'datetime-local', value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` });
  const prefill = () => { if (!picked) return; const p = snapshotPrice(picked, market.value === 'world' ? 'world' : 'server'); if (p != null) unit.value = p; };
  market.addEventListener('change', prefill);
  const picker = localItemPicker(id => { picked = id; label.textContent = marketName(id); prefill(); });
  prefill();
  const save = async () => {
    const q = Math.floor(Number(qty.value)), u = Number(unit.value), at = new Date(when.value);
    if (!picked) { toast(uiText("Önce bir ürün seç.")); return; }
    if (!(q > 0) || !(u >= 0) || unit.value === '' || isNaN(at)) { toast(uiText("Adet, fiyat ve tarihi kontrol et.")); return; }
    await addLedger([{ id: uid(), at: at.toISOString(), itemId: picked, kind: kind.value, market: market.value, qty: q, unit: u }]);
    toast(uiText("Kaydedildi"));
    onSaved?.();
  };
  return h('div', { class: 'box ledger-form' },
    h('div', { class: 'row' }, h('span', { class: 'muted', text: uiText("Ürün:") }), label), picker,
    h('div', { class: 'row wrap' }, kind, market, h('span', { class: 'muted', text: uiText("Adet") }), qty, unit, when,
      h('button', { class: 'btn primary', text: uiText("Kaydet"), onclick: save })),
    h('div', { class: 'small muted', text: uiText("Satışlarda vergi düşülür: Local %10, World %20. NPC ve Diğer vergisizdir.") }));
}
function openLedger(initialId) {
  const body = h('div', { class: 'ledger' });
  const draw = () => {
    const sum = Planner.summarizeLedger(ledgerList());
    const card = (title, b) => h('div', { class: 'ledger-card' }, h('small', { text: title }),
      h('div', { class: 'big ' + (b.net >= 0 ? 'good' : 'bad'), text: (b.net >= 0 ? '+' : '') + fmt(b.net) }),
      h('div', { class: 'small muted', text: fill("harcanan {spent} · kazanılan {earned} · {n} kayıt", { spent: fmt(b.spent), earned: fmt(b.earned), n: b.count }) }));
    const table = (rows, keyText) => h('table', { class: 'shop-table' },
      h('thead', {}, h('tr', {}, [keyText, uiText("Harcanan"), uiText("Kazanılan (net)"), uiText("Kâr")].map(t => h('th', { text: t })))),
      h('tbody', {}, rows.map(r => h('tr', {}, h('td', { text: r.label }), h('td', { class: 'num', text: fmt(r.spent) }), h('td', { class: 'num', text: fmt(r.earned) }),
        h('td', { class: 'num ' + (r.net >= 0 ? 'pos' : 'neg'), text: (r.net >= 0 ? '+' : '') + fmt(r.net) })))));
    const dayLabel = k => new Date(k + 'T12:00').toLocaleDateString(uiText("tr-TR"), { weekday: 'short', day: '2-digit', month: '2-digit' });
    const entries = [...ledgerList()].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 200);
    body.replaceChildren(
      h('div', { class: 'ledger-cards' }, card(uiText("Bugün"), sum.today), card(uiText("Bu hafta"), sum.week), card(uiText("Toplam"), sum.all)),
      ledgerForm(initialId, draw),
      ledgerList().length ? h('div', { class: 'shop-grid' },
        h('div', {}, h('h3', { text: uiText("Günlük") }), table(sum.days.slice(0, 14).map(d => ({ ...d, label: dayLabel(d.key) })), uiText("Gün")),
          h('h3', { text: uiText("Haftalık") }), table(sum.weeks.slice(0, 8).map(w => ({ ...w, label: fill("{d} haftası", { d: dayLabel(w.key) }) })), uiText("Hafta"))),
        h('div', {}, h('h3', { text: uiText("Kayıtlar") }), h('table', { class: 'shop-table' },
          h('thead', {}, h('tr', {}, [uiText("Tarih"), uiText("Ürün"), uiText("İşlem"), uiText("Adet"), uiText("Birim"), uiText("Net"), ''].map(t => h('th', { text: t })))),
          h('tbody', {}, entries.map(e => { const v = Planner.entryValue(e); return h('tr', {},
            h('td', { class: 'small', text: new Date(e.at).toLocaleString(uiText("tr-TR"), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }),
            h('td', { text: marketName(e.itemId) }),
            h('td', { text: `${e.kind === 'sell' ? uiText("Satış") : uiText("Alış")} · ${MARKET_LABEL()[e.market] || e.market}` }),
            h('td', { class: 'num', text: fmt(e.qty) }), h('td', { class: 'num', text: fmt(e.unit) }),
            h('td', { class: 'num ' + (v >= 0 ? 'pos' : 'neg'), text: (v >= 0 ? '+' : '') + fmt(v) }),
            h('td', {}, h('button', { class: 'btn small danger', text: '✕', title: uiText("Sil"), onclick: async () => { await patch({ ledger: ledgerList().filter(x => x.id !== e.id) }); draw(); } }))); })))))
        : h('div', { class: 'muted', text: uiText("Henüz kayıt yok. Yaptığın alım ve satışları buraya yaz, gün ve hafta bazında kârını gösterir.") }));
    initialId = null;
  };
  modal(uiText("Kâr takibi"), body, [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  document.querySelector('.modal').classList.add('wide');
  draw();
}

// ---------- Market watch ----------
const WATCH_KEY = 'marketWatch.items';
function watchedItems() {
  try {
    const ids = JSON.parse(localStorage.getItem(WATCH_KEY));
    if (Array.isArray(ids)) return [...new Set(ids.filter(id => typeof id === 'string' && /^\d+$/.test(id)))];
  } catch {}
  return ['610610013']; // Odyle on first use only
}
function changeWatch(id, add) {
  const ids = watchedItems();
  if (ids.includes(id) === add) return;
  localStorage.setItem(WATCH_KEY, JSON.stringify(add ? [...ids, id] : ids.filter(key => key !== id)));
  if (!add) {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('watch:') && key.split(':')[2] === id) localStorage.removeItem(key);
    }
    for (const card of document.querySelectorAll('#toolPopup [data-key^="watch:"]')) {
      if (card.dataset.key.split(':')[2] === id) card.remove();
    }
  }
  renderWatchList(add ? id : null);
  if (add) checkWatch([id]);
}
// Star on each crafting tree card: filled = in the watch bar.
function syncStars() {
  const ids = new Set(watchedItems());
  for (const star of document.querySelectorAll('.star-btn')) {
    const on = ids.has(star.dataset.id);
    star.classList.toggle('on', on);
    star.textContent = on ? '★' : '☆';
    star.title = uiText(on ? "Takipten çıkar" : "Takibe al");
    star.setAttribute('aria-pressed', String(on));
  }
}
function starButton(id) {
  id = String(id);
  const star = h('button', { class: 'star-btn', dataset: { id },
    onclick: (e) => { e.stopPropagation(); changeWatch(id, !watchedItems().includes(id)); },
    ondblclick: (e) => e.stopPropagation() });
  const on = watchedItems().includes(id);
  star.classList.toggle('on', on);
  star.textContent = on ? '★' : '☆';
  star.title = uiText(on ? "Takipten çıkar" : "Takibe al");
  star.setAttribute('aria-pressed', String(on));
  return star;
}
// Selected items live in a popup under one button instead of a scrolling row.
function setWatchPanel(open) {
  const panel = $('#watchPanel');
  panel.hidden = !open;
  if (open) {
    // fixed to the button so the top bar's overflow does not clip it
    const r = $('#watchShow').getBoundingClientRect();
    panel.style.top = (r.bottom + 6) + 'px';
    panel.style.left = Math.max(8, Math.min(r.left, innerWidth - panel.offsetWidth - 8)) + 'px';
  }
  $('#watchShow').setAttribute('aria-expanded', String(open));
  $('#watchShow').classList.toggle('active', open);
}
// Selected items in a small always-on-top card at the bottom right while the app is in the background.
function overlayEnabled() { return state.store.settings.overlay === true; }
function overlayPayload() {
  const saved = savedMarket();
  return {
    title: uiText("Seçtiklerim"),
    time: saved ? new Date(saved.at).toLocaleTimeString(uiText("tr-TR"), { hour: '2-digit', minute: '2-digit' }) : '',
    items: watchedItems().map(id => {
      const local = snapshotPrice(id, 'server'), world = snapshotPrice(id, 'world');
      const value = local ?? world;
      return { id, name: marketName(id), value, price: value != null ? fmt(value) : '–', market: local != null ? 'Local' : world != null ? 'World' : '' };
    })
  };
}
function syncOverlay() {
  const box = $('#overlayToggle');
  if (box) box.checked = overlayEnabled();
  window.api.setOverlay?.(overlayEnabled(), overlayPayload()).catch(() => null);
}
$('#overlayToggle')?.addEventListener('change', async (e) => {
  await patch({ settings: { overlay: e.target.checked } });
  syncOverlay();
  if (e.target.checked) toast(uiText("Uygulamadan çıkıp oyuna geçince seçtiklerin sağ altta görünecek. Oyunu Pencereli ya da Kenarlıksız pencere modunda aç."));
});

function renderWatchList(addedId = null) {
  syncStars();
  syncOverlay();
  const list = $('#watchList');
  const ids = watchedItems();
  $('#watchShow').textContent = uiText("Seçtiklerimi göster") + ' (' + ids.length + ')';
  $('#watchEmpty').hidden = ids.length > 0;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)').matches;
  for (const chip of list.querySelectorAll('.watch-chip')) {
    if (ids.includes(chip.dataset.id)) continue;
    if (!motion) { chip.remove(); continue; }
    // Retire controls immediately, then collapse their space in the row.
    chip.inert = true;
    chip.querySelector('[id]')?.removeAttribute('id');
    chip.className = 'watch-exit';
    chip.animate([
      { width: chip.offsetWidth + 'px', opacity: 1 },
      { width: '0px', opacity: 0, transform: 'scale(.82)' }
    ], { duration: 175, easing: 'ease-out' }).finished.then(() => chip.remove(), () => chip.remove());
  }
  for (const id of ids) {
    const name = marketName(id);
    const local = snapshotPrice(id, 'server');
    const price = local ?? snapshotPrice(id, 'world');
    const source = serverKey() + (local == null ? ':world' : ':server');
    let chip = list.querySelector('.watch-chip[data-id="' + id + '"]');
    if (!chip) {
      chip = h('div', { class: 'watch-chip', dataset: { id } },
        h('button', { id: id === '610610013' ? 'watchBtn' : null, class: 'watch-price',
          onclick: () => { setWatchPanel(false); openWatch(id); } }, h('span'), document.createTextNode('')),
        h('button', { class: 'watch-remove', text: '×', title: uiText("Takipten çıkar"),
          onclick: () => changeWatch(id, false) }));
      list.append(chip);
      if (addedId === id && motion) chip.animate([
        { opacity: 0, transform: 'translateY(5px) scale(.9)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 260, easing: 'cubic-bezier(.2,.85,.3,1.25)' });
    }
    const button = chip.firstElementChild;
    button.title = fill("{name} · son 7 gün", { name });
    button.firstElementChild.textContent = name;
    button.lastChild.textContent = price != null ? ' · ' + fmt(price) : '';
    chip.lastElementChild.setAttribute('aria-label', uiText("Takipten çıkar") + ' · ' + name);
    const prev = Number(chip.dataset.price);
    if (motion && prev > 0 && price != null && prev !== Number(price) && source === chip.dataset.source) {
      const color = price < prev ? '#42edb0' : '#ff887d';
      chip.animate([
        { borderColor: color, color, boxShadow: 'inset 0 0 16px ' + color + '40' },
        {}
      ], { duration: 1250, easing: 'ease-out' });
    }
    chip.dataset.price = price ?? '';
    chip.dataset.source = source;
  }
}
async function openWatchPicker() {
  const search = h('input', { type: 'search', placeholder: uiText("Ürün adı veya ID ara") });
  const results = h('div', { class: 'watch-options' });
  const more = h('button', { class: 'btn', text: uiText("Daha fazla göster"), hidden: true });
  modal(uiText("Takibe ürün ekle"), h('div', { class: 'watch-picker' }, search, results, more),
    [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  const pool = new Map(await loadCatalog());
  if (!results.isConnected) return;
  const prices = savedMarket()?.prices || {};
  for (const [id, it] of Object.entries(state.store.items)) pool.set(id, it);
  for (const id of Object.keys(prices)) if (!pool.has(id)) pool.set(id, { id, name: marketName(id) });
  const tracked = new Set(watchedItems());
  const items = [...pool].filter(([id, it]) => /^\d+$/.test(id) && !tracked.has(id) && (prices[id] || it.tradable !== false))
    .sort(([a], [b]) => Number(!!prices[b]) - Number(!!prices[a]) || marketName(a).localeCompare(marketName(b)));
  let limit = 60;
  function draw() {
    const query = search.value.trim().toLowerCase().replace(/^(?:ürün|item|product)?\s*#\s*(?=\d+$)/, '');
    const matches = items.filter(([id]) => id.includes(query) || marketName(id).toLowerCase().includes(query));
    results.replaceChildren(...matches.slice(0, limit).map(([id, it]) =>
      h('button', { class: 'watch-option', dataset: { id }, onclick: () => { changeWatch(id, true); closeModal(); } },
        iconEl(it, 'sm'), h('span', { text: marketName(id) }),
        h('small', { text: '#' + id }), h('b', { text: fmt(snapshotPrice(id, 'server') ?? snapshotPrice(id, 'world')) }))));
    if (!matches.length) results.textContent = uiText("Sonuç yok.");
    more.hidden = matches.length <= limit;
  }
  search.oninput = () => { limit = 60; results.scrollTop = 0; draw(); };
  more.onclick = () => { limit += 60; draw(); };
  draw();
}
const WATCH_SHARE = 0.1; // alert inside the cheapest 10% of the last 7 days
async function watchStanding(id, market) {
  const points = await loadHistory(id, market === 'world', '7d');
  return Planner.priceStanding(snapshotPrice(id, market), points, WATCH_SHARE);
}
async function checkWatch(ids = watchedItems()) {
  const snapshot = savedMarket(), server = serverKey();
  if (!useQuest() || !savedMarket()) return;
  for (const id of ids) for (const market of ['server', 'world']) {
    if (serverKey() !== server || savedMarket()?.at !== snapshot.at) return;
    if (!watchedItems().includes(id) || !snapshotPrice(id, market)) continue;
    const st = await watchStanding(id, market).catch(() => null);
    if (serverKey() !== server || savedMarket()?.at !== snapshot.at || !watchedItems().includes(id)) continue;
    const key = `watch:${serverKey()}:${id}:${market}`;
    if (!st) continue;
    if (!st.cheap) { localStorage.removeItem(key); continue; }
    if (localStorage.getItem(key)) continue; // told once; re-arms when the price leaves the cheap zone
    localStorage.setItem(key, String(st.current));
    const title = fill("{name} almalısın, şu an çok ucuz!", { name: marketName(id) });
    const body = fill("{market} {price} · son 7 günün en ucuz %10'unda (7 gün: {low} – {high}, ortanca {median})", {
      market: MARKET_LABEL()[market], price: fmt(st.current), low: fmt(st.low), high: fmt(st.high), median: fmt(st.median) });
    showToolPopup(key, title, body, () => openWatch(id));
    window.api.notify(title, body).catch(() => {});
  }
}
async function openWatch(id = watchedItems()[0]) {
  if (!id) return openWatchPicker();
  const body = h('div', { class: 'watch' }, h('div', { class: 'muted', text: uiText("Yükleniyor…") }));
  modal(fill("{name} · son 7 gün", { name: marketName(id) }), body, [
    h('button', { class: 'btn', text: uiText("Craft ağacını aç"), onclick: () => { closeModal(); openItem(id); } }),
    h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  if (!useQuest()) { body.replaceChildren(h('div', { class: 'muted', text: uiText("Ayarlar bölümünden çevrimiçi fiyatları aç.") })); return; }
  const cards = [];
  for (const market of ['server', 'world']) {
    const st = await watchStanding(id, market).catch(() => null);
    const now = snapshotPrice(id, market);
    cards.push(h('div', { class: 'watch-card' + (st?.cheap ? ' cheap' : '') },
      h('small', { text: MARKET_LABEL()[market] }),
      h('div', { class: 'big', text: fmt(now) }),
      st ? [
        h('div', { class: st.cheap ? 'good' : 'muted', text: st.cheap ? uiText("Şu an çok ucuz, almalısın!") : fill("Son 7 günde saatlerin {pct} kadarında daha ucuzdu", { pct: uiPercent(Math.round(st.rank * 100)) }) }),
        h('div', { class: 'kv small' },
          h('span', { class: 'k', text: uiText("7 gün en düşük") }), h('span', { class: 'v', text: fmt(st.low) }),
          h('span', { class: 'k', text: uiText("7 gün en yüksek") }), h('span', { class: 'v', text: fmt(st.high) }),
          h('span', { class: 'k', text: uiText("7 gün ortanca") }), h('span', { class: 'v', text: fmt(st.median) }),
          h('span', { class: 'k', text: uiText("7 gün ortalama") }), h('span', { class: 'v', text: fmt(st.avg) }),
          h('span', { class: 'k', text: uiText("En ucuz %10 sınırı") }), h('span', { class: 'v good', text: fmt(st.threshold) }))
      ] : h('div', { class: 'muted small', text: now == null ? uiText("Şu an ilan yok.") : uiText("7 günlük geçmiş alınamadı.") })));
  }
  if (!body.isConnected) return;
  const chart = h('div', { class: 'price-chart' });
  body.replaceChildren(h('div', { class: 'watch-cards' }, cards), chart,
    h('div', { class: 'small muted', text: uiText("Fiyat son 7 günün saatlik en ucuz ilanlarının en ucuz %10'una girince ekrana kart ve Windows bildirimi gelir. Fiyatlar her yenilendiğinde kontrol edilir.") }));
  const [local, world] = await Promise.all([loadHistory(id, false, '7d').catch(() => []), loadHistory(id, true, '7d').catch(() => [])]);
  if (chart.isConnected && (local.length || world.length)) drawChart(chart, [{ name: 'Local', cls: 'local', points: local }, { name: 'World', cls: 'world', points: world }], '7d');
}

// ---------- wiring ----------
function updateToolBadges() {
  const set = (sel, n) => { const b = $(sel); if (b) b.dataset.count = n ? String(n) : ''; };
  set('#shoppingBtn', shoppingState().targets.length);
  set('#alertsBtn', alertsList().filter(a => a.triggered).length);
  renderWatchList();
}
// Called by app.js after new prices are loaded.
function onPricesLoaded() {
  refreshGoal();
  historyCache.clear();
  pastWorld.clear();
  updateToolBadges();
  checkPriceAlerts();
  loadCatalog().then(() => { renderWatchList(); checkWatch(); });
}
// Extra detail-panel sections, called by renderDetail.
function detailTools(id) {
  return [
    goalRecipes(id).length ? goalButton('Craft hedefi yap', () => startGoal(String(id)), 'small') : null,
    historySection(id),
    batchSection(id),
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn small', text: uiText("Kâr takibine kaydet"), onclick: () => openLedger(id) }))
  ].flat(Infinity).filter(Boolean);
}
$('#mustBuyBtn').addEventListener('click', () => openMustBuy());
$('#odyleBtn').addEventListener('click', () => openOdyle());

// ---------- cheapest way to obtain an item ----------
// Buy it directly or buy something it can be morphed from, also through several morphs in a row
// (e.g. Fresh Targena -> Targena). Every market of the first item is a separate method.
const ACQ_MAX_MORPHS = 3;
function acquisitionMethods(target) {
  const chains = [];
  const walk = (id, steps, seen) => {
    chains.push({ base: id, steps });
    if (steps.length >= ACQ_MAX_MORPHS) return;
    for (const r of state.morphs.get(id) || []) {
      if (seen.has(r.input)) continue;
      walk(r.input, [r, ...steps], new Set([...seen, r.input]));
    }
  };
  walk(String(target), [], new Set([String(target)]));
  const methods = [];
  for (const chain of chains) {
    // how many of the first item one target item needs
    const perTarget = chain.steps.reduce((q, r) => q * r.inputQty / r.outputQty, 1);
    const markets = [['server', serverPrice(chain.base)], ['world', worldPrice(chain.base)], ['npc', npcPrice(chain.base)]].filter(([, p]) => p > 0);
    const bound = chain.steps.some(r => r.bound);
    if (!markets.length) methods.push({ ...chain, perTarget, market: null, price: null, unit: null, bound });
    for (const [market, price] of markets) methods.push({ ...chain, perTarget, market, price, unit: price * perTarget, bound });
  }
  return methods.sort((a, b) => (a.unit ?? Infinity) - (b.unit ?? Infinity) || a.steps.length - b.steps.length);
}
async function openAcquisition(id, back) {
  await loadCatalog().catch(() => null);
  const methods = acquisitionMethods(id);
  const cheapest = methods.find(m => m.unit != null)?.unit;
  const place = m => ({ server: 'Local', world: 'World', npc: 'NPC' })[m] || '';
  const nameEl = itemId => h('span', { class: 'acq-item' }, iconEl(item(itemId), 'sm'), h('span', { text: marketName(itemId) }));
  const cards = methods.map((m, i) => {
    const steps = [h('div', { class: 'acq-step' },
      h('span', { class: 'acq-verb', text: uiText("Al") }), nameEl(m.base),
      h('span', { class: 'muted', text: m.market ? place(m.market) + ' · ' + fill("adet {price}", { price: fmt(m.price) }) : uiText("Markette ilan yok") }))];
    for (const r of m.steps) steps.push(h('div', { class: 'acq-step' },
      h('span', { class: 'acq-verb', text: 'Morph' }),
      h('span', { text: `${r.inputQty} ${marketName(r.input)} → ${r.outputQty} ` }), nameEl(r.output),
      h('span', { class: 'muted', text: [r.level ? fill("Seviye {n}", { n: r.level }) : '', r.bound ? uiText("bağlı (bound)") : ''].filter(Boolean).join(' · ') })));
    const extra = m.unit != null && cheapest != null && m.unit - cheapest >= 0.5 ? m.unit - cheapest : 0;
    return h('section', { class: 'acq-method' + (i === 0 && m.unit != null ? ' best' : '') + (m.unit == null ? ' missing' : '') },
      h('header', {},
        h('span', { class: 'acq-rank', text: '#' + (i + 1) }),
        h('strong', { text: m.steps.length ? fill("{name} al ve Morph yap", { name: marketName(m.base) }) : fill("Doğrudan {name} al", { name: marketName(id) }) }),
        h('span', { class: 'acq-price' }, m.unit == null ? uiText("fiyat yok") : fill("adet {price}", { price: fmt(m.unit) }),
          extra ? h('small', { text: ' +' + fmt(extra) }) : null)),
      steps,
      m.steps.length && m.unit != null ? h('div', { class: 'muted small', text: fill("1 {target} için {qty} {base} gerekir", {
        target: marketName(id), base: marketName(m.base), qty: +m.perTarget.toFixed(3) }) }) : null,
      m.bound ? h('div', { class: 'small acq-bound', text: uiText("Morph bağlı (bound) item verir. Satılamaz, sadece craftta kullanılır.") }) : null);
  });
  modal(fill("{name} · En ucuz elde etme yolu", { name: marketName(id) }), h('div', { class: 'acq-list' },
    h('p', { class: 'muted small', text: uiText("Yöntemler adet başı maliyete göre en ucuzdan en pahalıya sıralı. Morph oranları data/morph.json dosyasından gelir.") }),
    cards.length ? cards : h('p', { class: 'muted', text: uiText("Bu item için yöntem bulunamadı.") })),
    [back ? h('button', { class: 'btn', text: uiText("← Geri"), onclick: () => back() }) : null, h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
}

// ---------- MustBuy / MustCraft cards ----------
// A large icon card; clicking it opens the 1 week price chart.
// sellWorld: true / false shows the estimated time to sell on World / Local at the bottom; undefined leaves it out.
function mustCard(id, star, sub, big, figures, extra, sellWorld) {
  const it = item(id);
  const card = h('div', { class: 'sug-card must-card' + (star ? ' starred' : ''), title: uiText("Son 1 haftalık grafiği göster"), onclick: () => showTradeHistory({ id, it }) },
    star ? h('div', { class: 'must-star', text: '★' }) : null,
    h('div', { class: 'card-head' }, iconEl(it, 'lg'),
      h('div', { class: 'li-main' }, h('div', { class: `card-name cell-item grade-${it.grade || ''}`, text: marketName(id) }), h('div', { class: 'card-sub', text: sub }))),
    big,
    h('div', { class: 'card-prices' }, figures.flatMap(([k, v]) => [h('span', { class: 'k', text: k }), h('span', { class: 'v', text: v })])),
    extra || null);
  if (sellWorld !== undefined) card.append(sellTimeLine(id, !!sellWorld));
  return card;
}

// ---------- Estimated time to sell ----------
// Loaded when the card scrolls into view, three items at a time, from the same 7 day history as the chart.
const sellTimeQueue = [];
let sellTimeBusy = 0;
function sellTimePump() {
  while (sellTimeBusy < 3 && sellTimeQueue.length) {
    const job = sellTimeQueue.shift();
    sellTimeBusy++;
    job().catch(() => {}).finally(() => { sellTimeBusy--; sellTimePump(); });
  }
}
function sellTimeText(s) {
  if (!s) return uiText("⏱ Satış süresi: veri yetersiz");
  if (s.wait == null) return uiText("⏱ Tahmini satış: 1 haftadan uzun");
  if (s.wait < 1) return uiText("⏱ Tahmini satış: 1 saatten kısa");
  if (s.wait < 23.5) return fill("⏱ Tahmini satış: ~{n} saat", { n: Math.round(s.wait) });
  if (s.wait <= 168) return fill("⏱ Tahmini satış: ~{n} gün", { n: Math.round(s.wait / 24) });
  return uiText("⏱ Tahmini satış: 1 haftadan uzun");
}
function sellTimeTitle(s, world) {
  const market = world ? 'World' : 'Local';
  if (!s) return fill("{market} pazarında son 7 günün ilan sayısı kayıtlı değil, tahmin yapılamıyor.", { market });
  return fill("Tahmin: son {hours} saatte {market} pazarında {gone} ilan eksildi (satılan, iptal edilen veya süresi dolan). En ucuz fiyattan koyduğun 1 adet sıradaki alıcıya kalır diye hesaplanır. Oyun satışları yayınlamaz; iptaller yüzünden gerçek süre daha uzun olabilir.", { hours: s.hours, market, gone: s.gone });
}
function sellTimeLine(id, world) {
  const el = h('div', { class: 'sell-time pending', text: uiText("⏱ Satış süresi hesaplanıyor…") });
  if (!useQuest()) { el.textContent = uiText("⏱ Satış süresi: otomatik fiyatlar kapalı"); el.classList.remove('pending'); return el; }
  const run = () => sellTimeQueue.push(async () => {
    if (!el.isConnected) return;
    const points = await loadHistory(id, world, '7d').catch(() => null);
    const s = points ? Planner.sellSpeed(points) : null;
    el.classList.remove('pending');
    el.classList.toggle('none', !s);
    el.textContent = sellTimeText(s);
    el.title = sellTimeTitle(s, world);
  }) && sellTimePump();
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { io.disconnect(); run(); } });
    io.observe(el);
  } else run();
  return el;
}

// ---------- Opportunity notifications ----------
// After each automatic refresh: a Windows notification for items that newly became starred in MustBuy,
// MustCraft or MustTrade with at least the chosen percentage (settings.oppMinPct; MustBuy: below its weekly
// price, MustCraft and MustTrade: profit over cost). An item that drops out and comes back is told again.
const OPP_MIN_DEFAULT = 30;
function opportunityMin() { return Math.max(1, Number(state.store?.settings?.oppMinPct) || OPP_MIN_DEFAULT); }
function opportunityRows(min = opportunityMin()) {
  const out = [];
  const odyle = odyleMorphTargets();
  const buyGear = localStorage.getItem('mustBuyGear') === '1', craftGear = localStorage.getItem('mustCraftGear') === '1';
  for (const r of mustBuyRows()) {
    const pct = (1 - r.ratio) * 100;
    if (r.ratio > MUST_BUY_RATIO || pct < min || odyle.has(String(r.id)) || (!buyGear && equipmentGroup(item(r.id)))) continue;
    out.push({ kind: 'MustBuy', id: String(r.id), pct, line: fill("haftalık fiyatının %{p} altında", { p: pct.toFixed(0) }) });
  }
  for (const r of mustCraftRows()) {
    const pct = r.margin == null ? null : r.margin * 100;
    if (pct == null || r.margin < MUST_CRAFT_MARGIN || pct < min || (!craftGear && equipmentGroup(item(r.id)))) continue;
    out.push({ kind: 'MustCraft', id: r.id, pct, line: fill("+{profit} kâr (%{p})", { profit: fmt(Math.round(r.profit)), p: pct.toFixed(0) }) });
  }
  for (const r of (typeof tradeSuggestions === 'function' ? tradeSuggestions(Infinity) : [])) {
    if (!(r.percent >= 20) || r.percent < min) continue;
    out.push({ kind: 'MustTrade', id: String(r.id), pct: r.percent, line: fill("+{profit} kâr (%{p})", { profit: fmt(Math.round(r.profit)), p: r.percent.toFixed(0) }) });
  }
  return out.sort((a, b) => b.pct - a.pct);
}
function checkOpportunities() {
  if (!useQuest() || !savedMarket() || state.store.settings.oppNotify === false) return [];
  const key = 'oppSeen:' + serverKey();
  const rows = opportunityRows();
  const now = rows.map(r => r.kind + ':' + r.id);
  const before = localStorage.getItem(key);
  localStorage.setItem(key, JSON.stringify(now));
  if (before == null) return []; // first check on this server: remember, don't flood
  let seen;
  try { seen = new Set(JSON.parse(before)); } catch { seen = new Set(); }
  const fresh = rows.filter(r => !seen.has(r.kind + ':' + r.id));
  if (!fresh.length) return [];
  const [top] = fresh;
  const title = fresh.length === 1 ? fill("⭐ Yeni {kind}: {name}", { kind: top.kind, name: marketName(top.id) })
    : fill("⭐ {n} yeni fırsat", { n: fresh.length });
  const body = fresh.length === 1 ? top.line
    : fresh.slice(0, 3).map(r => `${marketName(r.id)} (${r.kind} %${r.pct.toFixed(0)})`).join(', ') + (fresh.length > 3 ? fill(" ve {n} tane daha", { n: fresh.length - 3 }) : '');
  window.api.notify(title, body, top.kind).catch(() => {});
  return fresh;
}
function mustFill(grid, cards, total, limit, emptyText, more) {
  if (!cards.length) cards.push(h('div', { class: 'muted must-empty', text: emptyText }));
  if (total > limit) cards.push(h('button', { class: 'btn must-more', text: fill("+{n} item daha göster", { n: total - limit }), onclick: more }));
  grid.replaceChildren(...cards);
}

// ---------- MustBuy ----------
// Every item with a 7 day median (the weekly price), on the market where it is cheapest compared to its weekly price.
// A star marks items at least 10% below their weekly price.
const MUST_BUY_RATIO = 0.9;
function mustBuyRows() {
  const rows = [];
  for (const [id, m] of Object.entries(savedMarket()?.prices || {})) {
    const options = [];
    if (m.price > 0 && m.median7d > 0) options.push({ market: 'server', price: m.price, weekly: m.median7d, listings: m.listings });
    if (m.worldPrice > 0 && m.worldMedian7d > 0) options.push({ market: 'world', price: m.worldPrice, weekly: m.worldMedian7d, listings: m.worldListings });
    if (!options.length) continue;
    const best = options.reduce((a, b) => b.price / b.weekly < a.price / a.weekly ? b : a);
    rows.push({ id, ...best, ratio: best.price / best.weekly });
  }
  return rows.sort((a, b) => a.ratio - b.ratio || a.price - b.price);
}
async function openMustBuy() {
  const status = h('p', { class: 'muted small', text: uiText("Hesaplanıyor…") });
  const search = h('input', { type: 'search', placeholder: uiText("Item ara") });
  const starOnly = h('input', { type: 'checkbox' });
  // Equipment (weapons, armor, guards, accessories) is hidden unless this is ticked; skins, wings,
  // potions, scrolls and materials always show. The choice is remembered.
  const gearBox = h('input', { type: 'checkbox' });
  gearBox.checked = localStorage.getItem('mustBuyGear') === '1';
  const tbody = h('div', { class: 'suggest-grid must-grid must-buy-grid' });
  modal('⭐ MustBuy', h('div', { class: 'must-buy' },
    h('div', { class: 'row' }, search, h('label', { class: 'row' }, starOnly, h('span', { text: uiText("Sadece yıldızlılar") })),
      h('label', { class: 'row', title: uiText("Silah, zırh, guard ve aksesuarları listede göster") }, gearBox, h('span', { text: uiText("Ekipmanı göster") }))),
    status, tbody), [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  $('#modalRoot .modal').classList.add('wide');
  try { await Promise.all([ensureFreshPrices(), loadCatalog()]); }
  catch (e) { toast(uiText("Fiyatlar güncellenemedi. ") + errText(e), true); }
  if (!tbody.isConnected) return;
  // Items any Odyle tier can be morphed into (directly or through a chain) are left out: they come from Odyle.
  const fromOdyle = odyleMorphTargets();
  const every = mustBuyRows().filter(r => !fromOdyle.has(String(r.id)));
  let all = every;
  const applyGear = () => { all = gearBox.checked ? every : every.filter(r => !equipmentGroup(item(r.id))); };
  applyGear();
  let limit = 200;
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const found = all.filter(r => (!starOnly.checked || r.ratio <= MUST_BUY_RATIO) && (!q || marketName(r.id).toLowerCase().includes(q)));
    const stars = all.filter(r => r.ratio <= MUST_BUY_RATIO).length;
    const saved = savedMarket();
    status.textContent = fill("{count} item · {stars} tanesi haftalık fiyatının %10 veya daha fazla altında · fiyatlar {time}", {
      count: all.length.toLocaleString(uiText("tr-TR")), stars: stars.toLocaleString(uiText("tr-TR")),
      time: saved ? new Date(saved.at).toLocaleTimeString(uiText("tr-TR"), { hour: '2-digit', minute: '2-digit' }) : '–' });
    const rows = found.slice(0, limit).map(r => {
      const diff = (r.ratio - 1) * 100;
      return mustCard(r.id, r.ratio <= MUST_BUY_RATIO, r.market === 'world' ? 'World' : 'Local',
        h('div', { class: 'sug-profit must-big ' + (diff < 0 ? 'pos' : diff > 0 ? 'neg' : ''), text: (diff > 0 ? '+' : '') + uiPercent(diff.toFixed(0)) }),
        [[uiText("Şu anki fiyat"), fmt(r.price)], [uiText("Haftalık fiyat"), fmt(r.weekly)]], null, r.market === 'world');
    });
    mustFill(tbody, rows, found.length, limit, all.length ? uiText("Eşleşen ürün yok.") : uiText("Haftalık fiyatı olan item yok. Önce Refresh'e bas."), () => { limit += 300; draw(); });
  };
  search.addEventListener('input', () => { limit = 200; draw(); });
  starOnly.addEventListener('change', () => { limit = 200; draw(); });
  gearBox.addEventListener('change', () => { localStorage.setItem('mustBuyGear', gearBox.checked ? '1' : '0'); applyGear(); limit = 200; draw(); });
  draw();
}

// ---------- MustCraft ----------
// Every craft that makes a profit when sold (after tax), most profitable first. Same figures as the profit
// ranking: cheapest way to get the materials, failures included for gear. A star marks a profit of at least
// 20% of the cost. Spiky sale prices and possible RMT listings are left out, like the suggestions.
const MUST_CRAFT_MARGIN = 0.2;
function mustCraftRows() {
  const byItem = new Map();
  for (const r of computeProfitRows()) {
    const useBest = r.profitBest != null && (r.profit == null || r.profitBest > r.profit);
    const profit = useBest ? r.profitBest : r.profit, cost = useBest ? r.unitBest : r.unitBuy;
    if (profit == null || profit <= 0 || r.sell == null || sellSpike(r) || r.rmt) continue;
    const row = { id: String(r.id), r, profit, cost, margin: cost > 0 ? profit / cost : null };
    if (!byItem.has(row.id) || byItem.get(row.id).profit < profit) byItem.set(row.id, row);
  }
  return [...byItem.values()].sort((a, b) => b.profit - a.profit);
}
async function openMustCraft() {
  const status = h('p', { class: 'muted small', text: uiText("Hesaplanıyor…") });
  const search = h('input', { type: 'search', placeholder: uiText("Item ara") });
  const starOnly = h('input', { type: 'checkbox' });
  const gearBox = h('input', { type: 'checkbox' });
  gearBox.checked = localStorage.getItem('mustCraftGear') === '1';
  const tbody = h('div', { class: 'suggest-grid must-grid must-craft-grid' });
  modal('⭐ MustCraft', h('div', { class: 'must-buy' },
    h('div', { class: 'row' }, search, h('label', { class: 'row' }, starOnly, h('span', { text: uiText("Sadece yıldızlılar") })),
      h('label', { class: 'row', title: uiText("Silah, zırh, guard ve aksesuarları listede göster") }, gearBox, h('span', { text: uiText("Ekipmanı göster") }))),
    status, tbody), [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  $('#modalRoot .modal').classList.add('wide');
  try { await Promise.all([ensureFreshPrices(), loadCatalog()]); }
  catch (e) { toast(uiText("Fiyatlar güncellenemedi. ") + errText(e), true); }
  if (!tbody.isConnected) return;
  const every = mustCraftRows();
  let all = every;
  const applyGear = () => { all = gearBox.checked ? every : every.filter(r => !equipmentGroup(item(r.id))); };
  applyGear();
  let limit = 200;
  const starred = r => r.margin != null && r.margin >= MUST_CRAFT_MARGIN;
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const found = all.filter(r => (!starOnly.checked || starred(r)) && (!q || marketName(r.id).toLowerCase().includes(q)));
    const saved = savedMarket();
    status.textContent = fill("{count} kârlı craft · {stars} tanesi maliyetinin %20 veya daha fazlası kadar kâr ediyor · fiyatlar {time}", {
      count: all.length.toLocaleString(uiText("tr-TR")), stars: all.filter(starred).length.toLocaleString(uiText("tr-TR")),
      time: saved ? new Date(saved.at).toLocaleTimeString(uiText("tr-TR"), { hour: '2-digit', minute: '2-digit' }) : '–' });
    const rows = found.slice(0, limit).map(r => mustCard(r.id, starred(r), fill("Satış · {market}", { market: r.r.sellWhere === 'world' ? 'World' : 'Local' }),
      h('div', { class: 'must-big-row' }, h('span', { class: 'sug-profit must-big pos', text: '+' + fmt(Math.round(r.profit)) }),
        h('span', { class: 'sug-pct', text: r.margin != null ? uiPercent((r.margin * 100).toFixed(0)) : '' })),
      [[uiText("Maliyet"), fmt(Math.round(r.cost))], [uiText("Vergi sonrası"), fmt(Math.round(r.r.net))]],
      h('button', { class: 'btn small must-tree', text: uiText("Ağaç"), title: uiText("Craft ağacını aç"), onclick: e => { e.stopPropagation(); closeModal(); openItem(r.id); } }), r.r.sellWhere === 'world'));
    mustFill(tbody, rows, found.length, limit, all.length ? uiText("Eşleşen ürün yok.") : uiText("Şu an kârlı bir craft yok. Önce Refresh'e bas."), () => { limit += 300; draw(); });
  };
  search.addEventListener('input', () => { limit = 200; draw(); });
  starOnly.addEventListener('change', () => { limit = 200; draw(); });
  gearBox.addEventListener('change', () => { localStorage.setItem('mustCraftGear', gearBox.checked ? '1' : '0'); applyGear(); limit = 200; draw(); });
  draw();
}

// ---------- Main Stats guide ----------
// What each stat on the in-game Main Stats screen gives. Every point adds 0.1% to each effect (about 1% per 10 points).
// Sources: aion2data.com/stats (game version 2026.11.11) and lum.gg/aion-2/guides/stats-explained.
const MAIN_STATS = [
  ['Might', 'Saldırı (Attack) +%0,1'],
  ['Dexterity', 'Kaçınma (Evasion) +%0,1 · Blok (Block) +%0,1 · Kritik direnci (Critical Hit Resist) +%0,1'],
  ['Precision', 'İsabet (Accuracy) +%0,1 · Kritik vuruş (Critical Hit) +%0,1'],
  ['Willpower', 'Durum etkisi direnci (Status Effect Resist) +%0,1'],
  ['Intelligence', 'Durum etkisi şansı (Status Effect Chance) +%0,1'],
  ['Constitution', 'Can (HP) +%0,1']
];
const DEITY_STATS = [
  ['Justice', 'Nezekan', 'Savunma (Defense) +%0,1 · Perfect şansı +%0,1'],
  ['Freedom', 'Vaizel', 'İsabet (Accuracy) +%0,1 · Kaçınma (Evasion) +%0,1'],
  ['Illusion', 'Kaisinel', 'Bekleme süresi (Cooldown) −%0,1 · Endurance delme (Endurance Penetration) +%0,1'],
  ['Life', 'Yustiel', 'Can (HP) +%0,1 · Yenilenme (Regeneration) şansı +%0,1'],
  ['Time', 'Siel', 'Savaş hızı (Combat Speed) +%0,1 · Double direnci (Double Resist) +%0,1'],
  ['Space', 'Israphel', 'Hareket hızı (Move Speed) +%0,1 · Blok (Block) +%0,1'],
  ['Destiny', 'Marchutan', 'MP +%0,1 · Endurance şansı +%0,1'],
  ['Wisdom', 'Lumiel', 'MP maliyeti (MP Cost) −%0,1 · Double şansı +%0,1'],
  ['Death', 'Triniel', 'Kritik vuruş (Critical Hit) +%0,1 · Yenilenme delme (Regeneration Penetration) +%0,1'],
  ['Destruction', 'Zikel', 'Saldırı (Attack) +%0,1 · Perfect direnci (Perfect Resist) +%0,1']
];
function statsText(text) {
  if (uiLanguage !== 'en') return text;
  // English UI: keep the in-game English name in brackets, decimal point instead of comma
  return text.replace(/[^·]*?\(([^)]+)\)/g, (m, en) => ' ' + en).replace(/%0,1/g, '0.1%').replace(/ şansı/g, ' Chance').replace(/ direnci/g, ' Resist').replace(/^\s+/, '').replace(/·\s+/g, '· ');
}
function setStatsPanel(open) {
  const panel = $('#statsPanel'), btn = $('#statsBtn');
  if (open) {
    const table = (head, rows) => h('table', { class: 'stats-table' },
      h('thead', {}, h('tr', {}, head.map(t => h('th', { text: t })))),
      h('tbody', {}, rows.map(r => h('tr', {}, r.map((v, i) => h('td', { class: i === r.length - 1 ? 'eff' : 'name', text: i === r.length - 1 ? statsText(v) : v }))))));
    panel.replaceChildren(
      h('header', {}, h('strong', { id: 'statsTitle', text: uiText("Main Stats · ne verir?") }),
        h('button', { class: 'btn ghost small', 'aria-label': uiText("Kapat"), text: '×', onclick: () => setStatsPanel(false) })),
      h('h4', { text: uiText("Ana statlar (ortadaki 6)") }),
      table([uiText("Stat"), uiText("Her puan")], MAIN_STATS),
      h('h4', { text: uiText("Tanrı statları (dış halka)") }),
      table([uiText("Stat"), uiText("Tanrı"), uiText("Her puan")], DEITY_STATS),
      h('p', { class: 'small muted', text: uiText("Her puan listelenen her etkiye %0,1 ekler (10 puan ≈ %1). Kaynak: aion2data.com ve lum.gg. Oyun güncellenince değerler değişebilir.") }));
    const r = btn.getBoundingClientRect();
    panel.hidden = false;
    panel.style.top = (r.bottom + 6) + 'px';
    panel.style.left = Math.max(8, Math.min(r.left, innerWidth - panel.offsetWidth - 8)) + 'px';
  } else panel.hidden = true;
  btn.setAttribute('aria-expanded', String(open));
  btn.classList.toggle('active', open);
}
$('#statsBtn').addEventListener('click', () => setStatsPanel($('#statsPanel').hidden));
document.addEventListener('mousedown', e => { if (!$('#statsPanel').hidden && !e.target.closest('#statsPanel, #statsBtn')) setStatsPanel(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#statsPanel').hidden) setStatsPanel(false); });

function odyleMorphTargets() {
  const routes = [...state.morphs.values()].flat();
  const reach = new Set(ODYLE_TIERS);
  for (let grew = true; grew;) {
    grew = false;
    for (const r of routes) {
      const from = String(r.input), to = String(r.output);
      if (reach.has(from) && !reach.has(to)) { reach.add(to); grew = true; }
    }
  }
  ODYLE_TIERS.forEach(id => reach.delete(id));
  return reach;
}

// ---------- Odyle advice ----------
const ODYLE_TIERS = ['610610013', '610610014', '610610015', '610610016'];
function openOdyle() {
  const routes = [...state.morphs.values()].flat();
  const plan = Planner.odylePlan(ODYLE_TIERS, routes, id => ({ server: snapshotPrice(id, 'server'), world: snapshotPrice(id, 'world') }));
  const where = m => m === 'world' ? 'World' : 'Local';
  const money = (v, sign) => v == null ? '–' : (sign && v > 0 ? '+' : '') + fmt(Math.round(v));
  const cls = v => v == null ? '' : v >= 0 ? 'pos' : 'neg';
  const link = (id, route) => h('button', { class: 'recipeLink cell-item', onclick: () => { closeModal(); openItem(id); } },
    iconEl(item(id), 'sm'),
    h('span', {}, marketName(id), route && h('span', { class: 'muted small', style: 'display:block',
      text: route.inputQty + ' → ' + route.outputQty + (route.level ? ' · ' + fill("Seviye {n}", { n: route.level }) : '') })));
  const sections = plan.map(tier => {
    const rows = tier.rows.map(r => h('tr', { class: r.bound ? 'bound' : '' },
      h('td', {}, link(r.output, r.route)),
      h('td', { class: 'num', text: money(r.cost) }),
      h('td', { class: 'num' }, money(r.value), r.valueMarket ? h('div', { class: 'muted small', text: where(r.valueMarket) }) : null),
      h('td', { class: 'num ' + cls(r.saving), text: money(r.saving, true) }),
      h('td', { class: 'num' }, money(r.sellNet), r.sellMarket ? h('div', { class: 'muted small', text: where(r.sellMarket) }) : null),
      h('td', { class: 'num ' + (r.bound ? 'muted' : cls(r.profit)) }, money(r.profit, true),
        r.bound ? h('div', { class: 'small', text: uiText("bağlı, satılamaz") }) : null)));
    return h('section', { class: 'odyle-tier' },
      h('div', { class: 'odyle-head' },
        h('h3', {}, link(tier.id)),
        h('span', { class: 'odyle-buy', text: tier.buy ? fill("Alış {price} · {market}", { price: fmt(tier.buy.price), market: where(tier.buy.market) }) : uiText("Markette ilan yok") })),
      rows.length ? h('table', { class: 'shop-table odyle-table' },
        h('thead', {}, h('tr', {}, [uiText("Ne yapılır"), uiText("Odyle maliyeti"), uiText("Markette değeri"), uiText("Almaktan kâr"), uiText("Satış (vergi sonrası)"), uiText("Satarsan kâr/zarar")].map(t => h('th', { text: t })))),
        h('tbody', {}, rows)) : h('p', { class: 'muted', text: uiText("Bu Odyle ile yapılan bir şey bilinmiyor.") }));
  });
  modal(uiText("Odyle önerileri"), h('div', { class: 'odyle-advice' },
    h('p', { class: 'muted small', text: uiText("Her Odyle türü en ucuz markette alınır, morph ile malzemeye çevrilir. \"Almaktan kâr\": o malzemeyi marketten almak yerine Odyle ile yapınca ne kadar kazanırsın. \"Satarsan\": yapılanı en iyi markette satınca (Local %10, World %20 vergi) kâr/zarar. Odyle ile yapılanlar oyunda bağlı (bound) olduğu için satılamaz, sadece craftta kullanılır; satış sütunu bu yüzden sadece bilgi içindir.") }),
    sections), [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  $('#modalRoot .modal').classList.add('odyle-modal');
}
$('#watchAdd').addEventListener('click', () => { setWatchPanel(false); openWatchPicker(); });
$('#watchShow').addEventListener('click', (e) => { e.stopPropagation(); setWatchPanel($('#watchPanel').hidden); });
document.addEventListener('mousedown', (e) => { if (!$('#watchPanel').hidden && !e.target.closest('#watchPanel, #watchShow')) setWatchPanel(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#watchPanel').hidden) setWatchPanel(false); });

