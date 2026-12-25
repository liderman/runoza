const fs = require("node:fs/promises");
const { constants } = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const locks = new Map();
// Process-wide: separate host instances still serialize managed workspace writes.
// External editors do not participate in this queue; hash + rename is not OS CAS.
async function withFileLock(root, fn) {
  const previous = locks.get(root) ?? Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const tail = previous.catch(() => {}).then(() => current);
  locks.set(root, tail);
  await previous.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(root) === tail) locks.delete(root);
  }
}
async function atomicFile(
  root,
  target,
  bytes,
  expectedHash,
  checkPath,
  checkActive,
  { append = false, maxSize = 10485760, splice } = {},
) {
  if (expectedHash !== null && !/^[a-f0-9]{64}$/.test(expectedHash))
    throw Error("FILE_CONFLICT");
  if (
    splice &&
    (append ||
      expectedHash === null ||
      ![splice.offset, splice.deleteCount].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ))
  )
    throw Error("FILE_RANGE");
  return withFileLock(root, async () => {
    const temporary = path.join(
      path.dirname(target),
      ".runoza-write-" + crypto.randomUUID(),
    );
    const output = crypto.createHash("sha256");
    async function emit(dest, block) {
      if (!block.length) return;
      await dest.writeFile(block);
      output.update(block);
    }
    async function current(dest) {
      checkActive();
      await checkPath();
      checkActive();
      if (expectedHash === null) {
        try {
          await fs.lstat(target);
        } catch (error) {
          if (error.code === "ENOENT") return { mode: 0o600, revision: null };
          throw error;
        }
        throw Error("FILE_CONFLICT");
      }
      const file = await fs.open(
        target,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
      );
      try {
        const info = await file.stat();
        if (!info.isFile() || info.size > maxSize) throw Error("FILE_SIZE");
        // Bound reads even if a non-cooperating writer grows the file after stat.
        const hash = crypto.createHash("sha256");
        let position = 0,
          inserted = false;
        const decoder = new TextDecoder("utf-8", {
          fatal: true,
          ignoreBOM: true,
        });
        for await (const block of chunks(file, info, checkActive)) {
          hash.update(block);
          if (!dest) continue;
          if (!splice) {
            await emit(dest, block);
            continue;
          }
          let text;
          try {
            text = decoder.decode(block, { stream: true });
          } catch {
            throw Error("FILE_RANGE");
          }
          if (!position && text.startsWith("\uFEFF")) {
            await emit(dest, Buffer.from("\uFEFF"));
            text = text.slice(1);
          }
          if (text.includes("\0")) throw Error("FILE_RANGE");
          const start = splice.offset - position,
            end = start + splice.deleteCount;
          for (const bound of [start, end])
            if (
              bound > 0 &&
              bound < text.length &&
              /[\uDC00-\uDFFF]/u.test(text[bound])
            )
              throw Error("FILE_RANGE");
          if (start > 0) await emit(dest, Buffer.from(text.slice(0, start)));
          if (!inserted && start <= text.length) {
            await emit(dest, bytes);
            inserted = true;
          }
          await emit(dest, Buffer.from(text.slice(Math.max(0, end))));
          position += text.length;
        }
        if (dest && splice) {
          try {
            decoder.decode();
          } catch {
            throw Error("FILE_RANGE");
          }
          if (position < splice.offset + splice.deleteCount)
            throw Error("FILE_RANGE");
          if (!inserted) await emit(dest, bytes);
        }
        if (hash.digest("hex") !== expectedHash) throw Error("FILE_CONFLICT");
        return {
          mode: info.mode & 0o7777,
          revision: [
            info.dev,
            info.ino,
            info.size,
            info.mtimeMs,
            info.mode,
          ].join(":"),
        };
      } finally {
        await file.close();
      }
    }
    if (bytes.length > maxSize) throw Error("FILE_SIZE");
    let before;
    try {
      const file = await fs.open(temporary, "wx", 0o600);
      try {
        before = await current(append || splice ? file : null);
        if ((await file.stat()).size + bytes.length > maxSize)
          throw Error("FILE_SIZE");
        if (!splice) await emit(file, bytes);
        await file.chmod(before.mode);
        await file.sync();
      } finally {
        await file.close();
      }
      if ((await current()).revision !== before.revision)
        throw Error("FILE_CONFLICT");
      checkActive();
      if (expectedHash === null) {
        try {
          await fs.link(temporary, target);
        } catch (error) {
          if (error.code === "EEXIST") throw Error("FILE_CONFLICT");
          throw error;
        }
      } else {
        await fs.rename(temporary, target);
      }
      return output.digest("hex");
      // Once committed, cancellation or staging cleanup must not misreport a
      // completed mutation as a safe pre-commit failure.
    } finally {
      await fs.unlink(temporary).catch(() => {});
    }
  });
}
async function* chunks(file, info, checkActive) {
  const b = Buffer.alloc(65536);
  let length = 0;
  while (length <= info.size) {
    checkActive();
    const { bytesRead } = await file.read(
      b,
      0,
      Math.min(b.length, info.size - length + 1),
      length,
    );
    if (!bytesRead) break;
    length += bytesRead;
    if (length > info.size) throw Error("FILE_CONFLICT");
    yield b.subarray(0, bytesRead);
  }
  if (length !== info.size) throw Error("FILE_CONFLICT");
}

// Scan for the revision and line count, retaining just one UTF-16 window.
async function readWorkspace(target, w, checkActive) {
  const file = await fs.open(
    target,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = await file.stat();
    if (!info.isFile()) throw Error("FILE_UNAVAILABLE");
    const hash = crypto.createHash("sha256");
    if (w?.byteOffset !== undefined) {
      checkActive();
      const start = w.byteOffset;
      if (!Number.isSafeInteger(start) || start < 0 || start > info.size)
        throw Error("FILE_RANGE");
      const data = Buffer.alloc(Math.min(1048576, info.size - start));
      const stamp = (s) =>
        [s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs].join(":");
      const { bytesRead } = await file.read(data, 0, data.length, start);
      if (bytesRead !== data.length || stamp(info) !== stamp(await file.stat()))
        throw Error("FILE_CONFLICT");
      checkActive();
      return {
        base64: data.toString("base64"),
        sha256: "",
        content: null,
        chunk: { size: info.size, version: stamp(info) },
      };
    }
    if (info.size <= 1048576) {
      const parts = [];
      for await (const b of chunks(file, info, checkActive))
        parts.push(Buffer.from(b));
      const data = Buffer.concat(parts);
      return {
        base64: data.toString("base64"),
        sha256: hash.update(data).digest("hex"),
      };
    }
    if (!w || !Number.isSafeInteger(w.max) || w.max < 0 || w.max > 100000)
      throw Error("FILE_SIZE");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const wanted = w.startLine ?? 1;
    let offset = w.offset ?? 0,
      chars = 0,
      line = 1,
      firstLine = 1,
      newline = false,
      content = "",
      binary = false;
    for await (const b of chunks(file, info, checkActive)) {
      hash.update(b);
      if (binary || !w.max) continue;
      let text;
      try {
        text = decoder.decode(b, { stream: true });
      } catch {
        binary = true;
        continue;
      }
      if (text.includes("\0")) {
        binary = true;
        continue;
      }
      let lines = 0;
      for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) {
        lines++;
        if (line + lines === wanted) offset = chars + i + 1;
      }
      if (line + lines >= wanted && content.length < w.max + 2) {
        const start = Math.max(0, offset - chars);
        if (start < text.length) {
          if (!content) {
            if (/[\uDC00-\uDFFF]/u.test(text[start])) throw Error("FILE_RANGE");
            firstLine = line + text.slice(0, start).split("\n").length - 1;
          }
          content += text.slice(start, start + w.max + 2 - content.length);
        }
      }
      line += lines;
      if (text) newline = text.endsWith("\n");
      chars += text.length;
    }
    try {
      decoder.decode();
    } catch {
      binary = true;
    }
    if (/[\uD800-\uDBFF]$/u.test(content)) content = content.slice(0, -1);
    const totalLines = Math.max(1, line - Number(newline));
    if (!binary && (offset > chars || wanted > totalLines))
      throw Error("FILE_RANGE");
    return {
      base64: "",
      content: binary ? null : content,
      sha256: hash.digest("hex"),
      window: {
        size: info.size,
        offset,
        chars,
        firstLine: content ? firstLine : totalLines,
        totalLines,
      },
    };
  } finally {
    await file.close();
  }
}
module.exports = { withFileLock, atomicFile, readWorkspace };
