const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  onUpdate: callback => ipcRenderer.on('update:progress', (_, data) => callback(data)),
  questBakarma: () => ipcRenderer.invoke('quest:bakarma'),
  tradeCatalog: () => ipcRenderer.invoke('trade:catalog'),
  morphRoutes: () => ipcRenderer.invoke('morph:routes'),
  getStore: () => ipcRenderer.invoke('store:get'),
  patchStore: (patch) => ipcRenderer.invoke('store:patch', patch),
  searchItems: (args) => ipcRenderer.invoke('items:search', args),
  listServers: (region) => ipcRenderer.invoke('servers:list', region),
  listCategories: () => ipcRenderer.invoke('categories:list'),
  syncAllItems: () => ipcRenderer.invoke('items:syncAll'),
  onSyncProgress: (cb) => { ipcRenderer.removeAllListeners('items:syncProgress'); ipcRenderer.on('items:syncProgress', (_e, p) => cb(p)); },
  questMarkets: source => ipcRenderer.invoke('price:questMarkets',source),
  itemRange: (id, world) => ipcRenderer.invoke('price:itemRange', id, world),
  priceRanges: () => ipcRenderer.invoke('price:ranges'),
  priceHistory: (id, world, range) => ipcRenderer.invoke('price:history', id, world, range),
  notify: (title, body, action) => ipcRenderer.invoke('notify:show', title, body, action),
  onNotifyClick: cb => { ipcRenderer.removeAllListeners('notify:click'); ipcRenderer.on('notify:click', (_e, action) => cb(action)); },
  setOverlay: (on, data) => ipcRenderer.invoke('overlay:set', on, data),
  setTrayLanguage: lang => ipcRenderer.invoke('tray:language', lang),

  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),
  openExternal: (url) => ipcRenderer.invoke('open:external', url)
});

