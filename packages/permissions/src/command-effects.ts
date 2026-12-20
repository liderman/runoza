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
  startsAtRoot?: boolean;
};
export type ShellEffects = {
  commands: Invocation[];
  redirects: { path: string; access: "read" | "write" }[];
  uncertain: boolean;
  destructive: boolean;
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
      if (args.slice(i).some((arg) => /^--output(?:=|$)/.test(arg)))
        return "write";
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
// Resolve only single-assignment aliases of the host's scratch root. Only
// use these as operands in the scope check, never to rewrite a command or
// qualify for a remembered grant. Do not execute shell expansions.
function scratchAliases(root: Node) {
  const aliases = new Map<string, { value: string; after: number }>();
  const expansion =
    /^\$(?:\{([a-zA-Z_]\w*)\}|([a-zA-Z_]\w*))((?:\/[\p{L}\p{N}_.-]+)*\/?)$/u;
  const resolve = (node: Node) => {
    if (node.type === "raw_string") return;
    const match = expansion.exec(literal(node.text));
    if (!match) return;
    const name = match[1] ?? match[2]!;
    const suffix = match[3]!;
    if (suffix.split("/").some((part) => part === "." || part === "..")) return;
    if (name === "RUNOZA_TMPDIR") return "$RUNOZA_TMPDIR" + suffix;
    const alias = aliases.get(name);
    if (
      alias &&
      alias.after < node.startIndex &&
      alias.value.length + suffix.length <= 1024
    )
      return alias.value + suffix;
  };
  if (!root.text.includes("RUNOZA_TMPDIR")) return;
  const assignments = root.descendantsOfType("variable_assignment");
  if (!assignments.length || assignments.length > 32) return;
  // Ambiguous control flow, substitutions, shell state mutations or an
  // assignment scoped to one invocation invalidate the inference.
  if (
    root.descendantsOfType([
      "if_statement",
      "case_statement",
      "for_statement",
      "while_statement",
      "function_definition",
      "subshell",
      "command_substitution",
      "process_substitution",
      "arithmetic_expansion",
      "arithmetic_command",
      "unset_command",
      "declaration_command",
    ]).length ||
    root
      .descendantsOfType("command_name")
      .some(
        (n) =>
          n &&
          (!/^[\w./+-]+$/.test(n.text) ||
            /^(?:\.|eval|source|read|readarray|mapfile|let|trap|typeset|declare|export|unset|alias|printf|builtin)$/.test(
              n.text,
            )),
      ) ||
    root
      .descendantsOfType("expansion")
      .some((n) => n && !expansion.test(n.text))
  )
    return;
  const seen = new Set<string>();
  for (const assignment of assignments) {
    if (
      !assignment ||
      assignment.parent?.type !== "program" ||
      assignment.nextSibling?.type === "&"
    )
      return;
    const name = assignment.childForFieldName("name")?.text;
    const value = assignment.childForFieldName("value");
    if (
      !name ||
      !value ||
      !assignment.text.startsWith(name + "=") ||
      seen.has(name) ||
      ["RUNOZA_TMPDIR", "PWD", "OLDPWD", "IFS", "PATH", "CDPATH"].includes(name)
    )
      return;
    seen.add(name);
    const resolved = resolve(value);
    if (resolved)
      aliases.set(name, { value: resolved, after: assignment.endIndex });
  }
  return aliases.size ? resolve : undefined;
}
function invocation(
  n: Node,
  resolve?: (node: Node) => string | undefined,
): Invocation {
  const name = n.childForFieldName("name");
  const words = [
    literal(name?.text ?? ""),
    ...n
      .childrenForFieldName("argument")
      .filter((a) => a !== null)
      .map((a) => resolve?.(a) ?? literal(a.text)),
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
// The AST is evidence, never authority. Only the exact literal rule grammar
// may confer shell access. Unknown programs still go through normal review.
export async function analyzeShell(source: string): Promise<ShellEffects> {
  const result: ShellEffects = {
    commands: [],
    redirects: [],
    uncertain: true,
    destructive: false,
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
      const resolve = scratchAliases(root);
      const calls = nodes.map((n) => invocation(n, resolve));
      // Only a literal initial change to the inherited working directory
      // is a known no-op. No shell substitution is ever evaluated here.
      const first = nodes[0]!,
        call = calls[0]!;
      if (
        first.startIndex === source.length - source.trimStart().length &&
        call.program === "cd" &&
        /^cd[ \t]+(?:"(?:\$PWD|\$\{PWD\}|\$\(pwd\))"|\$PWD|\$\{PWD\}|\$\(pwd\))$/.test(
          first.text,
        )
      )
        call.startsAtRoot = true;
      result.commands = calls;
      result.uncertain =
        !!resolve ||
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
          path: resolve?.(target) ?? literal(target.text),
        });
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
    commands: e.commands.map(({ program, effect, dynamic, startsAtRoot }) => ({
      ...(startsAtRoot ? { startsAtRoot } : {}),
      program,
      effect,
      dynamic,
    })),
    redirects: e.redirects,
  };
}
