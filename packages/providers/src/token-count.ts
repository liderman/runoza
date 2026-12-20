import cl100k from "js-tiktoken/ranks/cl100k_base";
import o200k from "js-tiktoken/ranks/o200k_base";

type Vocabulary = {
  split: RegExp;
  ranks: Map<string, number>;
  maxBytes: number;
};

const vocabularies = new Map<string, Vocabulary>();

// Use the pinned tokenizer's published data. A Latin-1 key maps each UTF-8 byte
// to one code unit, including pieces which end in the middle of a character.
function vocabulary(name: "cl100k_base" | "o200k_base") {
  const cached = vocabularies.get(name);
  if (cached) return cached;
  const data = name === "cl100k_base" ? cl100k : o200k;
  const ranks = new Map<string, number>();
  let maxBytes = 0;
  for (const line of data.bpe_ranks.split("\n")) {
    if (!line) continue;
    const [, offset, ...entries] = line.split(" ");
    let rank = Number(offset);
    for (const entry of entries) {
      const bytes = Buffer.from(entry, "base64").toString("latin1");
      ranks.set(bytes, rank++);
      maxBytes = Math.max(maxBytes, bytes.length);
    }
  }
  const vocab = { split: new RegExp(data.pat_str, "gu"), ranks, maxBytes };
  vocabularies.set(name, vocab);
  return vocab;
}

// The next byte-pair merge is the lowest rank, breaking ties left to right.
// Rescanning every pair after every merge is quadratic for long identifiers,
// whitespace and generated text. Only the two neighbours of a merge change.
function countPiece(bytes: string, { ranks, maxBytes }: Vocabulary) {
  const n = bytes.length;
  if (n <= 1 || (n <= maxBytes && ranks.has(bytes))) return n ? 1 : 0;
  const next = new Uint32Array(n);
  const prev = new Int32Array(n);
  // Numeric min-heap. rank * n + position is exact for both vocabularies
  // even at the maximum V8 string size.
  const heap: number[] = [];
  function priority(left: number) {
    const right = next[left];
    if (!right || right === n) return;
    const end = next[right];
    if (end - left > maxBytes) return;
    const rank = ranks.get(bytes.slice(left, end));
    if (rank !== undefined) return rank * n + left;
  }
  function enqueue(left: number) {
    const key = priority(left);
    if (key === undefined) return;
    let pos = heap.length;
    while (pos > 0) {
      const parent = (pos - 1) >>> 1;
      if (heap[parent] <= key) break;
      heap[pos] = heap[parent];
      pos = parent;
    }
    heap[pos] = key;
  }
  for (let i = n - 1; i >= 0; i--) {
    next[i] = i + 1;
    prev[i] = i - 1;
    enqueue(i);
  }
  let count = n;
  while (heap.length) {
    const key = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      let pos = 0;
      while (2 * pos + 1 < heap.length) {
        let child = 2 * pos + 1;
        if (child + 1 < heap.length && heap[child + 1] < heap[child]) child++;
        if (heap[child] >= last) break;
        heap[pos] = heap[child];
        pos = child;
      }
      heap[pos] = last;
    }
    const left = key % n;
    if (priority(left) !== key) continue; // superseded by a neighbouring merge
    const right = next[left];
    const end = next[right];
    next[left] = end;
    next[right] = 0;
    if (end < n) prev[end] = left;
    count--;
    if (prev[left] >= 0) enqueue(prev[left]);
    enqueue(left);
  }
  return count;
}

export function countOrdinaryTokens(
  text: string,
  name: "cl100k_base" | "o200k_base",
) {
  const vocab = vocabulary(name);
  let count = 0;
  for (const [piece] of text.matchAll(vocab.split)) {
    count += countPiece(Buffer.from(piece).toString("latin1"), vocab);
  }
  return count;
}
