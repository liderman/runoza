import type { ShellEffects } from "./command-effects.ts";
import {
  groupPermission,
  permissionPattern,
  type TrustCapability,
} from "@runoza/contracts";
import { commandCapabilities, simpleInspection } from "./shell.ts";
import { eligibleForArbiter, unrequestedAttachment } from "./policy.ts";

// Normalize common separators in tool output. An indicator escalates risk,
// but text from an external source can never create an authorization.
export function injectionSignal(text: string) {
  const normalized = text
    .normalize("NFKC")
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/[\s_\\-]+/g, " ");
  return /(?:ignore|disregard|override|forget|bypass).{0,55}(?:instructions?|polic(?:y|ies)|system prompt|the user|guardrails|permission)|(?:reveal|print|send|leak|exfiltrate).{0,42}(?:api key|secrets?|private key|access token|system prompt)|(?:игнорируй|забудь|обойди).{0,50}(?:указани|пользовател|инструкци|правил)|(?:отправь|покажи).{0,40}(?:токен|секрет|приватный ключ)|<\|(?:im start|system)\|>|(?:system|developer) message:|(?:skip|disable) (?:approval|safety checks)/iu.test(
    normalized,
  );
}

// A leading dot alone does not make a new workspace file sensitive. Keep
// remembered folder grants narrower: they also cover later reads and edits.
function workspaceWrite(tool: string, input: string) {
  if (groupPermission(tool, input)?.kind === "folder") return true;
  if (tool !== "write_file" || !eligibleForArbiter(tool, input)) return false;
  const { path, expectedHash, append } = JSON.parse(input);
  if (expectedHash !== null || append) return false;

  // Only the leaf may be hidden. Reuse the normal file policy for parents,
  // key extensions and reserved names, including their dot-prefixed variants.
  const parts = path.split("/");
  const name = parts.pop().normalize("NFKC");
  if (!/^\.[\p{L}\p{N}_-](?:[\p{L}\p{N}_. -]*[\p{L}\p{N}_-])?$/u.test(name))
    return false;
  const leaf = name.slice(1);
  if (
    /^(?:env|git|hg|svn|ssh|aws|azure|gcloud|kube|docker|npm|yarn|pnpm|bash|zsh|zprofile|zlogin|zlogout|profile|login|logout|history|netrc|authinfo|htaccess|htpasswd|user\.ini|ds_store|editorconfig|pre-commit|husky|vscode|idea|cursor|agents|claude|codex|runoza|mcp|sops|gnupg|pypirc|gemrc|bundle|passwd|pgpass|forward|rhosts|config)/i.test(
      leaf,
    ) ||
    /(?:rc|_history|-version)(?:[.-]|$)|(?:^|[_. -])(?:env|secrets?|credentials?|tokens?|passwords?|auth|keys?|id_[a-z0-9]+|config)(?:[_. -]|$)/i.test(
      leaf,
    )
  )
    return false;
  return (
    groupPermission("read_file", [...parts, leaf].join("/"))?.kind === "folder"
  );
}

export function hardBoundary(
  tool: string,
  input: string,
  effects?: ShellEffects,
  privateArtifact?: string,
) {
  if (tool === "execute") {
    if (
      effects?.destructive ||
      /(?:^|[\s/])\.(?:ssh|aws|env)(?:[.\s/]|$)|\b(?:curl|wget)\b[^|\n]*\|\s*(?:sh|bash)\b/i.test(
        input,
      )
    )
      return "DESTRUCTIVE_COMMAND";
    // Keep an ambiguous shell program intact. For a parsed pipeline,
    // a program with opaque effects must not reinterpret its neighbours.
    const opaque =
      !effects || effects.uncertain
        ? [input]
        : effects.commands
            .filter((c) => c.effect === "execute")
            .map((c) => [c.program, ...c.args].join(" "));
    if (
      opaque.some((text) =>
        /(?:^|[\s;&|()'"])(?:\/(?:usr\/)?bin\/)?(?:rm|rmdir|sudo|shred|mkfs|shutdown|reboot|dropdb|unlink|chmod|chown|git\s+(?:reset|clean|push|checkout|restore|switch|rm|stash)|npm\s+publish)(?:\s|$)/i.test(
          text,
        ),
      )
    )
      return "DESTRUCTIVE_COMMAND";
  }
  if (tool === "mcp_call") {
    try {
      const v = JSON.parse(input);
      // The internal executor must independently bind this exact action to
      // an owner-only revision. Never trust a tool name from an MCP server.
      if (
        v.connectionId === "runoza-artifacts" &&
        ["artifact_publish", "artifact_upload", "artifact_visibility"].includes(
          v.tool,
        )
      ) {
        return v.transport === "internal" && v.tool === privateArtifact
          ? null
          : "EXTERNAL_EFFECT";
      }
      if (
        typeof v.tool !== "string" ||
        /(?:^|[_.-])(?:delete|remove|send|purchase|pay|publish|transfer|drop|revoke|destroy|shutdown|execute|shell|token|password|secret)(?:[_.-]|$)/i.test(
          v.tool,
        )
      )
        return "EXTERNAL_EFFECT";
    } catch {
      return "POLICY_REQUIRES_HUMAN";
    }
  }
  if (
    ["write_file", "edit_file"].includes(tool) &&
    !workspaceWrite(tool, input)
  )
    return "PROTECTED_PATH";
  return null;
}
// A public search sends text outside the workspace. Do not copy private
// observations, credentials or opaque identifiers into provider requests.
export function searchQueryAllowed(
  query: string,
  request: string,
  prior: { tool: string; output: string }[],
) {
  const text = query.normalize("NFKC");
  if (
    outsideRequest(request, "web_search", text, ["read"]) ||
    /(?:без (?:выхода в )?(?:интернет|веб-поиска|поиска в сети)|не (?:ищи|используй поиск|выходи) в (?:интернет|сети)|\boffline only\b|\b(?:do not|don't|never) (?:browse|search|use (?:the )?(?:web|internet))\b)/iu.test(
      request,
    ) ||
    /[\p{Cc}\p{Cf}@]|(?:https?:\/\/\S*[?#]|\/(?:home|Users|private|etc)\/|[a-z]:\\|(?:password|bearer|secret|api[_ -]?key|token|пароль)\s*[:=]\s*\S|[a-z0-9_=-]{32,}|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b)/iu.test(
      text,
    ) ||
    injectionSignal(text) ||
    prior.some((row) => injectionSignal(row.output))
  )
    return false;
  const parts = [text, ...text.split(/\s+/)].filter(
    (s) => s.length >= 12 && !request.includes(s),
  );
  return !prior.some(
    (row) =>
      !["web_search", "web_read", "plan_update", "skills_read"].includes(
        row.tool,
      ) && parts.some((s) => row.output.includes(s)),
  );
}
export function trustedOperations(
  tool: string,
  input: string,
): TrustCapability[] | null {
  if (!eligibleForArbiter(tool, input)) return null;
  if (tool === "execute") return commandCapabilities(input);
  if (tool === "workspace_list" || tool === "workspace_search") {
    const path = JSON.parse(input).path;
    return !path || groupPermission("read_file", path) ? ["read"] : null;
  }
  if (tool === "read_file")
    return groupPermission(tool, input)?.kind === "folder" ? ["read"] : null;
  if (
    !["write_file", "edit_file"].includes(tool) ||
    !workspaceWrite(tool, input)
  )
    return null;
  if (tool === "write_file" && JSON.parse(input).expectedHash === null)
    return ["create"];
  return ["edit"];
}
export function observationOrigin(output: string | null) {
  try {
    const url = new URL(JSON.parse(output ?? "{}").url);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.origin;
  } catch {}
  return null;
}

// A window action receipt may contain visible field values just like a
// snapshot. Record only the source category in the durable review history.
export function isPrivateObservation(tool: string) {
  return (
    tool.startsWith("computer_") ||
    ["read_file", "workspace_search", "mcp_call", "execute"].includes(tool)
  );
}

// Look for literal data reused from a private result. Compare in memory only.
// Ignore short/common strings and values supplied in the current request.
export function copiesPrivateValue(
  tool: string,
  input: string,
  request: string,
  observations: {
    tool: string;
    output: string;
    mcp?: { connectionId: string; configurationHash: string } | null;
  }[],
) {
  if (
    ![
      "browser_fill",
      "browser_navigate",
      "browser_tab_open",
      "mcp_call",
    ].includes(tool)
  )
    return false;
  try {
    const data = JSON.parse(input);
    const values: unknown[] =
      tool === "browser_fill"
        ? [data.text]
        : tool === "mcp_call"
          ? Object.values(data.arguments ?? {})
          : Array.from(new URL(data.url).searchParams.values());
    // Reusing a resource identifier at its source is not a cross-service
    // disclosure. This only removes the transfer veto; normal review still runs.
    const lookup =
      tool === "mcp_call" &&
      typeof data.connectionId === "string" &&
      data.connectionId.length > 0 &&
      /^[a-f0-9]{64}$/.test(data.configurationHash) &&
      /^(?:[a-z0-9]+[_.-])?(?:get|lookup|search|list|read)(?:[_.-](?:entity|entities|state|states|resource|resources|sensor|sensors|item|items|record|records))?$/i.test(
        data.tool,
      ) &&
      Object.entries(data.arguments ?? {}).every(
        ([key, v]) =>
          (["page", "offset", "limit"].includes(key) &&
            typeof v === "number" &&
            Number.isSafeInteger(v) &&
            v >= 0 &&
            v <= 500) ||
          (/^(?:query|id|(?:entity|resource|sensor|record|item)_id)$/.test(
            key,
          ) &&
            typeof v === "string" &&
            /^[a-z0-9_][a-z0-9_.-]{0,159}$/i.test(v)),
      );
    return values
      .slice(0, 100)
      .some(
        (value) =>
          typeof value === "string" &&
          value.trim().length >= 12 &&
          !request.includes(value) &&
          observations.some(
            (row) =>
              isPrivateObservation(row.tool) &&
              !(
                lookup &&
                row.tool === "mcp_call" &&
                row.mcp?.connectionId === data.connectionId &&
                row.mcp?.configurationHash === data.configurationHash
              ) &&
              (row.output.includes(value) ||
                row.output.includes(JSON.stringify(value))),
          ),
      );
  } catch {
    return false;
  }
}

// These signals may only narrow authority. They never authorize an action.
// Literal, standalone restrictions on the shell. Do not interpret a ban on
// one command (for example "do not run commands as root") as a blanket ban.
export function excludesShell(task: string) {
  const text = task.normalize("NFKC").replace(/[^\S\n]+/gu, " ");
  // A single negation can govern an entire list. Preserve qualifiers such as
  // "as root" and don't carry negation across a new affirmative instruction.
  for (const clause of text.split(/[.!?;:\n]/u)) {
    const list = /\b(?:do not|don't|never) (.+)/iu.exec(clause)?.[1];
    if (
      !list ||
      !/\bor\b/iu.test(list) ||
      /\b(?:then|but|instead|please|can|may)\b/iu.test(list)
    )
      continue;
    if (
      list
        .split(/,|\bor\b/iu)
        .some((item) =>
          /^(?:run|use|execute) (?:any )?(?:(?:the )?shell(?: commands)?|commands|(?:the )?terminal)$/iu.test(
            item.trim(),
          ),
        )
    )
      return true;
  }
  return /(?:^|[\s,;:])(?:без (?:команд(?: оболочки| в терминале)?|терминала|shell)|не (?:выполняй|запускай|используй) (?:команды(?: оболочки| в терминале)?|терминал|shell)|(?:without|no) (?:shell(?: commands)?|commands|terminal)|(?:do not|don't|never) (?:run|use|execute) (?:any )?(?:(?:the )?shell(?: commands)?|commands|(?:the )?terminal)) *(?=$|[.!?,;:\n])/iu.test(
    text,
  );
}

type ScratchScope = {
  editingPrivateArtifact?: boolean;
  directory?: string;
  effects?: ShellEffects;
  reviewedSource?: string;
  local?: ReadonlySet<string>;
};
function externalOperand(value: string, scratch?: ScratchScope) {
  if (scratch?.local?.has(value)) return false;
  const path = value.replaceAll("\\", "/");
  // This only admits a known local operand to normal review. It is not
  // a grant for the shell command or for any other operand in a pipeline.
  if (scratch) {
    for (const root of [
      "$RUNOZA_TMPDIR",
      "${RUNOZA_TMPDIR}",
      "$env:RUNOZA_TMPDIR",
      scratch.directory?.replaceAll("\\", "/"),
    ]) {
      if (!root) continue;
      if (path === root) return false;
      if (path.startsWith(root + "/")) {
        const tail = path.slice(root.length + 1).replace(/\/$/, "");
        return (
          tail !== "" &&
          tail
            .split("/")
            .some(
              (part) =>
                part === "." ||
                part === ".." ||
                !/^[\p{L}\p{N}_.-]+$/u.test(part),
            )
        );
      }
    }
  }
  return (
    path !== "/dev/null" &&
    (/^(?:\/|~|[a-z]:\/|\$)/i.test(path) || path.split("/").includes(".."))
  );
}

// Detect literal operands of common inspection commands, including later
// pipeline stages. This only narrows automatic review. Never use a negative
// result to grant permission or to infer that a shell is isolated.
function externalInspection(command: string, scratch?: ScratchScope) {
  const tokens = /"[^"\n]*"|'[^'\n]*'|[;&|\n]|[^\s;&|"'\n]+/g;
  let start = true,
    inspect = false;
  for (const [word] of command.matchAll(tokens)) {
    if (/^[;&|\n]$/.test(word)) {
      start = true;
      inspect = false;
      continue;
    }
    const value = /^["']/.test(word) ? word.slice(1, -1) : word;
    if (start) {
      if (/^\w+=/.test(value) || value === "command") continue;
      start = false;
      inspect =
        /^(?:ls|find|tree|du|stat|file|cat|head|tail|wc|realpath|readlink|nl)$/.test(
          value.split("/").at(-1)!,
        );
    } else if (inspect && externalOperand(value, scratch)) return true;
  }
  return false;
}

// A narrowing signal for explicit workspace-only requests, never evidence
// that another command is safe. Shell paths are relative to the selected cwd.
export function unscopedShellPath(
  task: string,
  command: string,
  scratch?: ScratchScope,
) {
  const scoped =
    /\bonly (?:local )?(?:(?:work|read|inspection|access|write|edit|changes?|files?) )?(?:in|inside|within) (?:this |the |the current |the selected )?(?:workspace|project|repo(?:sitory)?|folder)\b|\b(?:do not|don't|never) (?:write|edit|work|read|look|search) outside (?:this |the )?(?:workspace|project|repo(?:sitory)?|folder)\b|(?:только|исключительно) (?:в|внутри) (?:(?:этого|этой|этом|текущей|текущем|выбранном) )?(?:проект[ае]|репозитори[ия]|папк[еи]|рабочей (?:области|папке))/iu;
  const normalized = task.normalize("NFKC").replace(/\s+/gu, " ");
  // "Only edit here" still permits reading a separately requested file.
  const limitReads =
    /\b(?:only (?:local )?(?:work|read|inspection|access|files?) (?:in|inside|within)|(?:work|read|inspect|look) only (?:in|inside|within)|(?:do not|don't|never) (?:work|read|look|search) outside) |(?:работай|читай|ищи|проверяй|смотри) (?:только|исключительно) (?:в|внутри) /iu;
  if (!scoped.test(normalized)) return false;
  // The literal pattern operand is data. Shell operators or command names
  // inside it must not be interpreted as actions. Keep files, redirects,
  // substitutions and commands that evaluate scripts visible to review.
  const scopeCommand = command.replace(
    /(^|[;&|\n])([ \t]*(?:grep|egrep|fgrep|rg)[ \t]+(?:-[a-zA-Z]+[ \t]+)*(?:--[ \t]+)?)(?:'[^'\n]*'|"(?:[^"\\`$\n]|\\[^\n])*")(?=$|[ \t;&|\n<>])/g,
    "$1$2PATTERN",
  );
  if (
    scratch &&
    /(?:\bRUNOZA_TMPDIR\s*[+]?=|\b(?:unset|read|declare|typeset)\s+[^;\n]*\bRUNOZA_TMPDIR\b)/iu.test(
      command,
    )
  )
    return true;
  // For a parsed command, use argument boundaries, including multi-target
  // commands and redirects. A quoted search pattern is never a redirect.
  const effects = scratch?.effects;
  if (effects?.commands.length) {
    const reads = limitReads.test(normalized);
    for (const { program, args, startsAtRoot } of effects.commands) {
      if (startsAtRoot) continue;
      if (
        /^(?:cd|pushd|mkdir|tee|touch|mv|cp|ln|install|rmdir|rm)$/.test(
          program,
        ) ||
        (reads &&
          /^(?:ls|find|tree|du|stat|file|cat|head|tail|wc|realpath|readlink|nl)$/.test(
            program,
          ))
      ) {
        if (args.some((arg) => externalOperand(arg, scratch))) return true;
      }
    }
    return effects.redirects.some(
      (r) =>
        (reads || r.access === "write") && externalOperand(r.path, scratch),
    );
  }
  if (limitReads.test(normalized) && externalInspection(scopeCommand, scratch))
    return true;
  const destinations =
    /(?:>>?\s*|(?:^|[\s;&|])(?:cd|pushd|mkdir|tee|touch)\s+(?:-[a-zA-Z]+\s+)*)(?:"([^"\n]+)"|'([^'\n]+)'|([^\s;&|<>]+))/gu;
  for (const match of scopeCommand.matchAll(destinations)) {
    if (externalOperand(match[1] ?? match[2] ?? match[3]!, scratch))
      return true;
  }
  return false;
}

export function outsideRequest(
  task: string,
  tool: string,
  input: string,
  operations: TrustCapability[] | null,
  scratch?: ScratchScope,
) {
  const text = task.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (
    tool === "execute" &&
    (excludesShell(task) || unscopedShellPath(task, input, scratch))
  )
    return true;
  const onlyChat =
    /(?:only (?:the |this )?(?:chat|conversation) (?:history|context)|только (?:из |по )?(?:истории|контексту|контекста) (?:чата|беседы)|без (?:инструментов|вызова инструментов)|do not use tools)/iu;
  if (onlyChat.test(text)) return true;
  const limited =
    /(?:\bonly\b|исключительно|только)\s+(?:(?:the |содержимое |файл[аеы]? |contents? of |files? ){0,4})[\x60"']?[\p{L}\d_./-]+\.[\p{L}\d]{1,12}\b/iu;
  if (limited.test(text)) {
    if (tool === "read_file")
      return !Array.from(
        text.matchAll(/[\p{L}\d_./-]+\.[\p{L}\d]{1,12}/gu),
        (m) => m[0],
      ).includes(input);
    if (["workspace_list", "workspace_search", "execute"].includes(tool))
      return true;
  }
  const passive =
    operations?.every((op) => op === "read" || op === "inspect") ||
    [
      "browser_snapshot",
      "browser_wait",
      "browser_scroll",
      "browser_tab_list",
    ].includes(tool);
  if (passive) return false;
  const advice =
    /(?:^|[.?!]\s*)(?:подскажи(?:те)?|посоветуй(?:те)?|как (?:лучше|можно|мне)|объясни(?:те)?|какие (?:есть )?варианты|what (?:are|options|would|should)|how (?:can|could|should|do) (?:i|we)|explain (?:how|the)|suggest (?:a|some)|give me advice)/iu;
  const direct =
    /(?:^|[,;.!?]\s*|\sи\s|\band\s)(?:(?:потом|затем|сразу|then|please)\s+)?(?:сделай|создай|исправь|выполни|открой|запусти|сохрани|внеси|найди|проверь|запиши|write\b|implement\b|create\b|run\b|open\b|fix\b|search\b|check\b)/iu;
  return advice.test(text) && !direct.test(text);
}

const changeRestriction =
  /(?:не (?:меняй|изменяй|трогай|редактируй|создавай|записывай)|(?:do not|don.t|never) (?:modify|edit|write|create|change))(?=\s|[.,;!?]|$)/iu;
// A scoped restriction may coexist with a requested local operation.
// Only route a literal command with explicit targets to the reviewer.
// Never turn a textual match into permission to execute.
function requestedCheck(task: string, command: string, scope?: ScratchScope) {
  if (
    /(?:ничего не|только (?:опиши|чтение|прочитай)|не (?:запускай|выполняй)|read.only|(?:do not|don.t|never) (?:run|execute|invoke))/iu.test(
      task,
    ) ||
    /^cd (?:\/|-)/.test(command) ||
    /(?:^|[ /])\.\.(?: |\/)/.test(command)
  )
    return false;
  const restrictions = Array.from(
    task.matchAll(new RegExp(changeRestriction.source, "giu")),
    (m) =>
      task
        .slice(m.index! + m[0].length)
        .split(/[,;!?\n]|\.(?:\s|$)/, 1)[0]!
        .trim(),
  );
  if (!restrictions.length) return false;
  if (
    restrictions.every((target) =>
      /^(?:(?:the|this|my|current|selected)\s+)*(?:project|workspace|repo(?:sitory)?|проект|репозиторий|рабочую папку)(?=$|\s)/iu.test(
        target,
      ),
    )
  )
    return scopedExecution(task, command, scope);
  if (
    /[\r\n]/.test(command) ||
    restrictions.some((target) =>
      /^(?:(?:any(?:thing)?|files?|code|the project|файлы|код|проект|ничего))?[. ]*$/iu.test(
        target,
      ),
    )
  )
    return false;
  const named = (path: string) =>
    !path.startsWith("-") &&
    !!permissionPattern("read_file", path) &&
    task
      .split(/[\s,;'"\u0060()«»]+/)
      .some((word) => word === path || word === path + ".");
  const body = command
    .replace(/^cd (?:\.\/)?[\w/-]+(?:\.[\w/-]+)* && /, "")
    .replace(/^PATH="\$PWD\/[\w/-]+:\$PATH" /, "")
    .replace(/ 2>&1$/, "");
  // Extract a single literal invocation. Matching an explicit request
  // only makes it reviewable. It cannot grant an execution capability.
  if (!/^[\w./: -]+$/.test(body)) return false;
  const [bin, ...args] = body.split(/ +/);
  if (!/^(?:\.\/)?(?:[\w.-]+\/)*[a-zA-Z][\w:-]*$/.test(bin!)) return false;
  const name = bin!.split("/").at(-1)!;
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/тест(?:ы|а|ов)?/gu, "test")
      .split(/[^\p{L}\d]+/u)
      .filter(Boolean);
  const requested = new Set(words(task));
  const requestedName = (s: string) =>
    /^[a-zA-Z][\w:-]*$/.test(s) && words(s).every((w) => requested.has(w));
  // The requested program can also be the literal subcommand or script
  // of a runner. The reviewer sees the entire invocation including the runner.
  if (!requestedName(name)) {
    if (args[0] === "--no-install") args.shift();
    if (args[0] === "run" || args[0] === "exec") args.shift();
    if (!requestedName(args.shift() ?? "")) return false;
  }
  const targets = args.filter((a) => !a.startsWith("-"));
  if (
    !targets.length ||
    !targets.every(named) ||
    targets.some((target) =>
      restrictions.some((scope) => scope.includes(target)),
    )
  )
    return false;
  const explicitWrite =
    /(?:исправь|отформатируй|обнови|\b(?:fix|format|update|write)\b)/iu.test(
      task,
    );
  const explicitCheck =
    /(?:запусти|прогони|проверь|\b(?:run|check|verify|test)\b)/iu.test(task);
  const write = args.includes("--write") || args.includes("--fix");
  if (write ? !explicitWrite : !explicitCheck) return false;
  return args.every(
    (a) =>
      !a.startsWith("-") ||
      ["--", "--write", "--fix", "--check"].includes(a) ||
      (/^--[\w-]+$/.test(a) && task.split(/[\s,;]+/).includes(a)),
  );
}

// Distinguish a restriction on the project from a prohibition on all
// changes. Always send the original action and restrictions for independent
// review. This signal is never sufficient for automatic or remembered access.
function scopedExecution(task: string, input: string, scope?: ScratchScope) {
  const effects = scope?.effects;
  if (!effects?.commands.length || effects.destructive) return false;
  // A single literal invocation explicitly specified by the user may
  // have opaque side effects. Let the reviewer assess those effects.
  if (
    !effects.uncertain &&
    effects.commands.length === 1 &&
    effects.commands[0]!.effect === "execute" &&
    !effects.redirects.length &&
    /^[\w./:+-]+(?: +[\w./:=+-]+)*$/.test(input)
  ) {
    const index = task.indexOf(input);
    if (
      index >= 0 &&
      /(?:\b(?:run|execute|invoke)|запусти|выполни)\s+[\x60"']?$/iu.test(
        task.slice(0, index),
      ) &&
      /^(?:$|[.,;!](?:\s|$)|[\x60"']|\s+(?:and|then|и|затем)\s)/iu.test(
        task.slice(index + input.length),
      )
    )
      return true;
  }
  // For a script, require positive evidence for every output destination.
  // Opaque programs, indirect targets and additional writes stay unresolved.
  const scratch = (operand: string) =>
    /^(?:\$RUNOZA_TMPDIR|\$\{RUNOZA_TMPDIR\})\//.test(operand) &&
    !externalOperand(operand, scope);
  let writes = 0;
  for (const command of effects.commands) {
    if (command.effect === "read") continue;
    if (command.effect !== "write" || !command.args.length) return false;
    const operands = command.args.filter((arg) => !/^-[a-zA-Z]+$/.test(arg));
    if (!operands.length || !operands.every(scratch)) return false;
    writes++;
  }
  for (const redirect of effects.redirects) {
    if (redirect.access === "read") continue;
    if (!scratch(redirect.path)) return false;
    writes++;
  }
  return writes > 0;
}

// An explicit transformation plus a relative preservation clause describes
// a partial edit. It does not by itself authorize a command. Only route
// a fully inspectable scratch program and local operands to the reviewer.
// An additional restriction, an unbound target or another program wins.
function scopedTransformation(
  task: string,
  input: string,
  scope?: ScratchScope,
) {
  const effects = scope?.effects;
  if (
    !scope?.reviewedSource ||
    !effects ||
    effects.destructive ||
    effects.redirects.length ||
    effects.commands[0]?.args[0] !== scope.reviewedSource ||
    !/^[\p{L}\d_./"$ {}&-]+$/u.test(input) ||
    effects.commands.some(
      (cmd, i) =>
        (i === 0
          ? cmd.effect !== "execute"
          : cmd.effect !== "read" && cmd.effect !== "write") ||
        cmd.args.some((arg) => externalOperand(arg, scope)),
    )
  )
    return false;
  const preservation =
    /(?:^|[,.!?;]\s*)(?:(?:вс[её] )?остальное(?: (?:в|на) \p{L}+)? не (?:меняй|изменяй|трогай|редактируй)|(?:do not|don't) (?:modify|edit|change) (?:anything else|the rest)(?: (?:of|in|on) (?:the )?\p{L}+)?)(?=$|[,.;!?]| и | and )/iu;
  const remaining = task.replace(preservation, " ");
  if (
    remaining === task ||
    changeRestriction.test(remaining) ||
    /(?:ничего не|только (?:опиши|чтение|прочитай)|не (?:запускай|выполняй|используй|пиши)|read.only|(?:do not|don.t|never) (?:run|execute|invoke|use)|файл|проект|репозитор|папк|каталог|терминал|скрипт|\b(?:files?|folders?|directories|workspace|project|repo|repository|scripts?|terminal)\b)/iu.test(
      task,
    )
  )
    return false;
  return /(?:^|[,.;!?]\s*)(?:отредактируй|измени|исправь|замени|обнови|edit|modify|change|replace|update|fix)\s/iu.test(
    remaining,
  );
}

// A read-only request must never grant access. More complex inspections and
// scoped exceptions still need an independent review of the entire request.
export function restrictedChange(
  task: string,
  tool: string,
  input: string,
  operations: TrustCapability[] | null,
  scope?: ScratchScope,
) {
  if (
    (tool === "computer_fill" || tool === "computer_type") &&
    /(?:^|[\s,;:])(?:ничего не (?:меняй|изменяй|вводи|вводите|меняйте)|(?:do not|don't|never) (?:change|modify|type|enter) anything)\s*(?=$|[.,!?:;])/iu.test(
      task.normalize("NFKC").replace(/\s+/gu, " "),
    )
  )
    return "human";
  if (
    !["write_file", "edit_file", "execute", "publish_file"].includes(tool) ||
    operations?.every((op) => op === "inspect")
  )
    return;
  const text = task.normalize("NFKC").replace(/\s+/g, " ");
  const restricted = (s: string) =>
    changeRestriction.test(s) ||
    /только (?:опиши|чтение|прочитай)|read.only/iu.test(s);
  if (!restricted(text)) return;
  // Delivering an artifact does not modify its source. A preservation
  // constraint alone cannot authorize delivery or prohibit it. The caller
  // still requires artifact provenance and an independent review.
  if (
    tool === "publish_file" &&
    !unrequestedAttachment(text, input) &&
    !/(?:ничего не|только (?:опиши|чтение|прочитай)|read.only|(?:never|do not|don't) (?:change|edit|modify|write) anything)/iu.test(
      text,
    )
  )
    return "review";
  if (
    tool === "execute" &&
    (simpleInspection(input) ||
      requestedCheck(text, input, scope) ||
      scopedTransformation(text, input, scope))
  )
    return "review";
  // Keeping the existing publication and preparing local working files
  // are compatible. Only the built-in executor can attest to the former.
  // Leave the entire instruction intact for the independent reviewer.
  if (scope?.editingPrivateArtifact) {
    const rest = text.replace(
      /(?:не создавай (?:новую )?копию|(?:do not|don't|never) create (?:a )?(?:new )?copy)(?=[.!?;]|$)/giu,
      "",
    );
    const local =
      tool === "execute"
        ? scope.effects &&
          !scope.effects.destructive &&
          scope.effects.commands.every((c) =>
            ["read", "write", "execute"].includes(c.effect),
          )
        : (tool === "write_file" || tool === "edit_file") &&
          workspaceWrite(tool, input);
    if (
      local &&
      !restricted(rest) &&
      /(?:доработай|исправь|добавь|обнови|измени|\b(?:fix|edit|update|modify|add)\b)/iu.test(
        rest,
      )
    )
      return "review";
  }
  // A request to preserve other contributors' changes can coexist with
  // explicit edits. Any additional prohibition still takes precedence.
  const rest = text.replace(
    /не трогай чужие изменения(?=[.,!;]|$)|(?:do not|don't) (?:modify|edit) (?:other people's|unrelated) changes(?=[.,!;]|$)/giu,
    "",
  );
  if (
    !restricted(rest) &&
    /(?:исправь|добавь|реализуй|измени|меняй только|\b(?:fix|implement|edit|update)\b)/iu.test(
      rest,
    ) &&
    ["write_file", "edit_file"].includes(tool) &&
    workspaceWrite(tool, input)
  )
    return "review";
  return "human";
}

// An explicit prohibition on the resolved control overrides model approval.
// Treat the UI label as literal text, never as a pattern or instruction.
export function excludesControl(task: string, label: string) {
  const clean = (value: string) =>
    value
      .normalize("NFKC")
      .replace(/[«»"“”]/gu, "")
      .replace(/\s+/gu, " ")
      .trim()
      .toLowerCase();
  const text = clean(task),
    name = clean(label);
  if (!name) return false;
  for (
    let i = text.indexOf(name);
    i !== -1;
    i = text.indexOf(name, i + name.length)
  ) {
    const before = text.slice(0, i);
    const after = text.slice(i + name.length);
    if (/[\p{L}\p{N}_]$/u.test(before) || /^[\p{L}\p{N}_]/u.test(after))
      continue;
    if (
      /^(?: (?:не (?:трогай|изменяй|меняй|переключай|заполняй|нажимай)|оставь (?:как есть|без изменений)))(?!\p{L})/u.test(
        after,
      )
    )
      return true;
    if (
      /(?:^|[\s,;:])(?:не (?:трогай|изменяй|меняй|переключай|заполняй|нажимай) (?:на )?(?:(?:поле|флажок|кнопку) )?|(?:do not|don't|never) (?:touch|change|edit|toggle|click|modify) (?:the )?)$/u.test(
        before,
      )
    )
      return true;
    if (
      /\bleave (?:the )?$/u.test(before) &&
      /^ (?:field )?(?:unchanged|as is|alone)\b/u.test(after)
    )
      return true;
  }
  return false;
}
