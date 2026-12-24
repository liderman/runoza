import {
  permissionPattern,
  groupPermission,
  type TrustCapability,
} from "@runoza/contracts";

type Pipeline = { commands: string[][] };
type Chain = { pipelines: Pipeline[] };

// Deliberately parse only literal words, simple quotes, pipelines and &&.
// Reject expansions, redirection, comments, background jobs and control flow.
export function parseInspectionChain(source: string): Chain | null {
  if (source.length > 65536 || /[\x00-\x1f\x7f`$\\!<>;#(){}*?~%]/.test(source))
    return null;
  const token = / +|&&|\||"[^"]+"|'[^']+'|[\p{L}\p{M}\p{N}_.+\/-]+/uy;
  const pipelines: Pipeline[] = [{ commands: [[]] }];
  let command = pipelines[0]!.commands[0]!;
  let spaced = true;
  while (token.lastIndex < source.length) {
    const value = token.exec(source)?.[0];
    if (!value) return null;
    if (value.startsWith(" ")) {
      spaced = true;
      continue;
    }
    if (value === "&&" || value === "|") {
      if (!command.length) return null;
      command = [];
      if (value === "&&") pipelines.push({ commands: [command] });
      else pipelines.at(-1)!.commands.push(command);
      spaced = true;
      continue;
    }
    if (!spaced) return null;
    const word = /^['"]/.test(value) ? value.slice(1, -1) : value;
    if (!/^[\p{L}\p{M}\p{N}_.+\/-][\p{L}\p{M}\p{N}_.+\/ -]*$/u.test(word))
      return null;
    command.push(word);
    spaced = false;
  }
  return command.length ? { pipelines } : null;
}
function literalPath(value: string) {
  return (
    value === "." ||
    value === "./" ||
    (!value.startsWith("-") &&
      groupPermission("read_file", value)?.kind === "folder")
  );
}
function classify(words: string[]): TrustCapability | null {
  const [name, ...args] = words;
  const line = words.join(" ");
  if (words.every((w) => !w.includes(" "))) {
    if (
      /^(?:npm (?:test|run (?:build|test|lint|check))|cargo (?:build|check|test)|go test|pytest)$/.test(
        line,
      )
    )
      return "build";
    if (
      /^(?:npm ci --ignore-scripts|pnpm install --frozen-lockfile --ignore-scripts|cargo fetch --locked)$/.test(
        line,
      )
    )
      return "install";
    if (
      /^git (?:status|diff|log|show|ls-files)(?: --(?:short|stat|name-only|cached|staged|oneline|no-color))*$/.test(
        line,
      )
    )
      return "inspect";
  }
  if (name === "pwd" && !args.length) return "inspect";
  if (name === "grep") {
    let i = 0;
    while (i < args.length && /^-[FinvwxclhH]+$/.test(args[i]!)) i++;
    // Require a pattern and explicit local paths. Never authorize recursion,
    // option operands, stdin, pattern files or implicit path discovery here.
    return i + 1 < args.length &&
      !args[i]!.startsWith("-") &&
      args.slice(i + 1).every((p) => p !== "." && p !== "./" && literalPath(p))
      ? "inspect"
      : null;
  }
  if (name === "cd" && args.length === 1 && literalPath(args[0]!))
    return "inspect";
  if (
    name === "node" &&
    args.length === 2 &&
    args[0] === "--check" &&
    literalPath(args[1]!)
  )
    return "inspect";
  if (!["ls", "cat", "head", "tail", "wc"].includes(name!)) return null;
  return args.every((a) =>
    a.startsWith("-") ? /^-(?:[lahSncrw]+|[0-9]+)$/.test(a) : literalPath(a),
  )
    ? "inspect"
    : null;
}
export function commandCapabilities(source: string): TrustCapability[] | null {
  const tree = parseInspectionChain(source);
  if (!tree) return null;
  const required = new Set<TrustCapability>();
  for (const { commands } of tree.pipelines) {
    for (const words of commands) {
      const capability = classify(words);
      if (
        !capability ||
        (commands.length > 1 && (capability !== "inspect" || words[0] === "cd"))
      )
        return null;
      required.add(capability);
    }
  }
  return [...required];
}

// Deliberately separate from remembered grants. Only recognize fixed read
// forms, even inside a pipeline. Preserve quoted flags and reject expansions.
export function simpleInspection(source: string) {
  return inspection(source, inspectionWords);
}

// Scheduling only. This never grants access. Git may refresh its index or
// invoke an external diff driver. On a desktop the shell may be PowerShell,
// so require literal arguments without POSIX-only redirects or globbing.
export function concurrentInspection(source: string, portable: boolean) {
  if (portable && !parseInspectionChain(source)) return false;
  return inspection(
    source,
    (words) => words[0] !== "git" && inspectionWords(words),
  );
}

function inspection(source: string, accepts: (words: string[]) => boolean) {
  if (source.length > 65536 || /[\x00-\x1f\x7f$\x60]/.test(source))
    return false;
  const token =
    / +|&&|\||(?:2>\/dev\/null|2>&1)(?= |$)|"[^"]*"|'[^']*'|(?:HEAD:)?[\p{L}\p{M}\p{N}_.,+/*-]+/uy;
  let words: string[] = [];
  let spaced = true;
  while (token.lastIndex < source.length) {
    const t = token.exec(source)?.[0];
    if (!t) return false;
    if (t.startsWith(" ")) {
      spaced = true;
      continue;
    }
    if (t === "&&" || t === "|") {
      if (!accepts(words)) return false;
      words = [];
      spaced = true;
      continue;
    }
    if (!spaced) return false;
    spaced = false;
    if (t === "2>&1" || t === "2>/dev/null") {
      if (!words.length) return false;
      continue;
    }
    if (/^["']/.test(t)) {
      const word = t.slice(1, -1);
      if (/\\(?!\|)/.test(word)) return false;
      words.push(word);
    } else words.push(t);
  }
  return accepts(words);
}

function inspectionWords(words: string[]) {
  const [name, ...args] = words;
  const local = (path: string) =>
    (path === "." ||
      path === "./" ||
      (!!permissionPattern("read_file", path) && !path.startsWith("-"))) &&
    !path.startsWith("*") &&
    !path.includes("**");
  switch (name) {
    case "cd":
      return (
        args.length === 1 &&
        !args[0]!.startsWith("-") &&
        !args[0]!.includes("*")
      );
    case "echo":
      return args.every((a) => a === "---" || /^[\p{L}\p{N}_. ]+$/u.test(a));
    case "git": {
      // Only local, literal pathspecs and a fixed revision. No external diff
      // switches, output files, arbitrary revisions or pathspec magic.
      const file = (path: string) =>
        !path.includes("*") &&
        !path.includes(":") &&
        !path.includes(" ") &&
        local(path);
      if (args[0] === "show")
        return (
          args.length === 2 &&
          args[1]!.startsWith("HEAD:") &&
          file(args[1]!.slice(5))
        );
      if (args[0] === "diff") {
        let paths = false;
        for (const arg of args.slice(1)) {
          if (!paths && arg === "--") {
            paths = true;
            continue;
          }
          if (
            !paths &&
            /^(?:HEAD|--(?:stat|check|name-only|cached|staged|no-color|numstat|shortstat))$/.test(
              arg,
            )
          )
            continue;
          if (!file(arg)) return false;
          paths = true;
        }
        return true;
      }
      return (
        /^(?:status(?: --(?:short|porcelain))*|log --oneline -1)$/.test(
          args.join(" "),
        ) && args.every((a) => !a.includes(" "))
      );
    }
    case "find":
      return (
        !!args[0] &&
        local(args[0]) &&
        args.slice(1).length > 0 &&
        args.length % 3 === 0 &&
        args
          .slice(1)
          .every((a, i) =>
            i % 3 === 0
              ? a === "-name"
              : i % 3 === 1
                ? /^[\w.*-]+$/.test(a)
                : a === "-o",
          )
      );
    case "sed":
      return (
        args[0] === "-n" &&
        /^\d+(?:,\d+)?p$/.test(args[1] ?? "") &&
        args.length > 2 &&
        args.slice(2).every(local)
      );
    case "grep": {
      let i = 0;
      while (i < args.length && /^-[rRFinvwxclhHE]+$/.test(args[i]!)) i++;
      return (
        !!args[i] && !args[i]!.startsWith("-") && args.slice(i + 1).every(local)
      );
    }
    case "ls":
    case "pwd":
    case "head":
    case "tail":
    case "cat":
    case "wc":
      return args.every((a) =>
        a.startsWith("-") ? /^-(?:[lahSncrw]+|[0-9]+)$/.test(a) : local(a),
      );
    default:
      return false;
  }
}
