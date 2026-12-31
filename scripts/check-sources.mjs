import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync, lstatSync } from "node:fs";

// In a checkout, include new source files but respect local ignores. Exported
// source archives have no index, so inspect their source directories directly.
const checkout = existsSync(".git");
const files = checkout
  ? execFileSync(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      { encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean)
  : globSync(
      ["*", "{apps,packages,tests,scripts,deploy,spikes,.github,.agents}/**/*"],
      {
        exclude: ["**/node_modules/**", "**/dist/**", "**/work/**"],
      },
    );

const localeFile =
  /(?:^|\/)locales\/|(?:^|[-/])locales\.(?:ts|cjs|swift)$|^apps\/desktop\/(?:native\/Language\.swift|src\/language\.cjs)$/i;
const localizedText =
  /[\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Arabic}]/u;
for (const name of files) {
  const path = name.replaceAll("\\", "/");
  if (/^(?:work|research|docs\/research)\//i.test(path)) {
    console.error("Local working material must stay out of version control.");
    process.exitCode = 1;
    continue;
  }
  if (/^(docs|website)\//.test(path) || localeFile.test(path)) continue;
  if (!existsSync(name) || !lstatSync(name).isFile()) continue;
  const data = readFileSync(name);
  if (data.includes(0)) continue;
  const source = data.toString("utf8");
  const first = source.search(localizedText);
  if (first < 0) continue;
  const line = source.slice(0, first).split("\n").length;
  console.error(
    path +
      ":" +
      line +
      " — use English in source and put localized content in a locale file.",
  );
  process.exitCode = 1;
}
