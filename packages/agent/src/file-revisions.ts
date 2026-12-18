// A revision belongs to the reader. A sibling's fresh read must never make
// an old edit valid. The executor checks the byte hash again at commit.
export class FileRevisions {
  private known = new Map<string, string>();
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
      append?: boolean;
      offset?: number;
    };
    if (a.expectedHash !== undefined) return a;
    const previous = this.known.get(this.key(owner, a.path));
    if ((tool === "edit_file" || a.append || a.offset != null) && !previous)
      throw Error("FILE_READ_REQUIRED");
    return { ...a, expectedHash: previous ?? null };
  }
}
export type OutputView = { head?: number; tail?: number };
export function displayOutput(
  text: string,
  view: OutputView | undefined,
  id: string,
  pipe?: OutputView,
) {
  if (!view?.head && !view?.tail && !pipe) return text;
  const lines = text.replace(/\n$/, "").split("\n");
  // Apply the terminal filter first and the requested view second. Count
  // real lines only, so one filter never consumes another filter's notice.
  const start = pipe?.tail ? Math.max(0, lines.length - pipe.tail) : 0;
  const end = pipe?.head ? Math.min(lines.length, pipe.head) : lines.length;
  const head = view?.head ?? 0,
    tail = view?.tail ?? 0;
  const crop = head + tail > 0 && head + tail < end - start;
  if (!crop && start === 0 && end === lines.length) return text;
  const firstEnd = crop ? start + head : end;
  const lastStart = crop ? end - tail : end;
  const skipped = start + (lastStart - firstEnd) + lines.length - end;
  const notice = `[Omitted ${skipped} lines. Full output: history_read actionId=${id}]`;
  const first = lines.slice(start, firstEnd);
  const last = lines.slice(lastStart, end);
  return start && !crop
    ? [notice, ...first].join("\n")
    : [...first, notice, ...last].join("\n");
}
