import { cp, readdir, rm } from "node:fs/promises";
for (const root of ["apps", "packages"])
  for (const name of await readdir(root)) {
    if (root === "apps" && ["web", "desktop"].includes(name)) continue;
    await rm(`${root}/${name}/dist`, { recursive: true, force: true });
    await cp(`work/build/${root}/${name}/src`, `${root}/${name}/dist`, {
      recursive: true,
    });
    if (root === "packages" && (name === "agent" || name === "resources"))
      await cp("packages/agent/src/skills", `packages/${name}/dist/skills`, {
        recursive: true,
      });
    if (root === "packages" && name === "app")
      await cp("packages/app/src/widgets.css", "packages/app/dist/widgets.css");
    if (root === "packages" && name === "ui")
      await cp("packages/ui/src/assets", "packages/ui/dist/assets", {
        recursive: true,
      });
  }

await cp(
  "packages/resources/src/pdf-parser.mjs",
  "packages/resources/dist/pdf-parser.mjs",
);

// Runtime JSON assets must also be present in a clean, source-only build.
await cp(
  "packages/providers/src/models-dev.snapshot.json",
  "packages/providers/dist/models-dev.snapshot.json",
);
