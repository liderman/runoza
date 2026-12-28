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
    ...(process.argv.includes("--runoza-computer")
      ? {
          computer: Object.freeze({
            screenResume: (id) =>
              ipcRenderer.invoke("desktop:computer:screen-resume", id),
            clearScreenResume: (id) =>
              ipcRenderer.invoke("desktop:computer:screen-clear", id),
            permissions: () =>
              ipcRenderer.invoke("desktop:computer:permissions"),
            openSettings: (kind, locale) =>
              ipcRenderer.invoke("desktop:computer:settings", kind, locale),
            start: (id, locale) =>
              ipcRenderer.invoke("desktop:computer:start", id, locale),
            prepare: (id, locale) =>
              ipcRenderer.invoke("desktop:computer:prepare", id, locale),
            state: (id) => ipcRenderer.invoke("desktop:computer:state", id),
            close: () => ipcRenderer.invoke("desktop:computer:close"),
            onWindow: (callback) => {
              const listener = (_, value) => callback(value);
              ipcRenderer.on("desktop:computer:window", listener);
              return () =>
                ipcRenderer.removeListener("desktop:computer:window", listener);
            },
            onClose: (callback) => {
              const listener = () => callback();
              ipcRenderer.on("desktop:computer:state", listener);
              return () =>
                ipcRenderer.removeListener("desktop:computer:state", listener);
            },
          }),
        }
      : {}),
    browser: Object.freeze({
      interactions: true,
      controls: true,
      scoped: true,
      open: (id) => ipcRenderer.invoke("desktop:browser:open", id),
      setCaptcha: (id, tabId, enabled) =>
        ipcRenderer.invoke("desktop:browser:setCaptcha", id, tabId, enabled),
      prepare: (id) => ipcRenderer.invoke("desktop:browser:prepare", id),
      prepareRun: (id) =>
        ipcRenderer.invoke("desktop:browser:prepare", id, true),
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
      previewHtml: (id, html, external) =>
        ipcRenderer.invoke("desktop:browser:previewHtml", id, html, external),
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
