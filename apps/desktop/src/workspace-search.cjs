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
// Keep a bounded lookbehind and delay hits near a chunk boundary until the
// next chunk. The match cursor counts lines once, independently of context.
function lineSearch(query, before, after, pageChars, skip) {
  const context = before || after;
  const radius = Math.max(
    100,
    Math.floor((pageChars - query.length - 512) / 2),
  );
  const left = context ? radius : 100;
  const right = context ? radius : 500;
  let source = "",
    cursor = 0,
    line = 1,
    found = false;
  function advance(to) {
    for (
      let i = source.indexOf("\n", cursor);
      i >= 0 && i < to;
      i = source.indexOf("\n", i + 1)
    ) {
      line++;
      found = false;
    }
    cursor = to;
  }
  return function* feed(chunk, final) {
    source += chunk;
    const stop = final ? source.length : source.length - right - query.length;
    if (stop <= cursor) return;
    let at = source.indexOf(query, cursor);
    // Consume each line at most once even when the query occurs many times.
    while (at >= 0 && at < stop) {
      advance(at);
      if (!found && skip > 0) {
        skip--;
        yield null;
        found = true;
      } else if (!found) {
        const end = at + query.length;
        const prev = source.slice(Math.max(0, at - left), at).split("\n");
        const next = source.slice(end, end + right).split("\n");
        if (
          final &&
          end + right >= source.length &&
          next.length > 1 &&
          next.at(-1) === ""
        )
          next.pop();
        const head = prev.slice(-before - 1).join("\n");
        const tail = next.slice(0, after + 1).join("\n");
        let text = head + query + tail;
        if (!context)
          text = text.slice(0, Math.max(500, head.length + query.length));
        if (/^[\udc00-\udfff]/.test(text)) text = text.slice(1);
        if (/[\ud800-\udbff]$/.test(text)) text = text.slice(0, -1);
        const clipped =
          (at > left && prev.length <= before + 1) ||
          ((end + right < source.length || !final) &&
            next.length <= after + 1) ||
          text.length < head.length + query.length + tail.length;
        yield {
          line,
          text,
          ...(context
            ? {
                startLine: line - Math.min(before, prev.length - 1),
                endLine: line + Math.min(after, next.length - 1),
              }
            : {}),
          ...(clipped ? { clipped: true } : {}),
        };
        found = true;
      }
      const newline = source.indexOf("\n", at);
      at =
        newline < 0 || newline >= stop
          ? -1
          : source.indexOf(query, newline + 1);
    }
    advance(stop);
    const drop = Math.max(0, stop - left - 1);
    source = source.slice(drop);
    cursor = stop - drop;
  };
}

// One local traversal per page. Only matching excerpts leave the desktop.
exports.search = async function (p, check, resolve) {
  const { path: root, query, trustedOnly, glob, offset, limit, pageChars } = p;
  const { before = 0, after = 0 } = p;
  if (
    [before, after].some((n) => !Number.isSafeInteger(n) || n < 0 || n > 100) ||
    typeof query !== "string" ||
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
      const feed = lineSearch(
        query,
        before,
        after,
        pageChars,
        offset - skipped,
      );
      let taken = 0,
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
        for (const excerpt of feed(value, !left)) {
          if (!excerpt) {
            taken++;
            continue;
          }
          const hit = { path, ...excerpt, sha256: "0".repeat(64) };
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
  if (root) {
    try {
      const stat = await fs.lstat(await resolve(root));
      if (!stat.isDirectory()) {
        if (!stat.isFile()) page.unreadable++;
        else if (matches(glob, root.slice(root.lastIndexOf("/") + 1)))
          await scan(root);
        return page;
      }
    } catch {
      check();
      page.unreadable++;
      return page;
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
