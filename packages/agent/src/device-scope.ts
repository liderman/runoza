import { languagePatterns } from "./locales/patterns.ts";
import { messages as localizedMessages } from "./locales/messages.ts";
import { readFile } from "node:fs/promises";
import {
  deviceIntentText,
  requestsLiveBrowser,
  requestsLiveComputer,
} from "./prompt.ts";

export const COMPUTER_SKILL_ID = "builtin:runoza-computer";
export function computerSkillText() {
  return readFile(
    new URL("./skills/computer/SKILL.md", import.meta.url),
    "utf8",
  );
}
type Access = {
  grant: string;
  control: boolean;
  visual?: boolean;
  canRequest?: boolean;
  canRequestVisual?: boolean;
};

// A prepared desktop transport is not evidence that the user wants a web tab.
// A URL alone (e.g. a provider endpoint in Settings) must not enable the browser.
export function deviceScope(text: string, connected: boolean, shared?: Access) {
  const computer = connected ? shared : undefined;
  text = deviceIntentText(text);
  const excludeWeb = languagePatterns.webExcluded.test(text);
  const explicitWeb =
    !excludeWeb &&
    (requestsLiveBrowser(text) || languagePatterns.explicitWeb.test(text));
  const accessFollowUp = languagePatterns.accessFollowUp.test(text.trim());
  const nativeRequest =
    requestsLiveComputer(text) ||
    text.includes(COMPUTER_SKILL_ID) ||
    accessFollowUp;
  const dormant = computer?.canRequest && !computer.control;
  const browser =
    connected && (!computer || explicitWeb || !!(dormant && !nativeRequest));
  const nativeOnly = !!computer && !browser;
  const workspace = languagePatterns.workspaceRequest.test(text);
  return {
    computer,
    browser,
    nativeOnly,
    // Screenshots are chat attachments and always require human confirmation.
    // Semantic inspection and consented visual navigation have their own tools.
    screenshotRequested: languagePatterns.screenshotRequest.test(text),
    windowTask: nativeOnly && nativeRequest && !workspace,
  };
}

export async function deviceInstructions(
  scope: ReturnType<typeof deviceScope>,
  pinned = true,
) {
  const access = scope.computer;
  if (!access) return "";
  const mode =
    access.canRequest && !access.control
      ? "The first tool result granting control means the app is shared. Immediately inspect it with computer_snapshot. Work only with apps named in the user's task."
      : access.control
        ? "Control enabled. Use only currently available operations."
        : "VIEW ONLY. No clicks, typing, launches or changes. Never attempt a workaround.";
  const visual = access.visual
    ? "Visual access enabled."
    : access.canRequestVisual
      ? "When Accessibility cannot reach the needed content, use computer_view. Coordinates require a fresh image."
      : "Use Accessibility. Inspect controls by label or role with computer_find when the list is long. Never save an image to navigate.";
  return (
    "\n## Mac window access\n" +
    mode +
    " " +
    visual +
    "\n" +
    (!pinned
      ? "Use the available computer tools only within the shared windows."
      : "Use computer_* for shared apps. Never reuse references across windows or tools. Start with computer_snapshot. Focus the target before input. Use the latest snapshot ID and its numeric references once, then verify the effect. Stop on revocation or a user focus switch. Never enter secrets, approve system permissions or handle verification challenges." +
        (scope.nativeOnly
          ? " In an open file dialog, work inside the panel. For a known absolute Mac path press Meta+Shift+g with computer_key. Wait for the focused pathField, fill it with computer_fill, check valueVerified, press Enter once, then verify the selected file and destination before confirming. Never repeat an uncertain edit or confirm an unauthorized overwrite."
          : " Use browser_* for embedded web pages."))
  );
}

// A model can claim a successful edit even when it received no input tools.
// Handle explicit commands locally. Keep diagnostic questions and negated
// commands available for inspection in read-only sessions.
export function controlNotice(
  scope: ReturnType<typeof deviceScope>,
  text: string,
  autonomous = false,
) {
  if (
    !scope.windowTask ||
    !scope.computer ||
    scope.computer.control ||
    scope.computer.canRequest
  )
    return;
  const request = text.replace(languagePatterns.negatedControl(), " ");
  if (languagePatterns.adviceRequest.test(request)) return;
  const edit = languagePatterns.controlAction;
  if (!edit.test(request)) return;
  if (autonomous)
    return languagePatterns.cyrillic.test(text)
      ? localizedMessages.controlUnavailable
      : "Window control is unavailable. No changes were made.";
  return languagePatterns.cyrillic.test(text)
    ? localizedMessages.viewOnly
    : "The window is shared in View mode. Nothing was changed. Click the shared window indicator to stop sharing. Click the monitor, choose the window, enable Control and click Share. Then repeat your request.";
}

// Reject unusable inputs before prompting. The Mac independently enforces
// lease, timing, element identity and live window state at dispatch.
const coordinates = new Set([
  "computer_pointer",
  "computer_drag",
  "computer_wheel",
]);
export function windowRefreshHint(tool: string, visual: boolean) {
  const code = "COMPUTER_STALE_SNAPSHOT. ";
  if (coordinates.has(tool))
    return (
      code +
      (visual
        ? "Call computer_view for a new visual snapshot. Use only its exact snapshot ID and image pixels."
        : "Coordinates require a new approved image. Prefer an AX element with computer_find or computer_snapshot.")
    );
  if (tool === "computer_press")
    return (
      code +
      "Use computer_snapshot then computer_key with no ref for Tab, PageDown or other window keys. Only computer_press requires a focused:true ref."
    );
  if (tool === "computer_scroll")
    return (
      code +
      "Find a scrollbar with scroll, or use computer_snapshot then computer_key PageDown. Do not scroll a label or group."
    );
  if (tool === "computer_click")
    return (
      code +
      "Find the button with click:true in a fresh observation. Never click a static label. If an AXPopUpButton is still closed, use computer_focus_element, verify focused:true and press Space instead of repeating the click. " +
      (visual ? "If controls are missing, use computer_view." : "")
    );
  return (
    code +
    "Read computer_snapshot or computer_find again. Use only the new snapshot and its listed refs. Do not retry a change without checking the outcome first."
  );
}
export function windowObservationValid(
  tool: string,
  args: { snapshot: string; ref?: number; action?: string },
  previous?: { tool: string; output: string },
) {
  if (!previous) return false;
  const visual = ["computer_view", "computer_screenshot"].includes(
    previous.tool,
  );
  try {
    const result = JSON.parse(previous.output);
    if (
      !visual &&
      !["computer_snapshot", "computer_wait", "computer_find"].includes(
        previous.tool,
      ) &&
      !(
        previous.tool.startsWith("computer_") &&
        [
          "focused",
          "selected",
          "menuOpened",
          "valueVerified",
          "changed",
        ].includes(result.effect) &&
        Array.isArray(result.elements)
      )
    )
      return false;
    if (result.snapshot !== args.snapshot) return false;
    if (result.frontmost === false && tool !== "computer_read") return false;
    if (coordinates.has(tool)) return visual;
    if (args.ref === undefined)
      return tool === "computer_key" || tool === "computer_type";
    if (visual || !Array.isArray(result.elements)) return false;
    const row = result.elements.find(
      (e: { ref: number }) => e.ref === args.ref,
    );
    if (
      tool === "computer_action" &&
      (!args.action ||
        !Array.isArray(row?.actions) ||
        !row.actions.includes(args.action))
    )
      return false;
    return validWindowElement(tool, row);
  } catch {
    return false;
  }
}
export function validWindowElement(
  tool: string,
  row?: Record<string, unknown>,
) {
  if (!row || row.hidden || row.hintOnly) return false;
  if (tool === "computer_read")
    return row.moreText === true || typeof row.value === "string";
  if (row.disabled) return false;
  switch (tool) {
    case "computer_press":
      return row.focused === true;
    case "computer_scroll":
      return !!row.scroll;
    case "computer_click":
      return row.click === true;
    case "computer_fill":
      return row.fill === true;
    case "computer_focus_element":
      return row.focusable === true;
    case "computer_action":
      return Array.isArray(row.actions) && row.actions.length > 0;
    default:
      return false;
  }
}

// The active document numbers controls from one. Both endpoints of a drag
// must belong to this exact observation before any approval is requested.
export function browserObservationValid(
  args: { snapshot: string; ref?: number; fromRef?: number; toRef?: number },
  output: string | null,
) {
  if (!output) return false;
  try {
    const page = JSON.parse(output);
    const refs =
      args.ref === undefined ? [args.fromRef, args.toRef] : [args.ref];
    return (
      page.snapshot === args.snapshot &&
      Array.isArray(page.elements) &&
      refs.every(
        (ref) => ref !== undefined && page.elements[ref - 1]?.ref === ref,
      )
    );
  } catch {
    return false;
  }
}

// A normal link click may replace the active document. Only match an explicit
// request naming this link. Other links on the same page remain usable.
export function requestedTabLink(
  request: string,
  output: string | null,
  ref?: number,
) {
  if (!output || !languagePatterns.newTab.test(request)) return false;
  try {
    const { elements } = JSON.parse(output);
    if (!Array.isArray(elements)) return false;
    const names = new Set(
      [...request.matchAll(languagePatterns.tabNames())].map((m) =>
        m[1]!.trim().toLowerCase(),
      ),
    );
    return elements.some(
      (e) =>
        (ref === undefined || e?.ref === ref) &&
        e?.role === "link" &&
        typeof e.href === "string" &&
        e.href.length < 300 &&
        typeof e.name === "string" &&
        names.has(e.name.trim().toLowerCase()),
    );
  } catch {
    return false;
  }
}
