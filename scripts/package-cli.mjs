import { bundleNotices } from "./bundle-notices.mjs";
import { rolldown } from "rolldown";
import { mkdir, chmod, readFile, writeFile, copyFile } from "node:fs/promises";
import { builtinModules } from "node:module";
const { engines } = JSON.parse(await readFile("package.json", "utf8"));
await mkdir("work/cli", { recursive: true });
const bundle = await rolldown({
  input: "scripts/runoza.mjs",
  platform: "node",
  external: builtinModules.flatMap((name) => [name, "node:" + name]),
});
try {
  const output = await bundle.write({
    file: "work/cli/runoza.mjs",
    format: "esm",
    codeSplitting: false,
  });
  await bundleNotices(output, "work/cli/third-party");
  await copyFile("LICENSE", "work/cli/LICENSE");
} finally {
  await bundle.close();
}
await chmod("work/cli/runoza.mjs", 0o700);
await writeFile(
  "work/cli/README.txt",
  `Runóza CLI requires Node.js ${engines.node}.\nRun node runoza.mjs --help from this directory.\nNo project checkout or npm install is required at runtime.\n`,
);
console.log("Created work/cli/runoza.mjs");
