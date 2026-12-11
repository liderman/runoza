const { setTimeout: delay } = require("node:timers/promises");

const keys = {
  Enter: 13,
  Escape: 27,
  Tab: 9,
  Space: 32,
  ArrowUp: 38,
  ArrowDown: 40,
  ArrowLeft: 37,
  ArrowRight: 39,
  Home: 36,
  End: 35,
  PageUp: 33,
  PageDown: 34,
  Backspace: 8,
  a: 65,
};
const shortcuts = new Set([
  "Shift+Tab",
  "Control+a",
  "Meta+a",
  "Control+Enter",
  "Meta+Enter",
  "Shift+Enter",
]);
function keyEvent(value) {
  if (typeof value !== "string") throw Error("BROWSER_INPUT_INVALID");
  const [modifier, modifiedKey] = value.split("+");
  const key = modifiedKey ?? modifier;
  if (!(shortcuts.has(value) || (value !== "a" && Object.hasOwn(keys, value))))
    throw Error("BROWSER_INPUT_INVALID");
  const modifiers = modifiedKey
    ? { Control: 2, Meta: 4, Shift: 8 }[modifier]
    : 0;
  return {
    key: key === "Space" ? " " : key,
    code: key === "a" ? "KeyA" : key,
    modifiers,
    windowsVirtualKeyCode: keys[key],
    ...(key === "Space" && !modifiers ? { text: " " } : {}),
    ...(key === "Enter" && !modifiers ? { text: "\r" } : {}),
  };
}

async function browserInput(contents, window, check, run) {
  const { debugger: protocol } = contents;
  const emulateFocus = !window.isFocused();
  if (!protocol.isAttached()) protocol.attach("1.3");
  try {
    if (emulateFocus)
      await protocol.sendCommand("Emulation.setFocusEmulationEnabled", {
        enabled: true,
      });
    check();
    const result = await run(protocol);
    check();
    return result;
  } catch {
    throw Error("BROWSER_ACTION_UNKNOWN");
  } finally {
    if (emulateFocus && protocol.isAttached())
      await protocol
        .sendCommand("Emulation.setFocusEmulationEnabled", { enabled: false })
        .catch(() => {});
  }
}

async function pressKey(protocol, event) {
  const { text, ...key } = event;
  await protocol.sendCommand("Input.dispatchKeyEvent", {
    ...key,
    type: text ? "keyDown" : "rawKeyDown",
    ...(text ? { text } : {}),
  });
  await protocol.sendCommand("Input.dispatchKeyEvent", {
    ...key,
    type: "keyUp",
  });
  return { pressed: true };
}

async function drag(protocol, { from, to }, check, signal) {
  const mouse = (type, point, buttons) =>
    protocol.sendCommand("Input.dispatchMouseEvent", {
      type,
      ...point,
      button: type === "mouseMoved" && !buttons ? "none" : "left",
      buttons,
      clickCount: type === "mouseMoved" ? 0 : 1,
    });
  let dragData;
  let pressed = false;
  let intercepted = false;
  const onMessage = (_event, method, params) => {
    if (method === "Input.dragIntercepted") dragData = params.data;
  };
  protocol.on("message", onMessage);
  try {
    await protocol.sendCommand("Input.setInterceptDrags", { enabled: true });
    intercepted = true;
    check();
    await mouse("mouseMoved", from, 0);
    await mouse("mousePressed", from, 1);
    pressed = true;
    for (let step = 1; step <= 8 && !dragData; step++) {
      check();
      await mouse(
        "mouseMoved",
        {
          x: from.x + ((to.x - from.x) * step) / 8,
          y: from.y + ((to.y - from.y) * step) / 8,
        },
        1,
      );
    }
    await delay(25, undefined, { signal });
    check();
    if (dragData) {
      // Only carry page-owned drag data inside this same viewport.
      if (dragData.files?.length) throw Error("BROWSER_INPUT_INVALID");
      for (const type of ["dragEnter", "dragOver", "drop"]) {
        check();
        await protocol.sendCommand("Input.dispatchDragEvent", {
          ...to,
          type,
          data: dragData,
        });
      }
      dragData = undefined;
    }
    await mouse("mouseReleased", to, 0);
    pressed = false;
    return { dragged: true };
  } finally {
    protocol.off("message", onMessage);
    if (dragData && protocol.isAttached())
      await protocol.sendCommand("Input.cancelDragging").catch(() => {});
    if (pressed && protocol.isAttached())
      await mouse("mouseReleased", from, 0).catch(() => {});
    if (intercepted && protocol.isAttached())
      await protocol
        .sendCommand("Input.setInterceptDrags", { enabled: false })
        .catch(() => {});
  }
}

module.exports = { browserInput, drag, keyEvent, pressKey };
