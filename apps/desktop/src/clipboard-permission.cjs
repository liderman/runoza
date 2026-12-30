// The application needs writeText (including Markdown code blocks). Never
// grant clipboard-read, browser panel access, or access from embedded frames.
function configureClipboard(session, contents, getServer, requestMicrophone) {
  function allowed(sender, details) {
    if (!details?.isMainFrame || sender !== contents || contents.isDestroyed())
      return false;
    const origin = getServer();
    if (!origin || !details.requestingUrl) return false;
    try {
      return (
        new URL(details.requestingUrl).origin === origin &&
        new URL(contents.mainFrame.url).origin === origin
      );
    } catch {
      return false;
    }
  }
  session.setPermissionCheckHandler(
    (sender, permission, _origin, details) =>
      allowed(sender, details) &&
      (permission === "clipboard-sanitized-write" ||
        (permission === "media" && details.mediaType === "audio")),
  );
  session.setPermissionRequestHandler(
    (sender, permission, callback, details) => {
      if (!allowed(sender, details)) return callback(false);
      if (permission === "clipboard-sanitized-write") return callback(true);
      if (
        permission !== "media" ||
        details.mediaTypes?.length !== 1 ||
        details.mediaTypes[0] !== "audio"
      )
        return callback(false);
      // macOS may keep the system permission sheet open across navigation.
      Promise.resolve()
        .then(requestMicrophone)
        .then(
          (granted) => callback(granted === true && allowed(sender, details)),
          () => callback(false),
        );
    },
  );
}
module.exports = { configureClipboard };
