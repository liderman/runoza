const { createServer } = require("node:http");
const { randomUUID } = require("node:crypto");

// Give both browsers a short-lived URL for one verified document. There is
// no mapping from URLs to disk, project paths, application cookies or APIs.
async function servePreview(html, onClose) {
  if (typeof html !== "string" || Buffer.byteLength(html) > 16 * 1024 * 1024)
    throw Error("BROWSER_INPUT_INVALID");
  const path = "/" + randomUUID() + "/index.html";
  const server = createServer((request, response) => {
    if (
      request.method !== "GET" ||
      request.headers.host !== host ||
      request.url !== path
    ) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    response.end(html);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const host = "127.0.0.1:" + server.address().port;
  const close = () => {
    if (!server.listening) return;
    clearTimeout(timer);
    onClose?.(entry);
    server.close();
    server.closeAllConnections();
  };
  const timer = setTimeout(close, 10 * 60 * 1000);
  timer.unref();
  server.unref();
  const entry = { url: "http://" + host + path, close };
  return entry;
}
module.exports = { servePreview };
