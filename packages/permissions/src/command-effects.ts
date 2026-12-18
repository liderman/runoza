import { createRequire } from "node:module";
import { Parser, Language, type Node } from "web-tree-sitter";

type Effect =
  | "read"
  | "write"
  | "remove"
  | "discard"
  | "network"
  | "execute"
  | "privileged";
type Invocation = {
  program: string;
  effect: Effect;
  args: string[];
  dynamic: boolean;
};
export type ShellEffects = {
  commands: Invocation[];
  redirects: { path: string; access: "read" | "write" }[];
  uncertain: boolean;
  destructive: boolean;
  maskedExit: boolean;
  display?: { command: string; head?: number; tail?: number };
};

let grammar: Promise<Language> | undefined;
async function loadGrammar() {
  await Parser.init();
  return Language.load(
    createRequire(import.meta.url).resolve(
      "tree-sitter-bash/tree-sitter-bash.wasm",
    ),
  );
}
function literal(text: string) {
  return text.replace(/^(['"])([\s\S]*)\1$/, "$2");
}
function executable(s: string) {
  return s.slice(s.lastIndexOf("/") + 1).toLowerCase();
}
const wrappers = new Set(["env", "exec", "command", "time", "nohup", "nice"]);
const destructive = new Set(["remove", "discard", "privileged"]);
function classify(program: string, args: string[]): Effect {
  switch (program) {
    case "git": {
      // Identify the verb before interpreting its operands. A filename,
      // pattern or commit message is not a second Git invocation.
      let i = 0;
      while (i < args.length && args[i]!.startsWith("-")) {
        const option = args[i++]!;
        if (option === "--") break;
        if (
          [
            "-C",
            "-c",
            "--git-dir",
            "--work-tree",
            "--namespace",
            "--config-env",
            "--super-prefix",
          ].includes(option)
        )
          i++;
      }
      const verb = args[i++];
      if (verb === "stash")
        return ["list", "show"].includes(args[i] ?? "") ? "read" : "discard";
      if (
        [
          "reset",
          "clean",
          "checkout",
          "restore",
          "switch",
          "rm",
          "rebase",
          "push",
        ].includes(verb ?? "")
      )
        return "discard";
      if (
        [
          "status",
          "log",
          "show",
          "diff",
          "grep",
          "ls-files",
          "rev-parse",
          "blame",
        ].includes(verb ?? "")
      )
        return "read";
      return "execute";
    }
    case "rm":
    case "unlink":
    case "rmdir":
    case "shred":
    case "dropdb":
    case "truncate":
      return "remove";
    case "sudo":
    case "su":
    case "doas":
    case "mkfs":
    case "shutdown":
    case "reboot":
    case "chmod":
    case "chown":
    case "dd":
      return "privileged";
    case "npm":
    case "yarn":
    case "pnpm":
      return args.includes("publish") ? "privileged" : "execute";
    case "find":
      return args.includes("-delete") ? "remove" : "execute";
    case "curl":
    case "wget":
    case "ssh":
    case "scp":
      return "network";
    case "mv":
    case "cp":
    case "touch":
    case "mkdir":
    case "tee":
      return "write";
    case "echo":
    case "printf":
    case "cat":
    case "ls":
    case "pwd":
    case "head":
    case "tail":
    case "wc":
    case "stat":
    case "grep":
    case "rg":
      return "read";
    default:
      return "execute";
  }
}
function invocation(n: Node): Invocation {
  const name = n.childForFieldName("name");
  const words = [
    literal(name?.text ?? ""),
    ...n
      .childrenForFieldName("argument")
      .filter((a) => a !== null)
      .map((a) => literal(a.text)),
  ];
  let program = executable(words.shift()!);
  while (wrappers.has(program) && words.length) {
    while (words.length && (/^[-]/.test(words[0]!) || /^\w+=/.test(words[0]!)))
      words.shift();
    program = executable(words.shift() ?? "");
  }
  const dynamic =
    !program ||
    /[\\'"$\x60]/.test(program) ||
    !!n.descendantsOfType([
      "expansion",
      "command_substitution",
      "process_substitution",
      "simple_expansion",
      "concatenation",
    ]).length;
  return { program, args: words, effect: classify(program, words), dynamic };
}
const check =
  /^(?:cargo|npm|pnpm|yarn|bun|npx|tsc|vitest|jest|mocha|pytest|mypy|eslint|prettier|make|gradlew?|mvn|dotnet)$/i;
function runner(c: Invocation) {
  if (
    c.args.some((a) => a === "--version" || a === "--help") ||
    (c.program === "cargo" &&
      ["tree", "metadata", "version"].includes(c.args[0] ?? "")) ||
    (c.program === "npm" &&
      ["ls", "list", "root", "view"].includes(c.args[0] ?? ""))
  )
    return false;
  return (
    check.test(c.program) ||
    (c.program === "go" && /^(?:test|build|vet)$/.test(c.args[0] ?? "")) ||
    (c.program === "node" && /^--(?:test|check)$/.test(c.args[0] ?? "")) ||
    (/^python3?$/.test(c.program) &&
      c.args[0] === "-m" &&
      /^(pytest|unittest)$/.test(c.args[1] ?? ""))
  );
}
// The AST is evidence, never authority. Only the exact literal rule grammar
// may confer shell access. Unknown programs still go through normal review.
export async function analyzeShell(source: string): Promise<ShellEffects> {
  const result: ShellEffects = {
    commands: [],
    redirects: [],
    uncertain: true,
    destructive: false,
    maskedExit: false,
  };
  if (!source.trim() || source.length > 65536 || source.includes("\0"))
    return result;
  const language = await (grammar ??= loadGrammar());
  const parser = new Parser().setLanguage(language);
  try {
    const tree = parser.parse(source);
    if (!tree) return result;
    try {
      const root = tree.rootNode;
      if (root.hasError) return result;
      const nodes = root.descendantsOfType("command").filter((n) => n !== null);
      if (!nodes.length || nodes.length > 256) return result;
      const calls = nodes.map(invocation);
      result.commands = calls;
      result.uncertain =
        calls.some(
          (c) =>
            c.dynamic ||
            /^(?:sh|bash|zsh|eval|xargs|pwsh|cmd|powershell|fish)$/.test(
              c.program,
            ),
        ) ||
        !!root.descendantsOfType([
          "function_definition",
          "for_statement",
          "while_statement",
          "if_statement",
          "case_statement",
        ]).length;
      result.destructive = calls.some((c) => destructive.has(c.effect));
      for (const r of root.descendantsOfType("file_redirect")) {
        if (!r) continue;
        const target = r.childForFieldName("destination");
        if (!target || /^\d*[<>]&\d+$/.test(r.text)) continue;
        result.redirects.push({
          access: /^\d*</.test(r.text) ? "read" : "write",
          path: literal(target.text),
        });
      }
      for (const [i, n] of nodes.entries()) {
        if (!runner(calls[i]!)) continue;
        let outer = n;
        while (
          outer.parent?.type === "list" &&
          outer.parent.endIndex === outer.endIndex
        )
          outer = outer.parent;
        if (outer.parent?.type === "redirected_statement") outer = outer.parent;
        const rest = source.slice(outer.endIndex);
        if (
          /^\s*(?:\|(?!\|)|;|\|\||\n)/.test(rest) &&
          rest.trim() !== ";" &&
          !/^\s*;\s*(\w+)=\$\?\s*;.*\bexit\s+["']?\$\1["']?\s*;?\s*$/.test(rest)
        )
          result.maskedExit = true;
        // A terminal display filter can be implemented by the renderer.
        // Never reinterpret scripts, substitutions, files or additional stages.
        if (
          outer.parent?.type === "pipeline" &&
          outer.parent.namedChildren[0]?.id === outer.id &&
          outer.parent.namedChildCount === 2 &&
          outer.parent.endIndex === source.trimEnd().length &&
          ["program", "list"].includes(outer.parent.parent?.type ?? "") &&
          !/[\n\r]/.test(source)
        ) {
          const m = /^\s*\|\s*(head|tail)(?:\s+-(?:n\s*)?(\d{1,5}))?\s*$/.exec(
            rest,
          );
          if (m && Number(m[2] ?? 10) > 0)
            result.display = {
              command: source.slice(0, outer.endIndex),
              [m[1]!]: Number(m[2] ?? 10),
            };
        }
      }
      return result;
    } finally {
      tree.delete();
    }
  } finally {
    parser.delete();
  }
}

export function reviewEffects(e: ShellEffects) {
  return {
    uncertain: e.uncertain,
    commands: e.commands.map(({ program, effect, dynamic }) => ({
      program,
      effect,
      dynamic,
    })),
    redirects: e.redirects,
  };
}
