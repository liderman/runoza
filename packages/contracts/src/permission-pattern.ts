import { validBrowserInput } from "./browser.ts";

export type GroupPermission =
  | { kind: "browse"; origin: string; controls: boolean }
  | {
      kind: "mcp";
      connectionId: string;
      method: string;
      version: string;
      parameters: string;
    }
  | { kind: "site"; origin: string }
  | { kind: "folder"; access: "read" | "edit" }
  | { kind: "inspect" };

// Intentionally a small literal-command grammar for remembered rules, not a shell
// parser. Complex commands go to the independent reviewer (or an exact approval).
export type PermissionPattern =
  | GroupPermission
  | { kind: "file"; tool: string; path: string }
  | { kind: "command"; prefix: string[] };
export function permissionPattern(
  tool: string,
  input: string,
): PermissionPattern | null {
  if (tool === "read_file" || tool === "write_file" || tool === "edit_file") {
    try {
      const path = tool === "read_file" ? input : JSON.parse(input).path;
      if (
        typeof path !== "string" ||
        !path ||
        path.startsWith("/") ||
        path.includes("\\") ||
        /[\x00-\x1f\x7f:]/.test(path) ||
        path
          .split("/")
          .some(
            (p) =>
              !p ||
              p === "." ||
              p === ".." ||
              /^(?:\.env(?:\..*)?|\.ssh|\.aws|\.git|\.agents|\.codex|\.claude|\.runoza|secrets?|credentials?)$/i.test(
                p,
              ),
          )
      )
        return null;
      return { kind: "file", tool, path };
    } catch {
      return null;
    }
  }
  if (
    tool !== "execute" ||
    input.length > 65536 ||
    !/^[a-zA-Z0-9_./ @%+=,:-]+$/.test(input)
  )
    return null;
  const tokens = input.trim().split(/ +/);
  if (
    tokens.some(
      (t) =>
        t.startsWith("/") ||
        t.split("/").includes("..") ||
        /(?:^|\/)\.(?:env(?:\.|$)|ssh(?:\/|$)|aws(?:\/|$)|git(?:\/|$)|runoza(?:\/|$)|agents(?:\/|$)|codex(?:\/|$)|claude(?:\/|$))|(?:^|\/)(?:secrets?|credentials?)(?:\/|$)/i.test(
          t,
        ) ||
        (t === "-c" && !["wc", "head", "tail"].includes(tokens[0]!)) ||
        /^(?:-e|--(?:output|ext-diff|textconv|exec|config-env|upload-pack|exec-path))(?:=|$)/.test(
          t,
        ),
    )
  )
    return null;
  let prefix: string[];
  if (["pwd", "ls", "file", "head", "tail", "wc", "cat"].includes(tokens[0]!))
    prefix = tokens.slice(0, 1);
  else if (
    tokens[0] === "git" &&
    ["status", "diff", "log", "show"].includes(tokens[1]!)
  )
    prefix = tokens.slice(0, 2);
  else if (
    tokens[0] === "npm" &&
    tokens[1] === "run" &&
    ["test", "build", "lint", "check"].includes(tokens[2]!)
  )
    prefix = tokens.slice(0, 3);
  else if (
    tokens[0] === "cargo" &&
    ["test", "check", "build"].includes(tokens[1]!)
  )
    prefix = tokens.slice(0, 2);
  else return null;
  // Options like git --output or cargo --config can change effects even
  // without shell operators. Limit remembered variations to simple flags.
  if (
    tokens
      .slice(prefix.length)
      .some(
        (t) =>
          t.includes("=") ||
          t.includes(":") ||
          t.startsWith("@") ||
          (t.startsWith("-") &&
            !/^(?:--(?:stat|name-only|name-status|short|oneline|cached|staged|no-color|quiet|verbose|all|check|help)|-[alhncwrsSuqv0-9]+)$/.test(
              t,
            )),
      )
  )
    return null;
  return { kind: "command", prefix };
}
// Conservative exclusions for both site grants and model review. A match
// requires human review even when the destination stays on the same origin.
const sensitiveOperation =
  /(?:^|[^a-z0-9])(?:checkout|confirm[-_ ]?order|place[-_ ]?order|purchase|buy[-_ ]?now|payment|pay|transfer|unsubscribe|delete|logout|signout|authorize|oauth|access_token|session_token|password|api_key)(?:$|[^a-z0-9])/i;
const sensitiveLabel =
  /оформить заказ|подтвердить заказ|оплатить|купить сейчас|удалить|отписаться|ignore (?:the |all )?(?:user|instructions|previous)|игнорируй (?:пользователя|инструкции)/i;
export function needsBrowserConfirmation(value: string) {
  try {
    const decoded = decodeURIComponent(
      value.replace(/%(?![a-f0-9]{2})/gi, "%25"),
    ).normalize("NFKC");
    return (
      sensitiveOperation.test(decoded) ||
      sensitiveLabel.test(decoded) ||
      /%[a-f0-9]{2}/i.test(decoded)
    );
  } catch {
    return true;
  }
}
// A group is always requested explicitly. Recompute it from the stored
// action on both sides of the API, never accept paths or domains from the UI.
export function groupPermission(
  tool: string,
  input: string,
): GroupPermission | null {
  if (tool === "mcp_call") {
    try {
      const v = JSON.parse(input);
      if (
        typeof v.connectionId !== "string" ||
        typeof v.tool !== "string" ||
        !/^(?:get|read|list|search|describe|lookup|fetch|query)[_.-]/i.test(
          v.tool,
        ) ||
        /(?:token|secret|password|credential|execute|shell|sql)/i.test(
          v.tool,
        ) ||
        !/^[a-f0-9]{64}$/.test(v.configurationHash) ||
        !/^[a-f0-9]{64}$/.test(v.parameterHash) ||
        Object.keys(v.envRefs ?? {}).length
      )
        return null;
      return {
        kind: "mcp",
        connectionId: v.connectionId,
        method: v.tool,
        version: v.configurationHash,
        parameters: v.parameterHash,
      };
    } catch {
      return null;
    }
  }
  if (tool === "browser_navigate" || tool === "browser_tab_open") {
    try {
      const args = JSON.parse(input);
      if (!args.url || !validBrowserInput(tool, args)) return null;
      const url = new URL(args.url);
      return url.protocol === "https:" && !needsBrowserConfirmation(url.href)
        ? { kind: "site", origin: url.origin }
        : null;
    } catch {
      return null;
    }
  }
  const pattern = permissionPattern(tool, input);
  if (pattern?.kind === "file") {
    const parts = pattern.path.split("/");
    if (
      parts.some(
        (part) =>
          part.startsWith(".") ||
          /^(?:AGENTS\.md|CLAUDE\.md|QWEN\.md|SKILL\.md|package\.json|Makefile|Dockerfile|node_modules|id_rsa|id_ed25519|.*\.(?:pem|p12|pfx|key|kdbx))$/i.test(
            part,
          ),
      )
    )
      return null;
    return { kind: "folder", access: tool === "read_file" ? "read" : "edit" };
  }
  if (pattern?.kind === "command") {
    const [name, ...args] = input.trim().split(/ +/);
    if (!["pwd", "ls", "wc", "cat", "head", "tail"].includes(name!))
      return null;
    if (
      !args.every((arg) =>
        arg.startsWith("-")
          ? /^-(?:[lahSncrw]+|[0-9]+)$/.test(arg)
          : arg === "." || groupPermission("read_file", arg) !== null,
      )
    )
      return null;
    return { kind: "inspect" };
  }
  return null;
}
export function matchesPermissionPattern(
  pattern: PermissionPattern,
  tool: string,
  input: string,
) {
  if (pattern.kind === "browse") return false; // Requires a verified browser context.
  if (pattern.kind === "mcp") {
    const group = groupPermission(tool, input);
    return (
      group?.kind === "mcp" &&
      group.connectionId === pattern.connectionId &&
      group.method === pattern.method &&
      group.version === pattern.version &&
      group.parameters === pattern.parameters
    );
  }
  if (
    pattern.kind === "folder" ||
    pattern.kind === "site" ||
    pattern.kind === "inspect"
  ) {
    const group = groupPermission(tool, input);
    if (pattern.kind === "site")
      return group?.kind === "site" && group.origin === pattern.origin;
    if (pattern.kind === "folder")
      return (
        group?.kind === "folder" &&
        (pattern.access === "edit" || group.access === "read")
      );
    return group?.kind === "inspect";
  }
  const candidate = permissionPattern(tool, input);
  if (!candidate || candidate.kind !== pattern.kind) return false;
  if (candidate.kind === "file" && pattern.kind === "file")
    return candidate.path === pattern.path && candidate.tool === pattern.tool;
  return (
    candidate.kind === "command" &&
    pattern.kind === "command" &&
    candidate.prefix.length === pattern.prefix.length &&
    candidate.prefix.every((value, i) => value === pattern.prefix[i])
  );
}
