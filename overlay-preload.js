const { contextBridge, ipcRenderer } = require('electron');

// The overlay only receives the selected items from the main window. It never touches the game.
contextBridge.exposeInMainWorld('overlay', {
  onData: callback => ipcRenderer.on('overlay:data', (_, data) => callback(data))
});
