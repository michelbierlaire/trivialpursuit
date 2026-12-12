import { describe, expect, it } from "vitest";
import boardV2 from "../../data/boards/board-v2.json";
import {
  createBoard,
  buildBoardFromLayout,
  validateBoard,
  neighborsOf,
  categories,
} from "../../src/engine/board";
import type { Board, Vertex } from "../../src/engine/board";
import { expectedAdjacency } from "../fixtures/board-oracle";

const expectedCategories = [
  "geography",
  "entertainment",
  "history",
  "arts",
  "science",
  "sports",
];

describe("BRD-001: canonical board", () => {
  const board = createBoard();
  it("has the exact vertices and undirected adjacency", () => {
    expect(board.vertices).toHaveLength(55);
    expect(board.edges).toHaveLength(60);
    expect(board.vertices.map((v) => v.id).sort()).toEqual(
      [...expectedAdjacency.keys()].sort(),
    );
    for (const [id, neighbors] of expectedAdjacency) {
      expect(neighborsOf(board, id)).toEqual([...neighbors].sort());
    }
    expect(() => validateBoard(board)).not.toThrow();
  });
  it("has specified kinds and categories at every vertex", () => {
    expect(categories).toEqual(expectedCategories);
    const vertices = new Map(board.vertices.map((v) => [v.id, v]));
    expect(vertices.get("C")).toMatchObject({ kind: "center" });
    for (let i = 0; i < 6; i++) {
      expect(vertices.get(`R${6 * i}`)).toMatchObject({
        kind: "mastery",
        category: expectedCategories[i],
      });
      expect(vertices.get(`R${6 * i + 3}`)).toMatchObject({ kind: "reroll" });
      for (const k of [1, 2, 4, 5]) {
        expect(vertices.get(`R${6 * i + k}`)).toMatchObject({
          kind: "ordinary",
          category: expectedCategories[(i + k) % 6],
        });
      }
      for (const j of [1, 2, 3]) {
        expect(vertices.get(`S(${i},${j})`)).toMatchObject({
          kind: "ordinary",
          category: expectedCategories[(i + j + 2) % 6],
        });
      }
    }
    for (const cat of expectedCategories) {
      expect(
        board.vertices.filter(
          (v) => v.kind === "ordinary" && v.category === cat,
        ),
      ).toHaveLength(7);
    }
    expect(
      board.vertices
        .filter((v) => v.kind === "center" || v.kind === "reroll")
        .every((v) => !("category" in v)),
    ).toBe(true);
  });
  it("uses regular clockwise ring positions and evenly spaced spokes", () => {
    const vertices = new Map(board.vertices.map((v) => [v.id, v]));
    const c = vertices.get("C")!;
    expect(c.x).toBeCloseTo(0.5);
    expect(c.y).toBeCloseTo(0.5);
    const radius = c.y - vertices.get("R0")!.y;
    expect(radius).toBeGreaterThan(0);
    expect(radius).toBeLessThanOrEqual(0.5);
    for (let k = 0; k < 36; k++) {
      const v = vertices.get(`R${k}`)!;
      const angle = ((-90 + 10 * k) * Math.PI) / 180;
      expect(v.x).toBeCloseTo(c.x + radius * Math.cos(angle), 12);
      expect(v.y).toBeCloseTo(c.y + radius * Math.sin(angle), 12);
    }
    for (let i = 0; i < 6; i++) {
      const r = vertices.get(`R${6 * i}`)!;
      for (let j = 1; j <= 3; j++) {
        const v = vertices.get(`S(${i},${j})`)!;
        expect(v.x).toBeCloseTo(c.x + ((r.x - c.x) * j) / 4, 12);
        expect(v.y).toBeCloseTo(c.y + ((r.y - c.y) * j) / 4, 12);
      }
    }
  });
  it("is deeply immutable and reproducible", () => {
    expect(createBoard()).toEqual(board);
    expect(Object.isFrozen(board)).toBe(true);
    expect(Object.isFrozen(board.vertices)).toBe(true);
    expect(Object.isFrozen(board.edges)).toBe(true);
    expect(board.vertices.every(Object.isFrozen)).toBe(true);
    expect(board.edges.every(Object.isFrozen)).toBe(true);
  });
  it("rejects unknown vertex lookups", () => {
    expect(() => neighborsOf(board, "missing")).toThrow(/vertex/i);
  });
});

describe("Board validation", () => {
  const board = createBoard();
  const change = (id: string, patch: Partial<Vertex>): Board => ({
    ...board,
    vertices: board.vertices.map((v) =>
      v.id === id ? ({ ...v, ...patch } as Vertex) : v,
    ),
  });
  const invalid: [string, Board][] = [
    [
      "duplicate vertex",
      { ...board, vertices: [...board.vertices, board.vertices[0]!] },
    ],
    ["empty ID", change("C", { id: "" })],
    [
      "unknown category",
      change("R1", { category: "wrong" } as unknown as Partial<Vertex>),
    ],
    [
      "unknown kind",
      change("R1", { kind: "wrong" } as unknown as Partial<Vertex>),
    ],
    ["non-finite coordinate", change("R1", { x: NaN })],
    ["negative coordinate", change("R1", { x: -0.1 })],
    ["out-of-range coordinate", change("R1", { y: 1.1 })],
    ["non-finite y", change("R1", { y: Infinity })],
    ["center with category", change("C", { category: "geography" })],
    ["multiple centers", change("R3", { kind: "center" })],
    ["missing center", change("C", { kind: "reroll" })],
    ["missing mastery category", change("R0", { category: "sports" })],
    ["unbalanced ordinary categories", change("R1", { category: "sports" })],
    [
      "unknown edge endpoint",
      { ...board, edges: [...board.edges, ["C", "missing"]] },
    ],
    [
      "unknown first endpoint",
      { ...board, edges: [...board.edges, ["missing", "C"]] },
    ],
    ["self-loop", { ...board, edges: [...board.edges, ["C", "C"]] }],
    ["duplicate edge", { ...board, edges: [...board.edges, board.edges[0]!] }],
    [
      "reverse duplicate edge",
      {
        ...board,
        edges: [...board.edges, [board.edges[0]![1], board.edges[0]![0]]],
      },
    ],
    [
      "disconnected vertex",
      { ...board, edges: board.edges.filter((e) => !e.includes("R1")) },
    ],
  ];
  it.each(invalid)("rejects %s", (_name, bad) => {
    expect(() => validateBoard(bad)).toThrow();
  });
});

describe("board layout files", () => {
  const layout = {
    sectors: categories.map((station, index) => ({
      station,
      arc: [1, 2, 3, 4, 5, 6].map((offset) =>
        offset === 2 || offset === 5
          ? "reroll"
          : categories[(index + offset) % 6]!,
      ),
      branche: [1, 2, 3, 4, 5].map(
        (step) => categories[(index + step + 2) % 6]!,
      ),
    })),
  };

  it("uses the configured category order on the ring and spokes", () => {
    const vertices = new Map(createBoard(2).vertices.map((v) => [v.id, v]));
    boardV2.sectors.forEach(({ station, arc, branche }, i) => {
      expect(vertices.get(`R${7 * i}`)).toMatchObject({
        kind: "mastery",
        category: station,
      });
      arc.forEach((cell, j) => {
        const vertex = vertices.get(`R${7 * i + j + 1}`);
        if (cell === "reroll") {
          expect(vertex?.kind).toBe("reroll");
        } else {
          expect(vertex).toMatchObject({ kind: "ordinary", category: cell });
        }
      });
      branche.forEach((category, j) => {
        expect(vertices.get(`S(${i},${j + 1})`)).toMatchObject({
          kind: "ordinary",
          category,
        });
      });
    });
  });

  it("reads the category order from the file", () => {
    const sectors = layout.sectors.map(({ station, arc, branche }) => ({
      station,
      arc: [...arc].reverse(),
      branche: [...branche].reverse(),
    }));
    const board = buildBoardFromLayout({ sectors });
    expect(board.vertices.find((v) => v.id === "S(0,1)")?.category).toBe(
      "entertainment",
    );
    expect(board.vertices.find((v) => v.id === "R1")?.category).toBe(
      "geography",
    );
    expect(board.edges).toEqual(createBoard(2).edges);
  });

  it.each([
    null,
    { sectors: [] },
    {
      sectors: [
        { ...layout.sectors[0], station: "unknown" },
        ...layout.sectors.slice(1),
      ],
    },
    {
      sectors: [
        { ...layout.sectors[0], branche: ["reroll"] },
        ...layout.sectors.slice(1),
      ],
    },
    {
      sectors: [
        {
          ...layout.sectors[0],
          arc: ["unknown", ...layout.sectors[0]!.arc.slice(1)],
        },
        ...layout.sectors.slice(1),
      ],
    },
  ])("rejects malformed layout %j", (invalid) => {
    expect(() => buildBoardFromLayout(invalid)).toThrow(/layout/);
  });
});
