import fc from "fast-check";
import { expect, test } from "vitest";

test("fast-check runs a deterministic smoke property", () => {
  fc.assert(
    fc.property(fc.array(fc.integer()), (values) => {
      expect([...values].reverse().reverse()).toEqual(values);
    }),
    { seed: 42, numRuns: 100 },
  );
});
