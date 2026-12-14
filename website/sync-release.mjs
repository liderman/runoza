// Pin a specific public release for reproducible, offline site builds.
import { readFile, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { repo } from "./src/locales.ts";
const tag = process.argv[2] || process.env.RELEASE_TAG;
if (!/^v\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(tag || ""))
  throw Error("Specify a release tag, including the leading v.");
const path = new URL("./src/release.json", import.meta.url);
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw Error(response.status + " fetching " + url);
  return response;
}
const repository = new URL(repo).pathname;
const release = await (
  await get(
    "https://api.github.com/repos" + repository + "/releases/tags/" + tag,
  )
).json();
if (release.draft || release.tag_name !== tag)
  throw Error("Expected a published release of " + tag);
const assets = {};
for (const file of release.assets) {
  if (
    file.state !== "uploaded" ||
    (!file.name.startsWith("Runoza-") &&
      !["env.example", "compose.yaml", "SHA256SUMS.txt"].includes(file.name))
  )
    continue;
  if (!/^sha256:[a-f0-9]{64}$/.test(file.digest) || !(file.size > 0))
    throw Error("Missing digest or size for " + file.name);
  assets[file.name] = { bytes: file.size, sha256: file.digest.slice(7) };
}
const required = ["env.example", "compose.yaml", "SHA256SUMS.txt"];
for (const system of ["linux", "mac", "win"]) {
  for (const arch of ["arm64", "x64"]) {
    required.push(
      ["Runoza", tag, system, arch].join("-") +
        (system === "linux" ? ".tar.gz" : ".zip"),
    );
  }
}
if (
  !required.every((name) => assets[name]) ||
  Object.keys(assets).length !== required.length
)
  throw Error(
    "Release layout changed. Check desktop builds and server assets.",
  );
async function verified(name) {
  const bytes = Buffer.from(
    await (
      await get(repo + "/releases/download/" + tag + "/" + name)
    ).arrayBuffer(),
  );
  if (
    bytes.length !== assets[name].bytes ||
    createHash("sha256").update(bytes).digest("hex") !== assets[name].sha256
  )
    throw Error("Digest mismatch for " + name);
  return bytes.toString("utf8");
}
const sums = await verified("SHA256SUMS.txt");
const digests = new Map(
  sums
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const [hash, file] = line.trim().split(/\s+/);
      return [file, hash];
    }),
);
for (const name of required) {
  if (name !== "SHA256SUMS.txt" && digests.get(name) !== assets[name].sha256)
    throw Error("Inconsistent checksums for " + name);
}
const env = await verified("env.example");
const compose = await verified("compose.yaml");
const installer = await readFile(
  new URL("./src/install.sh", import.meta.url),
  "utf8",
);
const fields = installer.match(/for key in ([A-Z0-9_ ]+);/)?.[1].split(" ");
if (
  !fields?.every((key) => env.split("\n").includes(key + "=")) ||
  !/^name: runoza$/m.test(compose)
)
  throw Error("Review installation script against new deployment files.");
const origin = env.match(/^PUBLIC_ORIGIN=(.+)$/m)?.[1];
if (new URL(origin).hostname !== "127.0.0.1")
  throw Error("Check default installation address.");
const tmp = new URL("./src/release.json.tmp", import.meta.url);
await writeFile(tmp, JSON.stringify({ tag, origin, assets }, null, 2) + "\n");
await rename(tmp, path);
console.log(
  "Pinned " + tag + " after checking " + required.length + " assets.",
);
