import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { locales } from "./src/locales.ts";

const root = new URL("../", import.meta.url);
const source = (path) => readFileSync(new URL(path, root), "utf8");
const release = JSON.parse(source("website/src/release.json"));
const quickStart = source("README.md")
  .split("## Quick start")[1]
  .split("### Start using")[0];
const commands = [...quickStart.matchAll(/^```sh\n[^]*?^```/gm)].map(
  (match) => match[0],
);
if (commands.length !== 2 || !commands[1].includes("SHA256SUMS.txt"))
  throw Error("Check README installation commands before publishing.");
const upgrade = source("docs/releases.md")
  .split("## Deploy or upgrade")[1]
  .match(/^   ```sh\n[^]*?^   ```/m)[0]
  .replace(/^   /gm, "");
const target = fileURLToPath(new URL("./src/content/docs/", import.meta.url));
const guides = (lang) =>
  readdirSync(new URL("docs/site/" + lang + "/", root))
    .filter((file) => file.endsWith(".md"))
    .sort();
const expected = guides("en");
for (const [lang, config] of Object.entries(locales)) {
  const files = guides(lang);
  if (files.join() !== expected.join())
    throw Error("Missing guide translation for " + lang);
  const out = join(target, config.prefix, "docs");
  mkdirSync(out, { recursive: true });
  for (const old of readdirSync(out)) {
    if (old.endsWith(".md") && !files.includes(old)) rmSync(join(out, old));
  }
  for (const file of files) {
    const markdown = source("docs/site/" + lang + "/" + file)
      .replaceAll("{{release}}", release.tag)
      .replace("<!-- install -->", () => commands.join("\n\n"))
      .replace("<!-- upgrade -->", () => upgrade)
      .replaceAll("](guide:", "](" + config.prefix + "docs/");
    writeFileSync(join(out, file), markdown);
  }
}
