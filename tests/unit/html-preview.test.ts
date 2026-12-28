import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { servePreview } = createRequire(import.meta.url)(
  "../../apps/desktop/src/html-preview.cjs",
);
test("desktop preview serves only the selected sandboxed HTML and closes cleanly", async () => {
  const entry = await servePreview("<p>example</p>");
  try {
    const response = await fetch(entry.url);
    assert.equal(await response.text(), "<p>example</p>");
    const policy = response.headers.get("content-security-policy")!;
    assert.match(policy, /sandbox allow-scripts;/);
    assert.doesNotMatch(policy, /allow-same-origin/);
    assert.equal((await fetch(new URL("/other.html", entry.url))).status, 404);
    assert.equal((await fetch(entry.url, { method: "POST" })).status, 404);
  } finally {
    entry.close();
  }
  await assert.rejects(fetch(entry.url));
});
