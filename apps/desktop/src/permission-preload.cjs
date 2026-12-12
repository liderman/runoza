const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(location.search);
  const ru = params.get("locale") === "ru";
  document.documentElement.lang = ru ? "ru" : "en";
  document.querySelector("strong").textContent =
    params.get("kind") === "screen"
      ? ru
        ? "Запись экрана"
        : "Screen Recording"
      : ru
        ? "Универсальный доступ"
        : "Accessibility";
  document.querySelector("p").textContent = ru
    ? "Перетащите Runóza в список в настройках macOS. Если приложение уже есть, просто включите его."
    : "Drag Runóza into the list in System Settings and turn it on. If already listed, just turn it on.";
  const close = document.querySelector("button");
  close.setAttribute("aria-label", ru ? "Закрыть" : "Close");
  close.onclick = () => ipcRenderer.send("computer-panel:close");
  document.querySelector("#tile").addEventListener("dragstart", (e) => {
    e.preventDefault();
    if (e.isTrusted) ipcRenderer.send("computer-panel:drag");
  });
});
