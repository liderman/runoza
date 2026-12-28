import type { IdentityClient } from "@runoza/api-client";
import {
  packageLimits,
  normalizeSkillPackage,
  skipSkillFile,
  unpackSkillZip,
  parseSkillDocument,
  type FileView,
  type SkillCategory,
} from "@runoza/contracts";
export type FileData = { path: string; bytes: Uint8Array<ArrayBuffer> };
export function inspectSkill(files: FileData[]) {
  const main = files.find((f) => f.path === "SKILL.md");
  if (!main) throw Error("SKILL_MANIFEST_MISSING");
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(main.bytes);
    return parseSkillDocument(text);
  } catch {
    throw Error("SKILL_MANIFEST_INVALID");
  }
}
export async function readPackage(input: File[]) {
  const paths = input
    .map((f) => ({ path: f.webkitRelativePath || f.name, file: f }))
    .filter((f) => !skipSkillFile(f.path));
  if (
    paths.length > packageLimits.files ||
    paths.reduce((total, x) => total + x.file.size, 0) >
      packageLimits.totalBytes
  )
    throw Error("SKILL_PACKAGE_LIMIT");
  const first = paths[0];
  if (paths.length === 1 && first?.path.toLowerCase().endsWith(".zip")) {
    return unpackSkillZip(new Uint8Array(await first.file.arrayBuffer())).map(
      (f) => ({ path: f.path, bytes: Uint8Array.from(f.bytes) }),
    );
  }
  if (paths.some((f) => f.file.size > packageLimits.fileBytes))
    throw Error("SKILL_PACKAGE_LIMIT");
  return Promise.all(
    normalizeSkillPackage(paths).map(async ({ path, file }) => ({
      path,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
}
export async function importPackage(
  api: IdentityClient,
  files: FileData[],
  options: {
    visibility: "organization" | "personal" | "project";
    projectId?: string;
    skillId?: string;
    source?: string;
    category?: SkillCategory;
  },
) {
  const uploaded: string[] = [];
  const entries = [];
  try {
    for (const file of files) {
      const created = await api.request<FileView>("/files", "POST", {
        name: file.path.split("/").at(-1),
        size: file.bytes.length,
        mediaType: "application/octet-stream",
        ...(options.projectId ? { projectId: options.projectId } : {}),
      });
      uploaded.push(created.id);
      await api.upload(
        created.id,
        new Blob([file.bytes]),
        new AbortController().signal,
      );
      entries.push({ path: file.path, fileId: created.id });
    }
    return await api.request<{ id: string; versionId: string }>(
      "/skills/import",
      "POST",
      { ...options, files: entries },
    );
  } catch (error) {
    for (const id of uploaded)
      await api.request("/files/" + id, "DELETE").catch(() => {});
    throw error;
  }
}
