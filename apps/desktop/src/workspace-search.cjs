const fs = require("node:fs/promises");
const { constants } = require("node:fs");
const { createHash } = require("node:crypto");

function allowed(name, trusted) {
  return (
    name &&
    ![".", "..", "node_modules", "dist", "build"].includes(name) &&
    !name.startsWith(".runoza-") &&
    !/[\\:\x00-\x1f\x7f]/.test(name) &&
    !/^(?:\.env(?:\..*)?|\.ssh|\.aws|\.git|\.agents|\.codex|\.claude|\.runoza|secrets?|credentials?)$/i.test(
      name,
    ) &&
    !(
      trusted &&
      (name.startsWith(".") ||
        /^(?:AGENTS\.md|CLAUDE\.md|QWEN\.md|SKILL\.md|package\.json|Makefile|Dockerfile|node_modules|id_rsa|id_ed25519|.*\.(?:pem|p12|pfx|key|kdbx))$/i.test(
          name,
        ))
    )
  );
}
function matches(glob, path) {
  const p = Array.from(glob),
    s = Array.from(path);
  let i = 0,
    j = 0,
    star = -1,
    restart = 0;
  while (i < s.length) {
    if (p[j] === "*") {
      star = j++;
      restart = i;
    } else if (p[j] === "?" || s[i] === p[j]) {
      i++;
      j++;
    } else if (star < 0) return false;
    else {
      i = ++restart;
      j = star + 1;
    }
  }
  while (p[j] === "*") j++;
  return j === p.length;
}
// One local traversal per page. Only matching lines leave the desktop.
exports.search = async function (p, check, resolve) {
  const { path: root, query, trustedOnly, glob, offset, limit, pageChars } = p;
  if (
    !query ||
    query.length > 1000 ||
    query.includes("\n") ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(pageChars) ||
    pageChars < 1 ||
    pageChars > 100000 ||
    glob.length > 200 ||
    (root && root.split("/").some((part) => !allowed(part, trustedOnly)))
  )
    throw Error("FILE_PATH");
  const page = {
    matches: [],
    scannedFiles: 0,
    scannedBytes: 0,
    unreadable: 0,
    truncated: false,
  };
  let skipped = 0,
    used = 0;
  async function scan(path) {
    const f = await fs.open(
      await resolve(path),
      constants.O_RDONLY |
        (constants.O_NOFOLLOW || 0) |
        (constants.O_NONBLOCK || 0),
    );
    try {
      const st = await f.stat();
      if (!st.isFile()) return;
      const decoder = new TextDecoder("utf8", { fatal: true }),
        hash = createHash("sha256");
      page.scannedBytes += st.size;
      const pending = [];
      let line = 1,
        tail = "",
        found = false,
        taken = 0,
        bytes = 0,
        more = false,
        left = st.size;
      const buffer = Buffer.alloc(65536);
      while (left) {
        check();
        const { bytesRead } = await f.read(
          buffer,
          0,
          Math.min(buffer.length, left),
        );
        if (!bytesRead) throw Error("FILE_CONFLICT");
        left -= bytesRead;
        const chunk = buffer.subarray(0, bytesRead);
        hash.update(chunk);
        let value;
        try {
          value = decoder.decode(chunk, { stream: left > 0 });
        } catch {
          return;
        }
        if (value.includes("\0")) return;
        if (more) continue;
        for (const [i, part] of value.split("\n").entries()) {
          if (i) {
            line++;
            found = false;
            tail = "";
          }
          if (found) continue;
          const text = tail + part,
            at = text.indexOf(query);
          if (at < 0) {
            tail = text.slice(-query.length - 100);
            continue;
          }
          found = true;
          if (skipped + taken < offset) {
            taken++;
            continue;
          }
          const start = Math.max(0, at - 100);
          const hit = {
            path,
            line,
            text: text.slice(start, Math.max(start + 500, at + query.length)),
            sha256: "0".repeat(64),
          };
          const cost = JSON.stringify(hit).length + 32;
          const count = page.matches.length + pending.length;
          if (count >= limit || (count && used + bytes + cost > pageChars)) {
            more = true;
            break;
          }
          pending.push(hit);
          bytes += cost;
        }
      }
      if ((await f.stat()).mtimeMs !== st.mtimeMs) throw Error("FILE_CONFLICT");
      const sha = hash.digest("hex");
      for (const hit of pending) hit.sha256 = sha;
      page.matches.push(...pending);
      page.scannedFiles++;
      page.truncated = more;
      skipped += taken;
      used += bytes;
    } finally {
      await f.close();
    }
  }
  const queue = [root];
  for (const dir of queue) {
    check();
    let entries;
    try {
      entries = await fs.readdir(await resolve(dir), { withFileTypes: true });
    } catch {
      page.unreadable++;
      continue;
    }
    for (const entry of entries.sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    )) {
      check();
      if (!allowed(entry.name, trustedOnly)) continue;
      const path = dir ? dir + "/" + entry.name : entry.name;
      if (path.length > 512) {
        page.unreadable++;
        continue;
      }
      if (entry.isDirectory()) queue.push(path);
      if (
        !entry.isFile() ||
        !matches(glob, path.slice(root ? root.length + 1 : 0))
      )
        continue;
      try {
        await scan(path);
      } catch {
        check();
        page.unreadable++;
      }
      if (page.truncated) return page;
    }
  }
  return page;
};
