// Aion2 Craft Market - Electron main process
const { app, BrowserWindow, ipcMain, dialog, shell, Notification, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const UA = 'Aion2CraftMarket/0.1 (desktop app)';
const OFFICIAL_SEARCH = 'https://api-goats.plaync.com/aion2/v2.0/dict/search/item';
const OFFICIAL_SERVERS = 'https://aion2.plaync.com/en-us/api/gameinfo/servers';
const OFFICIAL_CATEGORIES = ['Usable_001','Misc_001','Equip_Weapon','Equip_Armor','Equip_Accessory','Usable_Skin','Housing'];
const SETTINGS_VERSION = 5;

// Fallback if the official server list cannot be reached.
const FALLBACK_SERVERS = [
  [1101, 'Siel', 1], [1102, 'Nezekan', 1], [1103, 'Vaizel', 1], [1104, 'Kaisinel', 1], [1105, 'Yustiel', 1],
  [1106, 'Ariel', 1], [1107, 'Fregion', 1], [1108, 'Meslamtaeda', 1], [1109, 'Hithanya', 1],
  [2101, 'Israphel', 2], [2102, 'Zikel', 2], [2103, 'Triniel', 2], [2104, 'Lumiel', 2], [2105, 'Marchutan', 2],
  [2106, 'Azphel', 2], [2107, 'Ereshkigal', 2], [2108, 'Beritra', 2], [2109, 'Nemon', 2]
].map(([serverId, serverName, raceId]) => ({ serverId, serverName, raceId }));

// ---------- local store ----------
const DEFAULT_STORE = {
  version: 1,
  settings: {
    locale: 'en-US',
    region: 'EU',
    serverId: 1316, // EU Bakarma (Elyos)
    priceSource: 'questlog',
    priceCacheMinutes: 10,
    autoRefresh: true, // refresh prices every 5 minutes and show suggestions

    salesTaxPct: 10,
    worldTaxPct: 20
  },
  items: {},        // id -> { id, name, image, grade, category, tradable }
  recipes: {},      // itemId -> [ { id, type, name, outputQty, fee, ingredients:[{itemId, qty}] } ]
  sources: {},      // itemId -> [ "Drop: ...", "NPC: ..." ]
  manualPrices: {}, // serverKey -> { itemId: price }
  manualWorldPrices: {}, // serverKey -> { itemId: World Market price }
  favorites: []
};

function storePath() { return path.join(app.getPath('userData'), 'aion2-data.json'); }

function loadStore() {
  let st;
  try {
    const raw = JSON.parse(fs.readFileSync(storePath(), 'utf8'));
    st = { ...DEFAULT_STORE, ...raw, settings: { ...DEFAULT_STORE.settings, ...(raw.settings || {}) } };
  } catch {
    st = JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
  if ((st.settingsVersion || 1) < 2) {
    // v0.1 used NA server ids for every region; move to EU Bakarma (Elyos)
    st.settings.region = 'EU'; st.settings.serverId = 1316;
  }
  if ((st.settingsVersion || 1) < 3 && Number(st.settings.salesTaxPct) === 15) {
    // server market tax is 10% (World Market 20%)
    st.settings.salesTaxPct = 10;
  }
  if (st.settings.priceSource !== 'manual') st.settings.priceSource = 'questlog';
  if ((st.settingsVersion || 1) < 5 && st.settings.exchangeCacheMinutes)
    st.settings.priceCacheMinutes = st.settings.exchangeCacheMinutes;
  st.settingsVersion = SETTINGS_VERSION;
  return st;
}

// Bundled recipe/source data (generated from aion2hub.com pages of the Global client).
function applySeed(st) {
  let seed;
  try { seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'seed.json'), 'utf8')); }
  catch { return false; }
  if (st.seedVersion === seed.version) return false;
  for (const [id, it] of Object.entries(seed.items || {})) {
    const cur = st.items[id] || {};
    st.items[id] = { id: Number(id), ...it, ...cur, name: cur.name || it.name, grade: cur.grade || it.grade };
  }
  for (const [id, list] of Object.entries(seed.recipes || {})) {
    const mine = (st.recipes[id] || []).filter(r => r.origin !== 'aion2hub');
    st.recipes[id] = [...list.map(r => ({ ...r, origin: 'aion2hub' })), ...mine];
  }
  for (const [id, list] of Object.entries(seed.sources || {})) {
    const mine = (st.sources[id] || []).filter(x => x.origin !== 'aion2hub');
    st.sources[id] = [...list.map(x => ({ ...x, origin: 'aion2hub' })), ...mine];
  }
  st.seedVersion = seed.version;
  st.seedInfo = { version: seed.version, generatedAt: seed.generatedAt, source: seed.source, recipeItems: Object.keys(seed.recipes || {}).length };
  return true;
}

let store;
function saveStore() {
  const tmp = storePath() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, storePath());
}

// ---------- http ----------
async function getJson(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} - ${url}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

// ---------- official item dictionary ----------
async function searchItems({ keyword, page = 1, size = 30 }) {
  const qs = new URLSearchParams({ searchKeyword: keyword || '', page: String(page), size: String(size), locale: store.settings.locale });
  const data = await getJson(`${OFFICIAL_SEARCH}?${qs}`);
  const items = (data.contents || []).map(c => ({
    id: c.id, name: c.name, image: c.image, grade: c.grade,
    category: c.categoryName, tradable: !!c.tradable,
    description: (c.description || '').replace(/<[^>]*>/g, '')
  }));
  // keep metadata so the tree works offline
  for (const it of items) store.items[it.id] = { ...(store.items[it.id] || {}), ...it };
  saveStore();
  return { items, pagination: data.pagination || null };
}

const serverCache = new Map();
async function getServers(region) {
  region = String(region || store.settings.region || 'EU').toLowerCase();
  if (serverCache.has(region)) return serverCache.get(region);
  try {
    const d = await getJson(`${OFFICIAL_SERVERS}?region=${encodeURIComponent(region)}&lang=en`);
    if (Array.isArray(d.serverList) && d.serverList.length) { serverCache.set(region, d.serverList); return d.serverList; }
  } catch (e) { console.warn('server list:', e.message); }
  if (region === 'eu') return [{ serverId: 1316, serverName: 'Bakarma', raceId: 1 }];
  return FALLBACK_SERVERS;
}

const FALLBACK_CATEGORIES = [
  { id: 'Equip_Weapon', name: 'Weapons', child: [] }, { id: 'Equip_Armor', name: 'Armor', child: [] },
  { id: 'Equip_Accessory', name: 'Accessories', child: [] }, { id: 'Usable_001', name: 'Consumables', child: [] },
  { id: 'Usable_Skin', name: 'Skins', child: [] }, { id: 'Housing', name: 'Estate', child: [] }, { id: 'Misc_001', name: 'Miscellaneous', child: [] }
];
let categoryCache = null;
async function getCategories() {
  if (categoryCache) return categoryCache;
  try {
    const d = await getJson(`https://api-goats.plaync.com/aion2/v2.0/game/item/category?locale=${encodeURIComponent(store.settings.locale)}`);
    if (Array.isArray(d) && d.length) { categoryCache = d; store.categories = d; saveStore(); return d; }
  } catch (e) { console.warn('categories:', e.message); }
  return store.categories || FALLBACK_CATEGORIES;
}

// Download the whole official item dictionary (names, icons, grades) into the local store.
let syncRunning = false;
async function syncAllItems(sender) {
  if (syncRunning) return { ok: false, error: 'Zaten çalışıyor' };
  syncRunning = true;
  let done = 0, total = 0;
  const send = (extra) => { try { sender.send('items:syncProgress', { done, total, ...extra }); } catch {} };
  try {
    const jobs = [];
    for (const c of OFFICIAL_CATEGORIES) {
      const qs = new URLSearchParams({ size: '50', page: '1', locale: store.settings.locale, category1: c });
      const first = await getJson(`${OFFICIAL_SEARCH}?${qs}`);
      total += first.pagination?.total || 0;
      ingest(first.contents || [], c); done += (first.contents || []).length; send({});
      for (let p = 2; p <= (first.pagination?.lastPage || 1); p++) jobs.push([c, p]);
    }
    let i = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const [c, p] = jobs[i++];
        const qs = new URLSearchParams({ size: '50', page: String(p), locale: store.settings.locale, category1: c });
        for (let a = 0; a < 3; a++) {
          try { const d = await getJson(`${OFFICIAL_SEARCH}?${qs}`); ingest(d.contents || [], c); done += (d.contents || []).length; break; }
          catch (e) { if (a === 2) console.warn('sync page failed', c, p, e.message); await new Promise(r => setTimeout(r, 1500)); }
        }
        send({});
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    store.itemsSyncedAt = new Date().toISOString();
    saveStore();
    send({ finished: true });
    return { ok: true, count: Object.keys(store.items).length };
  } catch (e) {
    saveStore();
    send({ finished: true, error: e.message });
    return { ok: false, error: e.message };
  } finally { syncRunning = false; }
}
function ingest(contents, cat1) {
  for (const c of contents) {
    const cur = store.items[c.id] || {};
    store.items[c.id] = { ...cur, id: c.id, cat1: cat1 || cur.cat1, name: c.name, image: c.image, grade: c.grade, category: c.categoryName, tradable: !!c.tradable,
      description: (c.description || '').replace(/<[^>]*>/g, '') || cur.description || '' };
  }
}

let mainWin = null;

// ---------- IPC ----------
function registerIpc() {
  ipcMain.handle('trade:catalog',()=>require('./data/trade-catalog.json'));
  ipcMain.handle('morph:routes',()=>require('./data/morph.json').routes);
  // Prices saved by an older version may list items that have no name yet: look them up before the first render.
  ipcMain.handle('store:get', async () => {
    const ids = Object.values(store.questPrices || {}).flatMap(p => Object.keys(p?.prices || {}));
    await Promise.race([fillMissingNames(ids).catch(e => console.warn('item names:', e.message)), new Promise(r => setTimeout(r, 8000))]);
    return store;
  });
  ipcMain.handle('store:patch', (_e, patch) => {
    // patch: { settings?, items?, recipes?, sources?, manualPrices?, favorites? } - shallow merge per top-level key
    for (const [k, v] of Object.entries(patch || {})) {
      if (k === 'settings') store.settings = { ...store.settings, ...v };
      else store[k] = v;
    }

    saveStore();
    return store;
  });
  ipcMain.handle('items:search', (_e, args) => searchItems(args));
  ipcMain.handle('servers:list', (_e, region) => getServers(region));
  ipcMain.handle('items:syncAll', (e) => syncAllItems(e.sender));
  ipcMain.handle('categories:list', () => getCategories());

  ipcMain.handle('price:questMarkets', (_,source) => {
    if (store.settings.priceSource !== 'questlog') throw Error('Otomatik fiyatlar kapalı');
    return refreshQuestMarkets(source==='exchange'?'exchange':'questlog');
  });
  ipcMain.handle('price:itemRange', (event, itemId, world) => {
    const {priceSource, region, serverId} = store.settings;
    if (event.sender !== mainWin.webContents || priceSource !== 'questlog') throw Error('Market unavailable');
    const marketId = world ? store.questPrices?.[region + '-' + serverId]?.worldId : serverId;
    return require('./market').fetchItemRange(Number(itemId), Number(marketId), getJson);
  });
  ipcMain.handle('price:history', (event, itemId, world, range) => {
    const {priceSource, region, serverId} = store.settings;
    if (event.sender !== mainWin.webContents || priceSource !== 'questlog') throw Error('Market unavailable');
    const marketId = world ? store.questPrices?.[region + '-' + serverId]?.worldId : serverId;
    if (!marketId) throw Error('World Market unknown');
    return require('./market').fetchItemHistory(Number(itemId), Number(marketId), String(range), getJson);
  });
  // Price alerts: a Windows notification, and the taskbar button flashes while the window is in the background.
  ipcMain.handle('notify:show', (event, title, body, action) => {
    if (event.sender !== mainWin.webContents) return false;
    const text = v => String(v ?? '').slice(0, 300);
    if (!mainWin.isFocused()) mainWin.flashFrame(true);
    if (!Notification.isSupported()) return false;
    const n = new Notification({ title: text(title), body: text(body) });
    // clicking brings the window back (also from the tray) and opens the list the notification is about
    n.on('click', () => { showMain(); if (typeof action === 'string' && mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('notify:click', action.slice(0, 40)); });
    n.show();
    return true;
  });
  ipcMain.handle('price:ranges', () => {
    if (store.settings.priceSource !== 'questlog') throw Error('Otomatik fiyatlar kapalı');
    return refreshPriceRanges();
  });

  ipcMain.handle('data:export', async () => {
    const r = await dialog.showSaveDialog({ defaultPath: 'aion2-tarifler.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return false;
    const { items, recipes, sources } = store;
    fs.writeFileSync(r.filePath, JSON.stringify({ format: 'aion2-craft-market', version: 1, items, recipes, sources }, null, 2));
    return r.filePath;
  });
  ipcMain.handle('data:import', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    store.items = { ...store.items, ...(d.items || {}) };
    store.recipes = { ...store.recipes, ...(d.recipes || {}) };
    store.sources = { ...store.sources, ...(d.sources || {}) };
    saveStore();
    return store;
  });
  ipcMain.handle('open:external', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url);
  });
}

// ---------- in-game overlay ----------
// A separate always-on-top window at the bottom right of the screen with the selected items.
// It is click-through and never takes focus. It does not read from or inject into the game.
let overlayWin = null, overlayData = null, overlayOn = false;
const OVERLAY_W = 360, OVERLAY_H = 420, OVERLAY_MARGIN = 16;
function placeOverlay() {
  const area = screen.getPrimaryDisplay().workArea;
  overlayWin.setBounds({ x: area.x + area.width - OVERLAY_W - OVERLAY_MARGIN, y: area.y + area.height - OVERLAY_H - OVERLAY_MARGIN, width: OVERLAY_W, height: OVERLAY_H });
}
function ensureOverlay() {
  if (overlayWin && !overlayWin.isDestroyed()) return overlayWin;
  overlayWin = new BrowserWindow({
    width: OVERLAY_W, height: OVERLAY_H, show: false, frame: false, transparent: true, resizable: false, movable: false,
    focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, fullscreenable: false,
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setIgnoreMouseEvents(true);
  overlayWin.setVisibleOnAllWorkspaces(true);
  placeOverlay();
  overlayWin.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
  overlayWin.webContents.on('did-finish-load', () => { if (overlayData) overlayWin.webContents.send('overlay:data', overlayData); });
  overlayWin.on('closed', () => { overlayWin = null; });
  return overlayWin;
}
// Shown while the app is in the background (for example while playing), hidden while the app has focus.
function syncOverlay() {
  const background = mainWin && !mainWin.isDestroyed() && (!mainWin.isFocused() || !mainWin.isVisible() || mainWin.isMinimized());
  const want = overlayOn && overlayData?.items?.length && background;
  if (!want) { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.hide(); return; }
  const win = ensureOverlay();
  placeOverlay();
  if (!win.isVisible()) win.showInactive();
}
ipcMain.handle('overlay:set', (_e, on, data) => {
  overlayOn = !!on;
  if (data) overlayData = data;
  if (overlayWin && !overlayWin.isDestroyed() && overlayData) overlayWin.webContents.send('overlay:data', overlayData);
  syncOverlay();
  return overlayOn;
});

// ---------- System tray ----------
// The window's X hides the app to the tray (bottom right); the tray icon reopens it, and its menu quits.
let tray = null, quitting = false, trayLang = 'tr';
const TRAY_TEXT = {
  tr: { open: 'Aç', quit: 'Çıkış', hint: 'Uygulama sağ altta çalışmaya devam ediyor. Açmak için simgeye tıkla, kapatmak için sağ tıklayıp Çıkış de.' },
  en: { open: 'Open', quit: 'Quit', hint: 'The app keeps running at the bottom right. Click the icon to open it, right-click it and choose Quit to close it.' }
};
function showMain() {
  if (!mainWin || mainWin.isDestroyed()) { createWindow(); return; }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}
function buildTrayMenu() {
  const t = TRAY_TEXT[trayLang];
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t.open, click: showMain },
    { type: 'separator' },
    { label: t.quit, click: () => { quitting = true; app.quit(); } }
  ]));
}
function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.ico')));
  tray.setToolTip('Aion2 Craft Market');
  tray.on('click', showMain);
  buildTrayMenu();
}
app.on('before-quit', () => { quitting = true; });
ipcMain.handle('tray:language', (_e, lang) => { trayLang = lang === 'en' ? 'en' : 'tr'; if (tray) buildTrayMenu(); });

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 600,
    backgroundColor: '#0f1420',
    title: 'Aion2 Craft Market',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.webContents.once('did-finish-load', () => {
    require('./updater').checkForUpdate(app, win).catch(error => console.warn('Update:', error.message));
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin = win;
  win.on('focus', syncOverlay);
  for (const ev of ['blur', 'minimize', 'restore', 'hide', 'show']) win.on(ev, syncOverlay);
  win.on('close', event => {
    if (quitting || !tray) return;
    event.preventDefault();
    win.hide();
    // explain it once, the first time the window goes to the tray
    if (!store.trayHintShown) {
      store.trayHintShown = true;
      saveStore();
      tray.displayBalloon({ iconType: 'info', title: 'Aion2 Craft Market', content: TRAY_TEXT[trayLang].hint });
    }
  });
  win.on('closed', () => { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy(); });
}

if (app.isPackaged && !app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  store = loadStore();
  applySeed(store);
  saveStore();
  registerIpc();
  createWindow();
  createTray();
  // starting the app again while it sits in the tray brings the window back
  app.on('second-instance', showMain);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

let questPending;
ipcMain.handle('quest:bakarma', e=>{
  if(e.sender!==mainWin.webContents) throw Error('Geçersiz pencere');
  if(!questPending) questPending=require('./questlog').fetchPage(1).finally(()=>{questPending=null});
  return questPending;
});
const pendingMarkets = new Map();
// Listed items that neither the official dictionary nor the trade catalog knows get their name
// and icon from Questlog. Each id is tried once a day.
const nameTried = new Map();
async function fillMissingNames(ids) {
  let catalog; try { catalog = new Set(require('./data/trade-catalog.json').filter(i => i.name).map(i => String(i.id))); } catch { catalog = new Set(); }
  const now = Date.now();
  const missing = ids.map(String).filter(id => !store.items[id]?.name && !catalog.has(id) && !(nameTried.get(id) > now - 864e5));
  if (!missing.length) return 0;
  missing.forEach(id => nameTried.set(id, now));
  const found = await require('./market').fetchItemNames(missing, store.settings.locale, getJson);
  // No icon (e.g. "Artwork: Wrathful Draupnir"): borrow the icon of the base item ("Artwork: Draupnir").
  const byName = new Map(Object.values(store.items).filter(i => i.name && /^https:/.test(i.image || '')).map(i => [i.name, i.image]));
  for (const it of Object.values(found)) if (!it.image) it.image = byName.get(it.name.replace(/\b(Wrathful|Sealed) /, '')) || '';
  for (const [id, it] of Object.entries(found)) store.items[id] = { ...(store.items[id] || {}), ...Object.fromEntries(Object.entries(it).filter(([, v]) => v !== undefined && v !== '')) };
  if (Object.keys(found).length) saveStore();
  return Object.keys(found).length;
}
async function refreshQuestMarkets(source) {
  const settings = {...store.settings};
  const key = settings.region + '-' + settings.serverId;
  if (pendingMarkets.has(key)) {
    const current = pendingMarkets.get(key);
    if(current.source===source) return current;
    throw Error('Fiyatlar zaten güncelleniyor.');
  }
  {
    const task = require('./market').fetchMarkets(settings,getJson,source).then(snapshot => {
      store.questPrices = {...store.questPrices,[key]:snapshot};
      saveStore();
      return fillMissingNames(Object.keys(snapshot.prices)).catch(e => console.warn('item names:', e.message)).then(() => snapshot);
    }).then(snapshot => {
      return {ok:true, listed:Object.keys(snapshot.prices).length, at:snapshot.at};
    }).finally(()=>pendingMarkets.delete(key));
    task.source=source;
    pendingMarkets.set(key,task);
  }
  return pendingMarkets.get(key);
}

// 24 hour low/high of the Local price for every item listed in the current snapshot.
const pendingRanges = new Map();
function refreshPriceRanges() {
  const settings = {...store.settings};
  const key = settings.region + '-' + settings.serverId;
  if (pendingRanges.has(key)) return pendingRanges.get(key);
  const prices = store.questPrices?.[key]?.prices || {};
  const ids = Object.keys(prices).filter(id => prices[id]?.price != null);
  const task = require('./market').fetchRanges(settings, getJson, ids).then(result => {
    store.priceRanges = {...store.priceRanges, [key]: result};
    saveStore();
    return {ok:true, count:Object.keys(result.ranges).length, at:result.at};
  }).finally(() => pendingRanges.delete(key));
  pendingRanges.set(key, task);
  return task;
}
