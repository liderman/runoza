import { randomUUID } from "node:crypto";
import type { TerminalConnection, CommandResult } from "./index.ts";
import { ExecutionError } from "./index.ts";

// The worker compiles the fixed file protocol once. Input frames contain
// data only. No shell is exposed to file names, search terms or file bytes.
const worker = String.raw`
import sys,os,base64,json,io,contextlib,select
tag=sys.argv[1]
print("ready-"+tag)
source=compile(base64.b64decode(sys.stdin.readline()),"files","exec")
print("loaded-"+tag)
while select.select([sys.stdin],[],[],60)[0]:
 line=sys.stdin.readline()
 if not line:break
 sys.argv=["files",line.strip()]
 output=io.StringIO()
 status=0
 with contextlib.redirect_stdout(output),contextlib.redirect_stderr(output):
  try:exec(source,{})
  except SystemExit as error:status=int(error.code or 0)
  except Exception as error:
   status=1
   print(type(error).__name__,str(error))
 print(tag+":"+str(status)+":"+base64.b64encode(output.getvalue().encode()).decode())
`;
type Host = {
  start(signal: AbortSignal): Promise<string>;
  attach(
    id: string,
    output: (text: string) => void,
    closed: () => void,
    signal: AbortSignal,
  ): Promise<TerminalConnection>;
  close(id: string): Promise<void>;
  check(): Promise<void>;
};
export class FileSession {
  private pipe?: TerminalConnection;
  private waiting?: {
    resolve: (text: string) => void;
    reject: (error: Error) => void;
  };
  private tag = "";
  private buffer = "";
  private id?: string;
  private lifetime?: AbortController;
  private queue = Promise.resolve();
  private unsupported = false;
  constructor(private host: Host) {}
  private receive(text: string) {
    this.buffer += text;
    if (this.buffer.length > 3200000) {
      void this.close();
      return;
    }
    let n: number;
    while ((n = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, n).replace(/\r/g, "");
      this.buffer = this.buffer.slice(n + 1);
      if (
        !line.endsWith("ready-" + this.tag) &&
        line !== "loaded-" + this.tag &&
        !line.startsWith(this.tag + ":")
      )
        continue;
      this.waiting?.resolve(line);
      this.waiting = undefined;
    }
  }
  private exchange(data: string, signal: AbortSignal) {
    signal.throwIfAborted();
    return new Promise<string>((resolve, reject) => {
      const abort = () => reject(new ExecutionError("EXECUTION_UNKNOWN"));
      const reset = () => signal.removeEventListener("abort", abort);
      this.waiting = {
        resolve: (text) => {
          reset();
          resolve(text);
        },
        reject: (e) => {
          reset();
          reject(e);
        },
      };
      signal.addEventListener("abort", abort, { once: true });
      const pipe = this.pipe!;
      const send = async () => {
        // The worker reads one newline-delimited payload. Split only the
        // transport frames so a resource never becomes a large argv or WS frame.
        const frame = 64 * 1024;
        for (let i = 0; i < data.length; i += frame) {
          signal.throwIfAborted();
          if (this.pipe !== pipe) throw new ExecutionError("EXECUTION_UNKNOWN");
          await pipe.input(
            data.slice(i, i + frame) + (i + frame >= data.length ? "\n" : ""),
          );
        }
      };
      send().catch(abort);
    });
  }
  async close() {
    const id = this.id;
    this.id = undefined;
    this.waiting?.reject(new ExecutionError("EXECUTION_UNKNOWN"));
    this.waiting = undefined;
    this.lifetime?.abort();
    this.pipe?.disconnect();
    this.pipe = undefined;
    this.buffer = "";
    if (id) await this.host.close(id).catch(() => {});
  }
  private async connect(program: string, signal: AbortSignal) {
    const boot = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
    const id = await this.host.start(boot);
    this.id = id;
    this.lifetime = new AbortController();
    this.tag = randomUUID();
    this.pipe = await this.host.attach(
      id,
      (t) => {
        if (id === this.id) this.receive(t);
      },
      () => {
        if (id === this.id) void this.close();
      },
      this.lifetime.signal,
    );
    const launcher = Buffer.from(worker).toString("base64");
    await this.exchange(
      "stty raw -echo && exec python3 -I -u -c 'import base64;exec(base64.b64decode(\"" +
        launcher +
        "\"))' " +
        this.tag,
      boot,
    );
    const ack = await this.exchange(program, boot);
    if (ack !== "loaded-" + this.tag)
      throw new ExecutionError("EXECUTION_UNKNOWN");
  }
  run(program: string, payload: string, signal: AbortSignal) {
    const next = this.queue.then(
      async (): Promise<CommandResult | undefined> => {
        if (this.unsupported) return;
        signal.throwIfAborted();
        await this.host.check();
        if (!this.pipe) {
          try {
            await this.connect(program, signal);
          } catch {
            await this.close();
            signal.throwIfAborted();
            // Only fallback BEFORE dispatch. Never replay an uncertain write.
            this.unsupported = true;
            return;
          }
        }
        await this.host.check();
        try {
          const reply = await this.exchange(
            payload,
            AbortSignal.any([signal, AbortSignal.timeout(60000)]),
          );
          const [tag, status, b64] = reply.split(":");
          if (tag !== this.tag || !status || b64 === undefined)
            throw new ExecutionError("EXECUTION_UNKNOWN");
          return {
            exitCode: Number(status),
            output: Buffer.from(b64, "base64").toString("utf8"),
          };
        } catch {
          await this.close();
          signal.throwIfAborted();
          throw new ExecutionError("EXECUTION_UNKNOWN");
        }
      },
    );
    this.queue = next.then(
      () => {},
      () => {},
    );
    return next;
  }
}
