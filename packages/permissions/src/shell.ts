import { groupPermission, type TrustCapability } from "@runoza/contracts";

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
