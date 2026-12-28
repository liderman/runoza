import { Unzip, UnzipInflate } from "fflate";
export const packageLimits = {
  files: 128,
  totalBytes: 20 * 1024 * 1024,
  fileBytes: 10 * 1024 * 1024,
};
export function skillPath(path: string) {
  const parts = path.split("/");
  return (
    path.length > 0 &&
    path.length <= 512 &&
    !/[\\:\p{Cc}]/u.test(path) &&
    parts.every((p) => p.length <= 255) &&
    !path.startsWith("/") &&
    parts.every((p) => p && p !== "." && p !== ".." && !p.startsWith("."))
  );
}
// Ignore platform bookkeeping only. Hidden configuration and traversal are errors.
export function skipSkillFile(path: string) {
  return (
    path.split("/").includes("__MACOSX") ||
    path.split("/").at(-1) === ".DS_Store"
  );
}
export function normalizeSkillPackage<T extends { path: string }>(input: T[]) {
  const files = input
    .filter((f) => !skipSkillFile(f.path))
    .map((f) => ({ ...f, path: f.path.normalize("NFC") }));
  if (files.length > packageLimits.files) throw Error("SKILL_PACKAGE_LIMIT");
  const roots = files.filter((f) => f.path.split("/").at(-1) === "SKILL.md");
  if (!roots.length) throw Error("SKILL_MANIFEST_MISSING");
  if (roots.length !== 1) throw Error("SKILL_MANIFEST_MULTIPLE");
  const prefix = roots[0]!.path.slice(0, -"SKILL.md".length);
  const seen = new Set<string>();
  for (const file of files) {
    if (!skillPath(file.path) || !file.path.startsWith(prefix))
      throw Error("SKILL_PACKAGE_INVALID");
    file.path = file.path.slice(prefix.length);
    const id = file.path.toLowerCase();
    if (seen.has(id)) throw Error("SKILL_PACKAGE_INVALID");
    seen.add(id);
  }
  for (const name of seen) {
    const parts = name.split("/");
    while (parts.length > 1) {
      parts.pop();
      if (seen.has(parts.join("/"))) throw Error("SKILL_PACKAGE_INVALID");
    }
  }
  return files.sort((a, b) =>
    a.path === b.path
      ? 0
      : a.path === "SKILL.md"
        ? -1
        : b.path === "SKILL.md"
          ? 1
          : a.path.localeCompare(b.path),
  );
}
/** Streaming expansion stops on the actual output budget, independent of ZIP headers. */
export function unpackSkillZip(bytes: Uint8Array) {
  if (bytes.length > packageLimits.totalBytes)
    throw Error("SKILL_PACKAGE_LIMIT");
  const files: { path: string; bytes: Uint8Array }[] = [];
  const paths = new Set<string>();
  let total = 0;
  let count = 0;
  let completed = 0;
  const unzip = new Unzip((file) => {
    if (file.name.endsWith("/") || skipSkillFile(file.name)) return;
    const path = file.name.normalize("NFC");
    if (
      !skillPath(path) ||
      paths.has(path.toLowerCase()) ||
      ++count > packageLimits.files ||
      (file.originalSize ?? 0) > packageLimits.fileBytes
    )
      throw Error("SKILL_PACKAGE_INVALID");
    paths.add(path.toLowerCase());
    let size = 0;
    const chunks: Uint8Array[] = [];
    file.ondata = (error, data, final) => {
      if (error) throw Error("SKILL_PACKAGE_INVALID");
      size += data.length;
      total += data.length;
      if (size > packageLimits.fileBytes || total > packageLimits.totalBytes) {
        file.terminate();
        throw Error("SKILL_PACKAGE_LIMIT");
      }
      chunks.push(data);
      if (final) {
        completed++;
        const result = new Uint8Array(size);
        let offset = 0;
        for (const c of chunks) {
          result.set(c, offset);
          offset += c.length;
        }
        files.push({ path, bytes: result });
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for (let i = 0; i < bytes.length; i += 256)
    unzip.push(bytes.subarray(i, i + 256), i + 256 >= bytes.length);
  if (completed !== count) throw Error("SKILL_PACKAGE_INVALID");
  return normalizeSkillPackage(files);
}
/** Text substitution only; never shell expansion or dynamic execution. */
export function skillArguments(
  content: string,
  name: string,
  versionId: string,
) {
  const command = /^\/([^\s]+)(?:[ \t]+|$)/.exec(content);
  if (!command) return content;
  const token = command[1]!.toLowerCase(),
    canonical = name.toLowerCase();
  if (
    token === canonical ||
    token.endsWith(":" + canonical) ||
    token === "skill-" + versionId.slice(0, 8)
  )
    return content.slice(command[0].length);
  return content;
}
