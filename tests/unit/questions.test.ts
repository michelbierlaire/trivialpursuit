import { describe, expect, it } from "vitest";
import { createGame } from "../../src/engine/game";
import { categories } from "../../src/engine/board";
import {
  bundledPack,
  emptyLibrary,
  drawQuestion,
  drawCard,
  recordUsage,
  reportQuestion,
  resetHistory,
  importPack,
  validateLibrary,
  reservedQuestions,
} from "../../src/questions/bank";

describe("offline question library", () => {
  it("contains 605 unique French questions with the expected category and difficulty counts", () => {
    expect(bundledPack.questions).toHaveLength(605);
    expect(new Set(bundledPack.questions.map((q) => q.id)).size).toBe(605);
    for (const category of categories) {
      const rows = bundledPack.questions.filter((q) => q.category === category);
      expect(
        [1, 2, 3].map((d) => rows.filter((q) => q.difficulty === d).length),
      ).toEqual(category === "arts" ? [31, 42, 32] : [30, 40, 30]);
    }
    expect(validateLibrary(emptyLibrary())).toEqual(emptyLibrary());
  });
  it("uses unseen eligible questions first, then the oldest, never another difficulty", () => {
    let library = emptyLibrary();
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const q = drawQuestion(library, "science", 1, new Set(), () => 0)!;
      expect(q.difficulty).toBe(1);
      ids.push(q.id);
      library = recordUsage(library, q.id);
    }
    expect(new Set(ids).size).toBe(30);
    expect(drawQuestion(library, "science", 1, new Set(), () => 0)?.id).toBe(
      ids[0],
    );
    expect(
      drawQuestion(library, "science", 1, new Set(ids), () => 0),
    ).toBeNull();
  });
  it("honors mixed weights and excludes reserved/reported IDs", () => {
    let library = emptyLibrary();
    expect(
      drawQuestion(library, "science", "mixed", new Set(), () => 0)?.difficulty,
    ).toBe(1);
    expect(
      drawQuestion(library, "science", "mixed", new Set(), () =>
        Math.floor(2 ** 32 * 0.5),
      )?.difficulty,
    ).toBe(2);
    expect(
      drawQuestion(library, "science", "mixed", new Set(), () =>
        Math.floor(2 ** 32 * 0.9),
      )?.difficulty,
    ).toBe(3);
    const first = drawQuestion(library, "science", 1, new Set(), () => 0)!;
    library = reportQuestion(library, first.id, "ambiguity");
    expect(
      drawQuestion(library, "science", 1, new Set(), () => 0)?.id,
    ).not.toBe(first.id);
    const reset = resetHistory(recordUsage(library, first.id));
    expect(reset.used).toEqual({});
    expect(reset.reports).toEqual(library.reports);
  });
  it("draws one per category atomically; reserving does not record usage", () => {
    const library = emptyLibrary();
    const card = drawCard(library, 2, new Set(), () => 0, "card")!;
    expect(card.questions.map((q) => q.category)).toEqual(categories);
    expect(card.questions.every((q) => q.difficulty === 2)).toBe(true);
    expect(library.used).toEqual({});
    expect(
      drawCard(
        library,
        2,
        new Set(
          bundledPack.questions
            .filter((q) => q.category === "arts")
            .map((q) => q.id),
        ),
        () => 0,
        "x",
      ),
    ).toBeNull();
  });
  it("rejects invalid packs and conflicts, accepts an identical import idempotently", () => {
    const library = emptyLibrary();
    expect(importPack(library, bundledPack)).toEqual(library);
    expect(() =>
      importPack(library, { ...bundledPack, version: bundledPack.version + 1 }),
    ).toThrow();
    expect(() =>
      importPack(library, {
        ...bundledPack,
        id: "other",
        questions: [{ ...bundledPack.questions[0], answer: "different" }],
      }),
    ).toThrow();
    expect(() =>
      importPack(library, {
        ...bundledPack,
        id: "invalid",
        questions: [
          { ...bundledPack.questions[0], id: "fresh", references: [] },
        ],
      }),
    ).toThrow();
  });
});

it("reserves questions from every unfinished digital final card, excluding completed categories", () => {
  const card = drawCard(emptyLibrary(), 1, new Set(), () => 0, "card")!;
  const g = createGame({
    id: "g",
    startedAt: 1,
    mode: "classic",
    source: "digital",
    difficulty: 1,
    participants: [{ id: "a", name: "A", pawn: "p" }],
  }).state;
  const reserved = reservedQuestions([
    {
      ...g,
      stage: {
        phase: "final-await-category",
        card,
        results: { science: true },
      },
    },
  ]);
  expect(reserved.size).toBe(5);
  expect(
    reserved.has(card.questions.find((q) => q.category === "science")!.id),
  ).toBe(false);
  expect(
    reservedQuestions([
      { ...g, stage: { phase: "game-over", outcome: "abandoned" } },
    ]).size,
  ).toBe(0);
});
