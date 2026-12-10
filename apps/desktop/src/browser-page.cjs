// Executed only in the guest's isolated world. Model input is data, never code.
function browserPage(tool, input) {
  const selector =
    "a[href],button,input:not([type=hidden]),textarea,select,summary,[contenteditable=true],[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=textbox],[role=combobox],[role=switch]";
  const normalize = (text, max) =>
    (text ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const accessible = (element) =>
    normalize(
      element.getAttribute("aria-label") ||
        element
          .getAttribute("aria-labelledby")
          ?.split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent)
          .join(" ") ||
        Array.from(element.labels ?? [], (label) => label.innerText).join(
          " ",
        ) ||
        element.innerText ||
        element.getAttribute("placeholder") ||
        element.getAttribute("title") ||
        element.querySelector("img[alt]")?.alt ||
        (element.matches("input[type=button],input[type=submit]")
          ? element.value
          : ""),
      180,
    );
  const kind = (element) =>
    element.getAttribute("role") ||
    (element.matches("a")
      ? "link"
      : element.matches("button,summary,input[type=submit],input[type=button]")
        ? "button"
        : element.matches("input[type=checkbox],input[type=radio]")
          ? element.type
          : element.matches("select")
            ? "combobox"
            : "textbox");
  const allowed = (element) =>
    element.isConnected &&
    !element.closest("[inert],[aria-hidden=true]") &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === "visible" &&
    !element.matches(
      "input[type=password],input[type=file],[autocomplete*=password]",
    );
  const description = (element) => ({
    role: kind(element),
    name: accessible(element),
    ...(element.matches("a[href]") && /^https?:/.test(element.href)
      ? { href: element.href.slice(0, 300) }
      : {}),
    ...(element.matches(":disabled,[aria-disabled=true]")
      ? { disabled: true }
      : {}),
  });
  if (tool === "browser_snapshot") {
    const nodes = [];
    let inspected = 0;
    for (const element of document.querySelectorAll(selector)) {
      if (++inspected > 4000 || nodes.length === 100) break;
      if (allowed(element))
        nodes.push({ element, entry: description(element) });
    }
    globalThis.runozaBrowserSnapshot = {
      id: input.snapshot,
      nodes,
      url: location.href,
    };
    const body = document.body?.innerText ?? "";
    return {
      snapshot: input.snapshot,
      url: location.href.slice(0, 2048),
      title: normalize(document.title, 180),
      text: body.trim().slice(0, 12000),
      elements: nodes.map(({ entry }, index) => ({ ref: index + 1, ...entry })),
      truncated:
        body.length > 12000 || nodes.length === 100 || inspected > 4000,
    };
  }
  const snapshot = globalThis.runozaBrowserSnapshot;
  const record = snapshot?.nodes[input.ref - 1];
  if (
    !snapshot ||
    snapshot.id !== input.snapshot ||
    snapshot.url !== location.href ||
    !record ||
    !allowed(record.element) ||
    JSON.stringify(record.entry) !== JSON.stringify(description(record.element))
  )
    return { error: "BROWSER_STALE_SNAPSHOT" };
  const element = record.element;
  if (record.entry.disabled) return { error: "BROWSER_ELEMENT_DISABLED" };
  globalThis.runozaBrowserSnapshot = undefined;
  if (tool === "browser_fill") {
    if (
      !element.matches(
        "textarea,input:not([type]),input[type=text],input[type=email],input[type=search],input[type=tel],input[type=url],input[type=number],[contenteditable=true]",
      ) ||
      element.readOnly
    )
      return { error: "BROWSER_ELEMENT_NOT_EDITABLE" };
    element.focus();
    if (element.isContentEditable) element.textContent = input.text;
    else {
      const prototype = element.matches("textarea")
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(
        element,
        input.text,
      );
    }
    element.dispatchEvent(
      new Event("input", { bubbles: true, composed: true }),
    );
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return { filled: true };
  }
  element.scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: "instant",
  });
  const rect = element.getBoundingClientRect();
  const x = Math.floor(
    (Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2,
  );
  const y = Math.floor(
    (Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2,
  );
  if (!element.contains(document.elementFromPoint(x, y)))
    return { error: "BROWSER_ELEMENT_OBSCURED" };
  return { x, y };
}
module.exports = { browserPage };
