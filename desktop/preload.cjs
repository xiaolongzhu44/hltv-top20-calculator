const { contextBridge, ipcRenderer } = require('electron');

const APP_VERSION = '1.1.0';

contextBridge.exposeInMainWorld('hltvDesktop', {
  isDesktop: true,
  version: APP_VERSION,
  openHltvCapture: (opts = {}) => ipcRenderer.invoke('hltv:open-capture', opts),
  onHltvCaptured: (cb) => {
    if (typeof cb !== 'function') {
      return () => {};
    }
    const listener = (_event, payload) => {
      try {
        cb(payload);
      } catch (err) {
        console.error('[preload] onHltvCaptured callback error:', err);
      }
    };
    ipcRenderer.on('hltv-captured', listener);
    return () => {
      ipcRenderer.removeListener('hltv-captured', listener);
    };
  },
});

contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  version: APP_VERSION,
  platform: process.platform,
});
