// A revision belongs to the reader. A sibling's fresh read must never make
// an old edit valid. The executor checks the byte hash again at commit.
export class FileRevisions {
  private known = new Map<string, string>();
  private disposable = new Map<string, string>();
  private key(owner: string | undefined, path: string) {
    return JSON.stringify([owner ?? null, path.replace(/^\.\//, "")]);
  }
  seen(owner: string | undefined, path: string, sha: string) {
    this.known.set(this.key(owner, path), sha);
  }
  resolve(owner: string | undefined, tool: string, args: unknown) {
    if (tool !== "edit_file" && tool !== "write_file") return args;
    const a = args as {
      path: string;
      expectedHash?: string | null;
      temporary?: boolean;
      append?: boolean;
      offset?: number;
    };
    if (a.temporary && (a.expectedHash != null || a.append || a.offset != null))
      throw Error("TEMP_CREATE_ONLY");
    if (a.expectedHash !== undefined) return a;
    const previous = this.known.get(this.key(owner, a.path));
    if ((tool === "edit_file" || a.append || a.offset != null) && !previous)
      throw Error("FILE_READ_REQUIRED");
    return { ...a, expectedHash: a.temporary ? null : (previous ?? null) };
  }
  created(path: string, hash: string) {
    this.disposable.set(path, hash);
  }
  // Cleanup has no authority over later versions, even on the same path.
  async cleanup(remove: (path: string, hash: string) => Promise<void>) {
    const retained: string[] = [];
    for (const [path, hash] of this.disposable) {
      try {
        await remove(path, hash);
      } catch {
        retained.push(path);
      }
    }
    this.disposable.clear();
    return retained;
  }
}
export type OutputView = { head?: number; tail?: number };
export function displayOutput(
  text: string,
  view: OutputView | undefined,
  id: string,
) {
  if (!view || (!view.head && !view.tail)) return text;
  const lines = text.replace(/\n$/, "").split("\n");
  const head = view.head ?? 0,
    tail = view.tail ?? 0;
  if (head + tail >= lines.length) return text;
  return [
    ...lines.slice(0, head),
    "[Omitted " +
      (lines.length - head - tail) +
      " lines. Full output: history_read actionId=" +
      id +
      "]",
    ...(tail ? lines.slice(-tail) : []),
  ].join("\n");
}
