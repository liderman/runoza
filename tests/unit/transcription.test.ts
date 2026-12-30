import test from "node:test";
import assert from "node:assert/strict";
import {
  audioType,
  audioRequest,
  transcribeRecording,
} from "../../packages/agent/src/transcription.ts";
import { FakeExecutor, ExecutionError } from "@runoza/execution";
import type { Database } from "@runoza/db";

test("workspace audio requires an extension and matching header", () => {
  for (const [suffix, header, mime] of [
    ["WAV", "RIFF1234WAVE", "wav"],
    ["mp3", "ID3", "mpeg"],
    ["flac", "fLaC", "flac"],
    ["m4a", "0123ftypM4A ", "mp4"],
    ["ogg", "OggS", "ogg"],
    ["webm", "\x1a\x45\xdf\xa3webm", "webm"],
  ])
    assert.equal(
      audioType(
        "meetings/test." + suffix,
        Buffer.from(header.padEnd(30, " "), "latin1"),
      ),
      "audio/" + mime,
    );
  for (const name of [
    "report.txt",
    "audio.mp3",
    "audio.m4a",
    "audio.wav",
    "audio.ogg",
    "music.webm",
    "recording.flac",
  ])
    assert.throws(
      () => audioType(name, Buffer.from("unsupported file content")),
      { code: "AUDIO_FORMAT_UNSUPPORTED" },
    );
});
test("transcription rejects unsafe paths, invalid audio and cancelled reads before provider access", async () => {
  const executor = new FakeExecutor();
  await executor.writeFile("clip.wav", "ordinary text", null);
  await executor.writeFile("valid.wav", "RIFF1234WAVEfmt ", null);
  let checks = 0;
  const attempt = (path: string) =>
    transcribeRecording(
      {} as Database,
      "org",
      executor,
      path,
      "",
      "",
      new AbortController().signal,
      async () => {
        checks++;
        throw new ExecutionError("RUN_CANCELLED");
      },
    );
  for (const path of [
    "../clip.wav",
    "dir/../clip.wav",
    "/clip.wav",
    "a\0b.wav",
  ])
    await assert.rejects(attempt(path), { code: "FILE_PATH" });
  await assert.rejects(attempt("clip.wav"), {
    code: "AUDIO_FORMAT_UNSUPPORTED",
  });
  assert.equal(checks, 0);
  await assert.rejects(attempt("valid.wav"), { code: "RUN_CANCELLED" });
  assert.equal(checks, 1);
});
test("transcription approval binds destination without credentials or URL path", () => {
  const target = {
    id: "provider",
    base_url: "https://example.test/secret-path",
    secret_ciphertext: "cipher",
    model: "asr",
    kind: "compatible",
  };
  const value = audioRequest("clip.wav", target);
  assert.doesNotMatch(value, /secret-path|cipher/);
  for (const change of [
    { base_url: "https://example.test/new" },
    { id: "another" },
    { model: "another" },
  ])
    assert.notEqual(value, audioRequest("clip.wav", { ...target, ...change }));
});
