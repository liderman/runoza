import { tokenSample } from "../fixtures/locales.ts";
import { tokenCount as ruFixture } from "./ru-locales.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { getEncoding } from "js-tiktoken";
import { countOrdinaryTokens } from "../../packages/providers/src/token-count.ts";

for (const name of ["cl100k_base", "o200k_base"] as const) {
  test(
    name +
      " ordinary text uses the same byte pairs and leftmost ties as js-tiktoken",
    () => {
      const reference = getEncoding(name);
      let seed = 714;
      const random = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
      const alphabet = Array.from(ruFixture.mixed);
      const cases = [
        "",
        "<|endoftext|>",
        "2.71828",
        tokenSample,
        ruFixture.combining,
        "can't",
        '{"a":null}',
        "à".repeat(29),
        "🔥".repeat(20),
        "\udcff",
        "z".repeat(193),
        " \t ".repeat(48),
        "\n\n\n",
        "a".repeat(129) + "bc".repeat(77),
      ];
      for (let i = 0; i < 180; i++) {
        const n = random() % 140;
        cases.push(
          Array.from(
            { length: n },
            () => alphabet[random() % alphabet.length],
          ).join(""),
        );
      }
      for (const text of cases)
        assert.equal(
          countOrdinaryTokens(text, name),
          reference.encode(text, [], []).length,
          JSON.stringify(text),
        );
      for (const [unit, length] of [
        ["a", 8],
        [" ", 128],
      ] as const) {
        const sample = unit.repeat(length);
        assert.equal(reference.encode(sample, [], []).length, 1);
        assert.equal(countOrdinaryTokens(sample.repeat(1000), name), 1000);
      }
    },
  );
}
