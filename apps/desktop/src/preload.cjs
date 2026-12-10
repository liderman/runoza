const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "runozaDesktop",
  Object.freeze({
    platform: process.platform,
    status: () => ipcRenderer.invoke("desktop:status"),
    connect: (url) => ipcRenderer.invoke("desktop:connect", url),
    localExtensions: () => ipcRenderer.invoke("desktop:extensions:list"),
    readLocalSkill: (id) => ipcRenderer.invoke("desktop:extensions:read", id),
    chooseFolder: () => ipcRenderer.invoke("desktop:folder"),
    browser: Object.freeze({
      open: (id) => ipcRenderer.invoke("desktop:browser:open", id),
      bounds: (id, rect) =>
        ipcRenderer.invoke("desktop:browser:bounds", id, rect),
      close: (id) => ipcRenderer.invoke("desktop:browser:close", id),
      shared: (id, enabled) =>
        ipcRenderer.invoke("desktop:browser:shared", id, enabled),
      userAction: (id, command, argument) =>
        ipcRenderer.invoke("desktop:browser:userAction", id, command, argument),
      onState: (callback) => {
        const listener = (_event, state) => callback(state);
        ipcRenderer.on("desktop:browser:state", listener);
        return () =>
          ipcRenderer.removeListener("desktop:browser:state", listener);
      },
    }),
  }),
);
