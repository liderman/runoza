import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
if (process.platform === "darwin") {
  const mode = process.argv[2] ?? "build";
  const fixtures = new Map([
    ["--test", "Fixture"],
    ["--panel", "Panel"],
    ["--panel-live", "PanelLive"],
    ["--capture", "Capture"],
    ["--live", "Live"],
    ["--navigation", "Navigation"],
  ]);
  const test = fixtures.get(mode);
  if (!test && mode !== "build") throw Error("Unknown computer test");
  const dir = "work/computer/src-" + (test ?? "release");
  const main = dir + "/main.swift";
  const source = "apps/desktop/native/Computer.swift";
  const support = [
    "Windows",
    "Language",
    "Visual",
    "Input",
    "Observation",
    "FilePanels",
  ].map((name) => "apps/desktop/native/" + name + ".swift");
  if (test) support.push("tests/native/Locales.swift");
  const dest = test
    ? "work/computer/" +
      (test === "Fixture" ? "fixture" : "check-" + test.toLowerCase())
    : "apps/desktop/dist/runoza-computer";
  const clt = "/Library/Developer/CommandLineTools";
  const standalone =
    !process.env.DEVELOPER_DIR && existsSync(clt + "/usr/bin/swiftc");
  const sdk = standalone
    ? clt + "/SDKs/MacOSX.sdk"
    : execFileSync("xcrun", ["--sdk", "macosx", "--show-sdk-path"], {
        encoding: "utf8",
      }).trim();
  mkdirSync(dir, { recursive: true });
  mkdirSync("apps/desktop/dist", { recursive: true });
  writeFileSync(
    main,
    readFileSync(source, "utf8") +
      "\n" +
      (test
        ? readFileSync("tests/native/Computer" + test + ".swift", "utf8")
        : ""),
  );
  execFileSync(
    standalone ? clt + "/usr/bin/swiftc" : "swiftc",
    [
      "-sdk",
      sdk,
      "-module-cache-path",
      "work/computer/modules",
      "-target",
      (process.arch === "arm64" ? "arm64" : "x86_64") + "-apple-macosx14.0",
      ...(test ? ["-D", "FIXTURE"] : []),
      ...support,
      main,
      "-o",
      dest,
    ],
    {
      stdio: "inherit",
      env: standalone ? { ...process.env, DEVELOPER_DIR: clt } : process.env,
    },
  );
  if (test && !process.argv.includes("--compile-only"))
    execFileSync(resolve(dest), { stdio: "inherit", timeout: 60000 });
}
