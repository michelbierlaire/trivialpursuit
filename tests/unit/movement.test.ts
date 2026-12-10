import { describe, expect, it } from "vitest";
import { createBoard } from "../../src/engine/board";
import { legalDestinations } from "../../src/engine/movement";
import {
  expandedAdjacency,
  expectedAdjacency,
  oracle,
} from "../fixtures/board-oracle";

const board = createBoard();
const sectors = [0, 1, 2, 3, 4, 5];
const fromCenter = [
  sectors.map((i) => `S(${i},1)`),
  sectors.map((i) => `S(${i},2)`),
  sectors.map((i) => `S(${i},3)`),
  sectors.map((i) => `R${6 * i}`),
  sectors.flatMap((i) => [`R${(6 * i + 35) % 36}`, `R${6 * i + 1}`]),
  sectors.flatMap((i) => [`R${(6 * i + 34) % 36}`, `R${6 * i + 2}`]),
];
describe("MOV-002–005: exact non-backtracking walks", () => {
  it.each(fromCenter.map((ids, i) => [i + 1, ids] as const))(
    "center, die %i",
    (die, ids) => {
      expect(legalDestinations(board, "C", die)).toEqual([...ids].sort());
    },
  );
  const cases = [...expectedAdjacency.keys()].flatMap((id) =>
    [1, 2, 3, 4, 5, 6].map((die) => [id, die] as const),
  );
  it.each(cases)(
    "matches independent oracle from %s with die %i",
    (id, die) => {
      expect(legalDestinations(board, id, die)).toEqual(oracle(id, die));
    },
  );
  it("can cross center, stations and reroll cells without stopping", () => {
    expect(legalDestinations(board, "R0", 5)).toContain("S(1,1)");
    expect(legalDestinations(board, "S(0,3)", 2)).toContain("R1");
    expect(legalDestinations(board, "R2", 2)).toContain("R4");
  });
  it("cannot immediately reverse direction but has a free first step every roll", () => {
    expect(legalDestinations(board, "R0", 2)).not.toContain("R0");
    expect(legalDestinations(board, "R1", 1)).toContain("R0");
    expect(legalDestinations(board, "R0", 1)).toContain("R1");
  });
  it("rejects unknown start", () => {
    expect(() => legalDestinations(board, "missing", 3)).toThrow(/vertex/i);
  });
  it.each([0, 7, -1, 1.5, NaN, Infinity])("rejects die %s", (die) => {
    expect(() => legalDestinations(board, "C", die)).toThrow(/die/i);
  });
});

describe("73-space board", () => {
  const expanded = createBoard(2);
  it("has 42 ring spaces, 30 interior spoke spaces and one center", () => {
    expect(expanded.vertices).toHaveLength(73);
    expect(expanded.edges).toHaveLength(78);
    expect(expanded.vertices.filter((v) => v.kind === "reroll")).toHaveLength(
      12,
    );
    expect(
      expanded.vertices.filter((v) => v.kind === "mastery").map((v) => v.id),
    ).toEqual(["R0", "R7", "R14", "R21", "R28", "R35"]);
    expect(legalDestinations(expanded, "C", 6)).toEqual(
      ["R0", "R7", "R14", "R21", "R28", "R35"].sort(),
    );
  });
  it.each(sectors)("places reroll spaces at offsets 2 and 5 in arc %i", (i) => {
    const arc = Array.from(
      { length: 7 },
      (_, offset) =>
        expanded.vertices.find((v) => v.id === `R${7 * i + offset}`)?.kind,
    );
    expect(arc).toEqual([
      "mastery",
      "ordinary",
      "reroll",
      "ordinary",
      "ordinary",
      "reroll",
      "ordinary",
    ]);
  });
  it.each(
    [...expandedAdjacency.keys()].flatMap((id) =>
      [1, 2, 3, 4, 5, 6].map((die) => [id, die] as const),
    ),
  )("matches the independent oracle from %s with die %i", (id, die) => {
    expect(legalDestinations(expanded, id, die)).toEqual(
      oracle(id, die, expandedAdjacency),
    );
  });
});
