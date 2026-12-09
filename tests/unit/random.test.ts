import { expect, it } from "vitest";
import { rollDie } from "../../src/engine/random";

it("maps a uniform 32-bit source to six faces without modulo bias", () => {
  for (let i = 0; i < 6; i++) {
    expect(rollDie(() => i)).toBe(i + 1);
    expect(rollDie(() => 4294967286 + i)).toBe(i + 1);
  }
});
it("rejects the four excess words before using an eligible word", () => {
  const words = [4294967292, 4294967293, 4294967294, 4294967295, 5];
  expect(rollDie(() => words.shift()!)).toBe(6);
  expect(words).toHaveLength(0);
});
it.each([-1, 4294967296, 1.5, NaN, Infinity])(
  "rejects invalid random word %s",
  (word) => {
    expect(() => rollDie(() => word)).toThrow(/random/i);
  },
);
