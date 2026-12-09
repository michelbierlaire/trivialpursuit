import fc from "fast-check";
import { expect, it } from "vitest";
import { createBoard } from "../../src/engine/board";
import { legalDestinations } from "../../src/engine/movement";
import { expectedAdjacency } from "../fixtures/board-oracle";

function rotate(id: string, sectors: number): string {
  if (id === "C") return id;
  if (id.startsWith("R")) return `R${(Number(id.slice(1)) + 6 * sectors) % 36}`;
  const [i, j] = id.slice(2, -1).split(",").map(Number);
  return `S(${(i! + sectors) % 6},${j})`;
}
it("rotational symmetry of every legal destination set", () => {
  const board = createBoard();
  fc.assert(
    fc.property(
      fc.constantFrom(...expectedAdjacency.keys()),
      fc.integer({ min: 1, max: 6 }),
      fc.integer({ min: 0, max: 5 }),
      (id, die, rotation) => {
        const expected = legalDestinations(board, id, die)
          .map((v) => rotate(v, rotation))
          .sort();
        expect(legalDestinations(board, rotate(id, rotation), die)).toEqual(
          expected,
        );
      },
    ),
    { seed: 42, numRuns: 330 },
  );
});
