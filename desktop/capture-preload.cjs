const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('captureToolbar', {
  getState: () => ipcRenderer.invoke('hltv-capture:get-state'),
  navigatePreset: (split) => ipcRenderer.invoke('hltv-capture:navigate-preset', split),
  setSplit: (split) => ipcRenderer.invoke('hltv-capture:set-split', split),
  setOnlyUpdateExisting: (enabled) =>
    ipcRenderer.invoke('hltv-capture:set-only-existing', Boolean(enabled)),
  reload: () => ipcRenderer.invoke('hltv-capture:reload'),
  goBack: () => ipcRenderer.invoke('hltv-capture:back'),
  extractCurrentPage: () => ipcRenderer.invoke('hltv-capture:extract'),
  onStateUpdate: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, state) => cb(state);
    ipcRenderer.on('hltv-capture:state', listener);
    return () => ipcRenderer.removeListener('hltv-capture:state', listener);
  },
});
