// The application needs writeText (including Markdown code blocks). Never
// grant clipboard-read, browser panel access, or access from embedded frames.
function configureClipboard(session, contents, getServer) {
  function allowed(sender, permission, details) {
    if (
      permission !== "clipboard-sanitized-write" ||
      !details?.isMainFrame ||
      sender !== contents ||
      contents.isDestroyed()
    )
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
  session.setPermissionCheckHandler((sender, permission, _origin, details) =>
    allowed(sender, permission, details),
  );
  session.setPermissionRequestHandler((sender, permission, callback, details) =>
    callback(allowed(sender, permission, details)),
  );
}
module.exports = { configureClipboard };
