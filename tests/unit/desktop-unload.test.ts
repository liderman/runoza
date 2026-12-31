import { desktopUnload as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  registerDesktopExit,
} = require("../../apps/desktop/src/unload-guard.cjs");
for (const locale of ["ru-RU", "en-US"]) {
  test(`desktop unload: cancelled quit preserves active host, explicit confirmation permits unload (${locale})`, () => {
    const app = Object.assign(new EventEmitter(), { getLocale: () => locale });
    const window = { webContents: new EventEmitter() };
    let choice = 0,
      prompts = 0,
      stopped = 0,
      allowed = 0;
    registerDesktopExit({
      app,
      window,
      stop: () => stopped++,
      dialog: {
        showMessageBoxSync(
          target: unknown,
          options: { buttons: string[]; defaultId: number; cancelId: number },
        ) {
          assert.equal(target, window);
          assert.equal(options.defaultId, 0);
          assert.equal(options.cancelId, 0);
          assert.equal(
            options.buttons[0],
            locale.startsWith("ru") ? ruFixture.keepEditing : "Keep editing",
          );
          prompts++;
          return choice;
        },
      },
    });
    app.emit("before-quit");
    window.webContents.emit("will-prevent-unload", {
      preventDefault: () => allowed++,
    });
    assert.equal(prompts, 1);
    assert.equal(allowed, 0);
    assert.equal(stopped, 0, "cancelling must not stop polling or active work");
    choice = 1;
    app.emit("before-quit");
    window.webContents.emit("will-prevent-unload", {
      preventDefault: () => allowed++,
    });
    assert.equal(allowed, 1);
    assert.equal(stopped, 0);
    app.emit("will-quit");
    app.emit("will-quit");
    assert.equal(stopped, 1);
  });
}
