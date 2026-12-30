const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(location.search);
  const locale = params.get("locale");
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  document.querySelector("strong").textContent =
    params.get("kind") === "screen"
      ? params.get("screen")
      : params.get("access");
  document.querySelector("p").textContent = params.get("help");
  const close = document.querySelector("button");
  close.setAttribute("aria-label", params.get("close"));
  close.onclick = () => ipcRenderer.send("computer-panel:close");
  document.querySelector("#tile").addEventListener("dragstart", (e) => {
    e.preventDefault();
    if (e.isTrusted) ipcRenderer.send("computer-panel:drag");
  });
});
