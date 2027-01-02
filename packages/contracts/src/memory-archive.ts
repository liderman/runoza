import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

// Only read the manifest. No filesystem paths or executable content are restored.
export function readMemoryArchive(bytes: Uint8Array, markdown = false) {
  if (bytes.length > 8000000) throw Error("ARCHIVE_LIMIT");
  let count = 0,
    size = 0;
  const names = new Set<string>();
  const files = unzipSync(bytes, {
    filter(file) {
      if (
        (!/^(?:manifest\.json|topics\/[0-9]+\.md)$/.test(file.name) &&
          !(
            markdown &&
            /^(?:[\p{L}\p{N} _-]+\/){0,4}[\p{L}\p{N} _-]+\.md$/iu.test(
              file.name,
            )
          )) ||
        names.has(file.name) ||
        ++count > 501 ||
        file.originalSize > 2000000 ||
        (size += file.originalSize) > 8000000
      )
        throw Error("INVALID_ARCHIVE");
      names.add(file.name);
      return file.name === "manifest.json" || markdown;
    },
  });
  if (markdown && !files["manifest.json"] && names.size) {
    const text = Object.values(files)
      .map((b) => new TextDecoder("utf-8", { fatal: true }).decode(b))
      .join("\n\n");
    if (text.includes("\0") || text.length > 2000000)
      throw Error("INVALID_ARCHIVE");
    return JSON.stringify({
      memories: text
        .split(/\n\s*\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    });
  }
  if (
    names.has("manifest.json") &&
    [...names].some(
      (name) => name !== "manifest.json" && !/^topics\/[0-9]+\.md$/.test(name),
    )
  )
    throw Error("INVALID_ARCHIVE");
  if (!files["manifest.json"] || files["manifest.json"].length > 2000000)
    throw Error("INVALID_ARCHIVE");
  return strFromU8(files["manifest.json"]);
}
export function writeMemoryArchive(file: {
  items: { text: string; topic?: string }[];
}) {
  const files: Record<string, Uint8Array> = {
    "manifest.json": strToU8(JSON.stringify(file)),
  };
  const groups = new Map<string, string[]>();
  for (const item of file.items) {
    const topic = item.topic || "Runóza";
    const entries = groups.get(topic) ?? [];
    entries.push(item.text);
    groups.set(topic, entries);
  }
  let index = 0;
  for (const [name, entries] of groups) {
    const escape = (s: string) =>
      s
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
    files["topics/" + ++index + ".md"] = strToU8(
      "# " +
        escape(name) +
        "\n\n" +
        entries
          .map((s) =>
            s
              .split("\n")
              .map((line) => "    " + line)
              .join("\n"),
          )
          .join("\n\n"),
    );
  }
  return zipSync(files, { level: 6 });
}
