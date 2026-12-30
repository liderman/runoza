import { createHash } from "node:crypto";
import { secretBox } from "@runoza/auth";
import { dictationConfig, type Database } from "@runoza/db";
import {
  ExecutionError,
  snapshotBytes,
  type Executor,
} from "@runoza/execution";
import { MAX_AUDIO_BYTES, transcribeAudio } from "@runoza/providers";

type Target = NonNullable<Awaited<ReturnType<typeof dictationConfig>>>;

// Bind the approval to the destination without recording a URL path, query or credential.
export function audioRequest(path: string, target: Target) {
  return JSON.stringify({
    path,
    origin: new URL(target.base_url).origin,
    model: target.model,
    connection: target.id,
    endpointHash: createHash("sha256")
      .update(JSON.stringify([target.kind, target.base_url]))
      .digest("hex"),
  });
}

export function audioType(path: string, data: Buffer) {
  const match = (offset: number, header: string) =>
    data.toString("latin1", offset, offset + header.length) === header;
  const extension = path.split(".").pop()?.toLowerCase();
  if (data.length >= 12) {
    if (extension === "wav" && match(0, "RIFF") && match(8, "WAVE"))
      return "audio/wav";
    if (
      extension === "mp3" &&
      (match(0, "ID3") || (data[0] === 255 && (data[1]! & 0xe6) === 0xe2))
    )
      return "audio/mpeg";
    if (extension === "flac" && match(0, "fLaC")) return "audio/flac";
    if (extension === "m4a" && match(4, "ftyp")) return "audio/mp4";
    if (extension === "ogg" && match(0, "OggS")) return "audio/ogg";
    if (
      extension === "webm" &&
      data.readUInt32BE() === 0x1a45dfa3 &&
      data.subarray(0, 128).includes("webm")
    )
      return "audio/webm";
  }
  throw new ExecutionError("AUDIO_FORMAT_UNSUPPORTED");
}

export async function transcribeRecording(
  db: Database,
  org: string,
  executor: Executor,
  path: string,
  approved: string,
  encryptionKey: string,
  signal: AbortSignal,
  authorize: () => Promise<unknown>,
) {
  const bytes = await snapshotBytes(executor, path, signal, MAX_AUDIO_BYTES);
  const type = audioType(path, bytes);
  await authorize();
  const current = await dictationConfig(db, org);
  if (!current || audioRequest(path, current) !== approved)
    throw new ExecutionError("DICTATION_CHANGED");
  signal.throwIfAborted();
  let text: string;
  try {
    const key = secretBox(encryptionKey).open(
      current.secret_ciphertext,
      "provider:" + current.id,
    );
    text = await transcribeAudio(
      { kind: current.kind, base_url: current.base_url, key },
      current.model,
      new Blob([new Uint8Array(bytes)], { type }),
      AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    );
  } catch {
    signal.throwIfAborted();
    throw new ExecutionError("TRANSCRIPTION_FAILED");
  }
  await authorize();
  return { path, text };
}
