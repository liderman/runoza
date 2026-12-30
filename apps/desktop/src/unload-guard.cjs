const { desktopLanguage, nativeText } = require("./language.cjs");
function registerDesktopExit({ app, window, dialog, stop }) {
  window.webContents.on("will-prevent-unload", (event) => {
    const locale = desktopLanguage(app.getLocale());
    const choice = dialog.showMessageBoxSync(window, {
      type: "warning",
      title: nativeText(locale, "Unsaved changes"),
      message: nativeText(locale, "Leave the current Run\u00f3za page?"),
      detail: nativeText(locale, "Unsaved changes may be lost."),
      buttons: [
        nativeText(locale, "Keep editing"),
        nativeText(locale, "Continue"),
      ],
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
