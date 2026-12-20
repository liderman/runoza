// Separate watchdog: parent disconnect, cancel or timeout kills the command group.
const { spawn } = require("node:child_process");
let child,
  finished = false,
  timer;
function stop() {
  if (!child) return;
  try {
    if (process.platform === "win32")
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    else process.kill(-child.pid, "SIGKILL");
  } catch {}
}
process.on("disconnect", () => {
  stop();
  process.exit(1);
});
process.on("message", (message) => {
  if (message.cancel) {
    stop();
    return;
  }
  if (child) return;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) =>
        !/TOKEN|SECRET|PASSWORD|API_KEY|CREDENTIAL|ELECTRON_RUN_AS_NODE/i.test(
          k,
        ),
    ),
  );
  const started = performance.now();
  child = spawn(
    process.platform === "win32" ? "powershell.exe" : "/bin/sh",
    process.platform === "win32"
      ? ["-NoProfile", "-Command", message.command]
      : [
          "-c",
          // Parse the entire script before executing even the first line.
          // PowerShell parses its -Command input as a single script block.
          'if ! /bin/sh -n -c "$1"; then echo "SHELL_SYNTAX. Nothing executed. Correct the shell syntax and supply tool options as separate fields." >&2; exit 2; fi\nexec /bin/sh -c "$1"',
          "/bin/sh",
          message.command,
        ],
    {
      cwd: message.root,
      env,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "",
    failure;
  timer = setTimeout(() => {
    failure ??= "EXECUTION_TIMEOUT";
    stop();
  }, message.timeoutMs);
  const data = (b) => {
    output += b.toString();
    if (output.length > 262144) {
      failure ??= "EXECUTION_OUTPUT_LIMIT";
      stop();
    }
  };
  child.stdout.on("data", data);
  child.stderr.on("data", data);
  const done = (error, code) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (process.connected)
      process.send(
        {
          error,
          output,
          exitCode: code ?? 1,
          durationMs: Math.round(performance.now() - started),
        },
        () => process.exit(0),
      );
    else process.exit(1);
  };
  child.on("error", () => done("EXECUTION_UNKNOWN"));
  child.on("close", (code) => done(failure, code));
});
