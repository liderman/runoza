import { createHash } from "node:crypto";
import { ExecutionError, type Executor } from "./index.ts";
import { workspacePath } from "./files.ts";

// Use the same descriptor-safe read as the editor. No shell output or model
// context ever carries download bytes. Older hosts support whole small files.
export async function downloadPart(
  executor: Executor,
  path: string,
  offset: number,
  signal: AbortSignal,
) {
  workspacePath(path);
  const file = await executor.readFile(path, signal, {
    max: 0,
    byteOffset: offset,
  });
  const base64 = file.base64,
    length = Buffer.byteLength(base64, "base64");
  if (file.window || (!file.chunk && offset))
    throw new ExecutionError("FILE_UNAVAILABLE");
  const { size, version } = file.chunk ?? {
    size: length,
    version: file.sha256,
  };
  if (
    !Number.isSafeInteger(size) ||
    size < offset ||
    length !== Math.min(size - offset, 1048576) ||
    !version
  )
    throw new ExecutionError("FILE_CONFLICT");
  return { size, version, base64 };
}

// Project viewers and nonpersistent terminal pools cannot open a live workspace.
export async function snapshotBytes(
  executor: Executor,
  path: string,
  signal: AbortSignal,
  maxBytes = 67108864,
) {
  const blocks: Buffer[] = [];
  let offset = 0,
    stamp: string | undefined;
  for (;;) {
    const part = await downloadPart(executor, path, offset, signal);
    if (part.size > Math.min(maxBytes, 67108864))
      throw new ExecutionError("ARTIFACT_SIZE");
    if (stamp !== undefined && stamp !== part.version)
      throw new ExecutionError("FILE_CONFLICT");
    stamp = part.version;
    const bytes = Buffer.from(part.base64, "base64");
    if (bytes.toString("base64") !== part.base64)
      throw new ExecutionError("ARTIFACT_INVALID");
    blocks.push(bytes);
    offset += bytes.length;
    if (offset === part.size) return Buffer.concat(blocks);
  }
}
export async function delivery(
  executor: Executor,
  path: string,
  signal: AbortSignal,
  live: boolean,
  expected?: string,
) {
  workspacePath(path);
  const data = live ? undefined : await snapshotBytes(executor, path, signal);
  const file = data ? null : await executor.readFile(path, signal, { max: 0 });
  const size =
    data?.length ??
    file?.window?.size ??
    Buffer.byteLength(file!.base64, "base64");
  const sha256 = file?.window
    ? file.sha256
    : createHash("sha256")
        .update(data ?? Buffer.from(file!.base64, "base64"))
        .digest("hex");
  if (!Number.isSafeInteger(size) || size < 1 || !/^[a-f0-9]{64}$/.test(sha256))
    throw new ExecutionError("ARTIFACT_INVALID");
  if (expected && sha256 !== expected)
    throw new ExecutionError("FILE_CONFLICT");
  return { size, sha256, data };
}
