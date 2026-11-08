const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("radioDesktop", {
  getFavourites: () => ipcRenderer.invoke("favourites:get"),
  setFavourites: (slugs) => ipcRenderer.invoke("favourites:set", slugs),
  getTvFavourites: () => ipcRenderer.invoke("tv-favourites:get"),
  setTvFavourites: (slugs) => ipcRenderer.invoke("tv-favourites:set", slugs),
  airplay: {
    isAvailable: () => ipcRenderer.invoke("airplay:available"),
    getDevices: () => ipcRenderer.invoke("airplay:devices"),
    scan: () => ipcRenderer.invoke("airplay:scan"),
    play: (opts) => ipcRenderer.invoke("airplay:play", opts),
    stop: () => ipcRenderer.invoke("airplay:stop"),
    setVolume: (value) => ipcRenderer.invoke("airplay:volume", value),
    onEvent: (callback) => {
      const listener = (_event, msg) => {
        try {
          callback(msg);
        } catch {
          /* ignore */
        }
      };
      ipcRenderer.on("airplay:event", listener);
      return () => {
        ipcRenderer.removeListener("airplay:event", listener);
      };
    },
  },
  onEpgUpdated: (callback) => {
    const listener = () => {
      try {
        callback();
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on("epg:updated", listener);
    return () => {
      ipcRenderer.removeListener("epg:updated", listener);
    };
  },
});
