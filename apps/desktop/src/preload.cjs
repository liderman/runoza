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
      interactions: true,
      scoped: true,
      open: (id) => ipcRenderer.invoke("desktop:browser:open", id),
      prepare: (id) => ipcRenderer.invoke("desktop:browser:prepare", id),
      dismiss: (id) => ipcRenderer.invoke("desktop:browser:dismiss", id),
      tabAction: (id, command, tabId) =>
        ipcRenderer.invoke("desktop:browser:tabAction", id, command, tabId),
      bounds: (id, rect) =>
        ipcRenderer.invoke("desktop:browser:bounds", id, rect),
      close: (id) => ipcRenderer.invoke("desktop:browser:close", id),
      shared: (id, enabled) =>
        ipcRenderer.invoke("desktop:browser:shared", id, enabled),
      userAction: (id, command, argument, tabId) =>
        ipcRenderer.invoke(
          "desktop:browser:userAction",
          id,
          command,
          argument,
          tabId,
        ),
      openExternal: (id, url) =>
        ipcRenderer.invoke("desktop:browser:openExternal", id, url),
      onState: (callback) => {
        const listener = (_event, state) => callback(state);
        ipcRenderer.on("desktop:browser:state", listener);
        return () =>
          ipcRenderer.removeListener("desktop:browser:state", listener);
      },
      onReveal: (callback) => {
        const listener = (_event, conversationId) => callback(conversationId);
        ipcRenderer.on("desktop:browser:reveal", listener);
        return () =>
          ipcRenderer.removeListener("desktop:browser:reveal", listener);
      },
    }),
  }),
);
