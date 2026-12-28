import type { IdentityClient } from "@runoza/api-client";
import type { WorkspaceArtifact } from "@runoza/contracts";
type Chunk = { base64: string; size: number; version: string };
export type Location = {
  api: IdentityClient;
  conversationId: string;
  desktopId: string | null;
  readOnly?: boolean;
};

export async function workspaceBlob(
  { api, conversationId, desktopId }: Location,
  path: string,
  artifact?: WorkspaceArtifact,
  signal?: AbortSignal,
) {
  if (artifact && artifact.desktopId !== desktopId)
    throw Error("WORKSPACE_UNAVAILABLE");
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0,
    version: string | undefined;
  for (;;) {
    const part = await api.request<Chunk>(
      "/conversations/" + conversationId + "/workspace/download",
      "POST",
      { path, offset, desktopId },
      { signal },
    );
    const binary = atob(part.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    if (
      (version !== undefined && version !== part.version) ||
      !Number.isSafeInteger(part.size) ||
      part.size < offset ||
      bytes.length !== Math.min(1048576, part.size - offset) ||
      (artifact && artifact.size !== part.size)
    )
      throw Error("FILE_CONFLICT");
    version = part.version;
    parts.push(bytes);
    offset += bytes.length;
    if (offset === part.size) break;
  }
  const blob = new Blob(parts, { type: "application/octet-stream" });
  if (artifact) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      await blob.arrayBuffer(),
    );
    if (
      Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("") !== artifact.sha256
    )
      throw Error("FILE_CONFLICT");
  }
  return blob;
}
export function saveDownload(path: string, blob: Blob) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.download = path.split("/").at(-1)!;
  a.href = href;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
