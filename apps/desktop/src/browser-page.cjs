// Executed only in the guest's isolated world. Model input is data, never code.
function browserPage(tool, input) {
  if (input.expectedOrigin && location.origin !== input.expectedOrigin)
    throw Error("BROWSER_STALE_SNAPSHOT");
  const selector =
    "a[href],button,input:not([type=hidden]),textarea,select,summary,[contenteditable=true],[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=textbox],[role=combobox],[role=switch],[role=slider],[role=region][aria-label],[role=list][aria-label],[draggable=true]";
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
    (element.matches("[draggable=true]")
      ? "draggable"
      : element.matches("a")
        ? "link"
        : element.matches(
              "button,summary,input[type=submit],input[type=button]",
            )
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
    ...(element.matches("select")
      ? {
          selected: normalize(element.selectedOptions[0]?.label, 250),
          options: Array.from(element.options)
            .slice(0, 30)
            .map((option) => normalize(option.label, 250)),
          optionCount: element.options.length,
        }
      : {}),
    ...(element.matches("input,button,textarea,select")
      ? { inputType: element.type }
      : {}),
    ...(element.form
      ? {
          form: {
            method: element.formMethod || element.form.method,
            action: (element.formAction && element.hasAttribute("formaction")
              ? element.formAction
              : element.form.action
            ).slice(0, 512),
            sensitive: !!element.form.querySelector(
              'input[type=password],input[type=file],[autocomplete^="cc-"]',
            ),
          },
        }
      : {}),
    ...(element.matches("input[type=checkbox],input[type=radio]")
      ? { checked: element.checked }
      : {}),
    ...(element.getAttribute("aria-expanded")
      ? { expanded: element.getAttribute("aria-expanded") }
      : {}),
    ...(element.closest("fieldset,section,nav,[role=dialog]")
      ? {
          context: normalize(
            element
              .closest("fieldset,section,nav,[role=dialog]")
              .querySelector("legend,h1,h2,h3")?.textContent,
            96,
          ),
        }
      : {}),
    ...(element.matches("a[href]") && /^https?:/.test(element.href)
      ? { href: element.href.slice(0, 300) }
      : {}),
    ...(element.matches(":disabled,[aria-disabled=true]")
      ? { disabled: true }
      : {}),
  });
  if (tool === "browser_snapshot" || tool === "browser_wait") {
    const body = document.body?.innerText ?? "";
    if (tool === "browser_wait" && !input.observeOnly) {
      const expected = normalize(input.value, 250).toLowerCase();
      const rendered = () =>
        normalize(body, 200000).toLowerCase().includes(expected);
      let matched;
      if (input.condition === "load")
        matched = document.readyState === "complete";
      if (input.condition === "url")
        matched = location.href.includes(input.value);
      if (input.condition === "text") matched = rendered();
      if (input.condition === "text-gone")
        matched = document.readyState !== "loading" && !rendered();
      if (matched === false) return null;
    }

    const nodes = [];
    const needControl =
      tool === "browser_wait" &&
      !input.observeOnly &&
      input.condition === "control";
    const expectedControl = needControl
      ? normalize(input.value, 250).toLowerCase()
      : "";
    let matchedControl;
    let inspected = 0;
    for (const element of document.querySelectorAll(selector)) {
      if (
        ++inspected > 4000 ||
        (nodes.length === 100 && (!needControl || matchedControl))
      )
        break;
      if (!allowed(element)) continue;
      const node = { element, entry: description(element) };
      if (nodes.length < 100) nodes.push(node);
      if (
        needControl &&
        !node.entry.disabled &&
        node.entry.name.toLowerCase().includes(expectedControl)
      )
        matchedControl ??= node;
    }
    if (needControl) {
      if (!matchedControl) return null;
      if (!nodes.includes(matchedControl)) nodes[99] = matchedControl;
    }
    globalThis.runozaBrowserSnapshot = {
      id: input.snapshot,
      nodes,
      url: location.href,
    };
    return {
      snapshot: input.snapshot,
      readyState: document.readyState,
      url: location.href.slice(0, 2048),
      title: normalize(document.title, 180),
      text: body.trim().slice(0, 12000),
      elements: nodes.map(({ entry }, index) => ({ ref: index + 1, ...entry })),
      truncated:
        body.length > 12000 || nodes.length === 100 || inspected > 4000,
    };
  }
  const snapshot = globalThis.runozaBrowserSnapshot;
  if (tool === "browser_scroll" && input.ref === undefined)
    return { x: Math.floor(innerWidth / 2), y: Math.floor(innerHeight / 2) };
  function recordFor(ref) {
    const record = snapshot?.nodes[ref - 1];
    if (
      !snapshot ||
      snapshot.id !== input.snapshot ||
      snapshot.url !== location.href ||
      !record ||
      !allowed(record.element) ||
      JSON.stringify(record.entry) !==
        JSON.stringify(description(record.element))
    )
      return null;
    return record;
  }
  const record = recordFor(tool === "browser_drag" ? input.fromRef : input.ref);
  if (!record) return { error: "BROWSER_STALE_SNAPSHOT" };
  const element = record.element;
  if (record.entry.disabled) return { error: "BROWSER_ELEMENT_DISABLED" };
  globalThis.runozaBrowserSnapshot = undefined;
  if (tool === "browser_press") {
    element.focus();
    if (document.activeElement !== element)
      return { error: "BROWSER_ELEMENT_NOT_FOCUSABLE" };
    return { focused: true };
  }
  function pointFor(node) {
    const rect = node.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top);
    const bottom = Math.min(innerHeight, rect.bottom);
    if (right <= left || bottom <= top) return null;
    const x = Math.floor((left + right) / 2);
    const y = Math.floor((top + bottom) / 2);
    return node.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  }
  if (tool === "browser_drag") {
    const target = recordFor(input.toRef);
    if (!target) return { error: "BROWSER_STALE_SNAPSHOT" };
    if (target.entry.disabled) return { error: "BROWSER_ELEMENT_DISABLED" };
    const from = pointFor(element),
      to = pointFor(target.element);
    return from && to
      ? { from, to }
      : { error: "BROWSER_DRAG_ENDPOINT_HIDDEN" };
  }
  if (tool === "browser_select_option") {
    if (!element.matches("select") || element.multiple)
      return { error: "BROWSER_ELEMENT_NOT_EDITABLE" };
    const matches = Array.from(element.options).filter(
      (option) => normalize(option.label, 251) === input.label,
    );
    if (matches.length !== 1) return { error: "BROWSER_OPTION_NOT_UNIQUE" };
    const option = matches[0];
    if (option.matches(":disabled"))
      return { error: "BROWSER_ELEMENT_DISABLED" };
    if (!option.selected) {
      element.selectedIndex = option.index;
      element.dispatchEvent(
        new Event("input", { bubbles: true, composed: true }),
      );
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return { selected: input.label };
  }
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
  return pointFor(element) ?? { error: "BROWSER_ELEMENT_OBSCURED" };
}
module.exports = { browserPage };
