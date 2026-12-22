import { ExecutionError } from "@runoza/execution";

type Fragment = { oldText: string; newText: string };
export type Edit = Fragment & { offset: number; deleteCount: number };

function unique(content: string, text: string) {
  const offset = content.indexOf(text);
  if (offset >= 0 && content.indexOf(text, offset + 1) >= 0)
    throw new ExecutionError("FILE_EDIT_AMBIGUOUS");
  return offset;
}

// Compare the changed span only. Bound the total work for repetitive files
// and very long lines. A failed approximation never permits a write.
function similar(a: string, b: string, budget: { left: number }) {
  const tolerance = Math.floor(Math.max(a.length, b.length) / 5);
  if (!tolerance || Math.abs(a.length - b.length) > tolerance) return false;
  let start = 0,
    endA = a.length,
    endB = b.length;
  while (start < Math.min(endA, endB) && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const m = endA - start,
    n = endB - start;
  if (Math.max(m, n) <= tolerance) return true;
  budget.left -= m * n;
  if (budget.left < 0) throw new ExecutionError("FILE_EDIT_MATCH");
  const row = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const above = row[j];
      row[j] = Math.min(
        row[j - 1] + 1,
        above + 1,
        diagonal + Number(a[start + i - 1] !== b[start + j - 1]),
      );
      diagonal = above;
    }
  }
  return row[n] <= tolerance;
}

function block(content: string, oldText: string, newText: string) {
  const trailing = oldText.endsWith("\n");
  const wanted = oldText.replace(/\r?\n$/, "").split(/\r?\n/);
  const keys = wanted.map((line) => line.trim());
  const last = keys.length - 1;
  if (!keys[0] || !keys[last]) throw new ExecutionError("FILE_EDIT_MATCH");
  const lines = content.split("\n");
  const budget = { left: 8 * (content.length + oldText.length) };
  let offset = 0;
  let selected: Fragment | undefined;
  let best = 0;
  let count = 0;
  for (let i = 0; i + last < lines.length; offset += lines[i++].length + 1) {
    if (lines[i].trim() !== keys[0] || lines[i + last].trim() !== keys[last])
      continue;
    if (trailing && i + last + 1 === lines.length) continue;
    // Do not infer a replacement from two punctuation-only delimiters.
    let rank = 2;
    let size = 0;
    for (let j = 0; j <= last; j++) {
      const line = lines[i + j];
      size += line.length + 1;
      budget.left -= line.length + keys[j].length + 1;
      if (budget.left < 0) throw new ExecutionError("FILE_EDIT_MATCH");
      const actual = line.trim();
      if (actual === keys[j]) continue;
      if (
        best === 2 ||
        !/[\p{L}\p{N}_]/u.test(keys[0] + keys[last]) ||
        !similar(actual, keys[j], budget)
      ) {
        rank = 0;
        break;
      }
      rank = 1;
    }
    if (!rank || rank < best) continue;
    if (rank > best) {
      best = rank;
      count = 0;
    }
    count++;
    if (count > 1) continue;
    if (!trailing) size -= lines[i + last].endsWith("\r") ? 2 : 1;
    const matched = content.slice(offset, offset + size);
    const from = wanted[0].match(/^[ \t]*/)![0];
    const to = lines[i].match(/^[ \t]*/)![0];
    let replacement = newText;
    if (from !== to) {
      // Adapt a uniform indentation shift, retaining nested indentation.
      const parts = newText.split("\n");
      if (parts.every((line) => !line.trim() || line.startsWith(from))) {
        replacement = parts
          .map((line) => (line.trim() ? to + line.slice(from.length) : line))
          .join("\n");
      }
    }
    selected = { oldText: matched, newText: replacement };
  }
  if (!selected) throw new ExecutionError("FILE_EDIT_MATCH");
  if (count !== 1) throw new ExecutionError("FILE_EDIT_AMBIGUOUS");
  return selected;
}

// Resolve to an exact unique span before permission review. At execution
// time only that approved span and that file revision may be used.
export function planEdit(
  content: string,
  oldText: string,
  newText: string,
  flexible = true,
): Edit {
  if (
    !oldText ||
    Buffer.byteLength(oldText) > 60000 ||
    Buffer.byteLength(newText) > 60000 ||
    content.includes("\0") ||
    newText.includes("\0") ||
    /[\uD800-\uDFFF]/u.test(oldText) ||
    /[\uD800-\uDFFF]/u.test(newText)
  )
    throw new ExecutionError("FILE_EDIT_INPUT");
  let offset = unique(content, oldText);
  if (offset < 0 && flexible) {
    const lf = oldText.replaceAll("\r\n", "\n");
    const eol = content.includes("\r\n") ? lf.replaceAll("\n", "\r\n") : lf;
    if (eol !== oldText && unique(content, eol) >= 0) oldText = eol;
    else ({ oldText, newText } = block(content, oldText, newText));
    offset = unique(content, oldText);
  }
  if (offset < 0) throw new ExecutionError("FILE_EDIT_MATCH");
  if (flexible && content.includes("\r\n") && !/(?<!\r)\n/.test(content))
    newText = newText.replace(/\r?\n/g, "\r\n");
  if (Buffer.byteLength(oldText) > 60000 || Buffer.byteLength(newText) > 60000)
    throw new ExecutionError("FILE_EDIT_INPUT");
  if (
    Buffer.byteLength(content) -
      Buffer.byteLength(oldText) +
      Buffer.byteLength(newText) >
    1048576
  )
    throw new ExecutionError("FILE_SIZE");
  return { oldText, newText, offset, deleteCount: oldText.length };
}

export function applyEdit(content: string, edit: Edit) {
  return (
    content.slice(0, edit.offset) +
    edit.newText +
    content.slice(edit.offset + edit.deleteCount)
  );
}

export function editContent(content: string, oldText: string, newText: string) {
  return applyEdit(content, planEdit(content, oldText, newText));
}
