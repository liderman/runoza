function registerDesktopExit({ app, window, dialog, stop }) {
  window.webContents.on("will-prevent-unload", (event) => {
    const ru = app.getLocale().toLowerCase().startsWith("ru");
    const choice = dialog.showMessageBoxSync(window, {
      type: "warning",
      title: ru ? "Несохранённые изменения" : "Unsaved changes",
      message: ru
        ? "Покинуть текущую страницу Runóza?"
        : "Leave the current Runóza page?",
      detail: ru
        ? "Несохранённые изменения могут быть потеряны."
        : "Unsaved changes may be lost.",
      buttons: ru
        ? ["Продолжить редактирование", "Продолжить"]
        : ["Keep editing", "Continue"],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    // Electron reverses the usual meaning here: preventDefault allows unload.
    if (choice === 1) event.preventDefault();
  });
  // before-quit also fires when the user subsequently cancels the unload.
  // Keep host polling and active work alive until quitting is actually accepted.
  app.once("will-quit", stop);
}
module.exports = { registerDesktopExit };
