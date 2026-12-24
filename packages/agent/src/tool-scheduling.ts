import { concurrentInspection } from "@runoza/permissions";

// Pi preserves model order for batches with dependent calls. Across actors
// guard the shared workspace as well. Never gate a mailbox on its own child.
const reads = new Set([
  "workspace_list",
  "workspace_search",
  "read_file",
  "history_read",
  "files_list",
  "files_search",
  "files_read",
  "skills_search",
  "skills_read",
  "skills_resource",
  "tools_search",
  "mcp_search",
  "mcp_schema",
  "web_search",
  "web_read",
  "analyze_image",
]);
export function parallelTool(name: string, args?: unknown, desktop = false) {
  if (name === "execute") {
    const command = (args as { command?: unknown } | undefined)?.command;
    return (
      typeof command === "string" && concurrentInspection(command, desktop)
    );
  }
  return reads.has(name) || name === "run_skill" || name === "run_subagent";
}
export class ToolScheduler {
  private writer = Promise.resolve();
  private readers = new Set<Promise<void>>();
  private lanes = Array.from({ length: 8 }, () => Promise.resolve());
  private lane = 0;
  constructor(private readonly desktop = false) {}

  dispatch<T>(name: string, work: () => Promise<T>, args?: unknown) {
    const read =
      reads.has(name) ||
      (name === "execute" && parallelTool(name, args, this.desktop));
    const index = this.lane++ % this.lanes.length;
    const prerequisites = read
      ? [this.writer, this.lanes[index]!]
      : [this.writer, ...this.readers];
    const pending = Promise.all(prerequisites).then(work);
    const done = pending.then(
      () => {},
      () => {},
    );
    if (read) {
      this.lanes[index] = done;
      this.readers.add(done);
      void done.then(() => this.readers.delete(done));
    } else this.writer = done;
    return pending;
  }
}
