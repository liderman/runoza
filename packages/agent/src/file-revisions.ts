// A revision belongs to the reader. A sibling's fresh read must never make
// an old edit valid. The executor checks the byte hash again at commit.
export class FileRevisions {
  private known = new Map<string, { sha: string; excerpts?: Set<string> }>();
  private key(owner: string | undefined, path: string) {
    return JSON.stringify([owner ?? null, path.replace(/^\.\//, "")]);
  }
  seen(owner: string | undefined, path: string, sha: string) {
    this.known.set(this.key(owner, path), { sha });
  }
  // Only snippets delivered to this caller can supply a revision for an
  // exact edit. A search must not turn a write into a whole-file overwrite.
  searched(
    owner: string | undefined,
    matches: readonly {
      path: string;
      sha256: string;
      text: string;
      clipped?: boolean;
    }[],
  ) {
    for (const { path, sha256, text, clipped } of matches) {
      const key = this.key(owner, path);
      let previous = this.known.get(key);
      if (previous?.sha !== sha256) {
        previous = { sha: sha256, excerpts: new Set() };
        this.known.set(key, previous);
      }
      if (!clipped) previous.excerpts?.add(text);
    }
  }
  resolve(owner: string | undefined, tool: string, args: unknown) {
    if (tool !== "edit_file" && tool !== "write_file") return args;
    const a = args as {
      path: string;
      expectedHash?: string | null;
      append?: boolean;
      offset?: number;
      oldText?: string;
    };
    const previous = this.known.get(this.key(owner, a.path));
    if (
      previous?.excerpts &&
      (a.expectedHash === undefined || a.expectedHash === previous.sha)
    ) {
      const fragment = a.oldText;
      if (tool === "edit_file" && fragment) {
        for (const text of previous.excerpts)
          if (text.includes(fragment))
            return { ...a, expectedHash: previous.sha };
      }
      throw Error("FILE_READ_REQUIRED");
    }
    if (a.expectedHash !== undefined) return a;
    if ((tool === "edit_file" || a.append || a.offset != null) && !previous)
      throw Error("FILE_READ_REQUIRED");
    return { ...a, expectedHash: previous?.sha ?? null };
  }
}
export type OutputView = { head?: number; tail?: number };
export function displayOutput(
  text: string,
  view: OutputView | undefined,
  id: string,
) {
  if (!view?.head && !view?.tail) return text;
  const lines = text.replace(/\n$/, "").split("\n");
  const head = view.head ?? 0,
    tail = view.tail ?? 0;
  const skipped = lines.length - head - tail;
  if (skipped <= 0) return text;
  const notice = `[Omitted ${skipped} lines. Full output: history_read actionId=${id}]`;
  return [
    ...lines.slice(0, head),
    notice,
    ...lines.slice(lines.length - tail),
  ].join("\n");
}
