// Domain-only board data. Coordinates are normalized screen coordinates.
export const categories = Object.freeze([
  "geography",
  "entertainment",
  "history",
  "arts",
  "science",
  "sports",
] as const);
export type Category = (typeof categories)[number];
export type VertexId = string;
type Location = Readonly<{ id: VertexId; x: number; y: number }>;
export type Vertex = Location &
  (
    | Readonly<{ kind: "ordinary" | "mastery"; category: Category }>
    | Readonly<{ kind: "center" | "reroll"; category?: never }>
  );
export type Edge = readonly [VertexId, VertexId];
export interface Board {
  readonly vertices: readonly Vertex[];
  readonly edges: readonly Edge[];
}

const ringId = (k: number): VertexId => `R${k}`;
const spokeId = (i: number, j: number): VertexId => `S(${i},${j})`;
const CENTER = 0.5;
const RADIUS = 0.45; // Adjustable rendering-independent margin.

export type BoardVersion = 1 | 2;

export function createBoard(version: BoardVersion = 1): Board {
  const expanded = version === 2;
  const arcSize = expanded ? 7 : 6;
  const spokeSize = expanded ? 5 : 3;
  const ringSize = categories.length * arcSize;
  const vertices: Vertex[] = [
    { id: "C", x: CENTER, y: CENTER, kind: "center" },
  ];
  const edges: Edge[] = [];
  categories.forEach((category, i) => {
    for (let k = 0; k < arcSize; k++) {
      const index = arcSize * i + k;
      const angle = ((-90 + (360 / ringSize) * index) * Math.PI) / 180;
      const location = {
        id: ringId(index),
        x: CENTER + RADIUS * Math.cos(angle),
        y: CENTER + RADIUS * Math.sin(angle),
      };
      if (k === 0) vertices.push({ ...location, kind: "mastery", category });
      else if (expanded ? k === 2 || k === 5 : k === 3)
        vertices.push({ ...location, kind: "reroll" });
      else
        vertices.push({
          ...location,
          kind: "ordinary",
          category: categories[(i + k) % 6]!,
        });
      edges.push([location.id, ringId((index + 1) % ringSize)]);
      if (k === 0) {
        let previous = "C";
        for (let j = 1; j <= spokeSize; j++) {
          const id = spokeId(i, j);
          const fraction = expanded ? (100 + 67.5 * (j - 1)) / 450 : j / 4;
          vertices.push({
            id,
            kind: "ordinary",
            category: categories[(i + j + 2) % 6]!,
            x: CENTER + (location.x - CENTER) * fraction,
            y: CENTER + (location.y - CENTER) * fraction,
          });
          edges.push([previous, id]);
          previous = id;
        }
        edges.push([previous, location.id]);
      }
    }
  });
  const board = Object.freeze({
    vertices: Object.freeze(vertices.map((v) => Object.freeze(v))),
    edges: Object.freeze(edges.map((e) => Object.freeze(e))),
  });
  validateBoard(board);
  return board;
}

const boards = { 1: createBoard(1), 2: createBoard(2) };

export function boardForVersion(version: BoardVersion = 1): Board {
  return boards[version];
}

/** Return neighbors in canonical lexicographic ID order. */
export function neighborsOf(board: Board, id: VertexId): VertexId[] {
  if (!board.vertices.some((v) => v.id === id))
    throw new RangeError(`Unknown vertex: ${id}`);
  const neighbors: VertexId[] = [];
  for (const [u, v] of board.edges) {
    if (u === id) neighbors.push(v);
    else if (v === id) neighbors.push(u);
  }
  return neighbors.sort();
}

/** Check the graph invariants independently of its construction. */
export function validateBoard(board: Board): void {
  const ids = new Set<VertexId>();
  const mastery = new Map(categories.map((c) => [c, 0]));
  const ordinary = new Map(categories.map((c) => [c, 0]));
  let centerCount = 0;
  for (const v of board.vertices) {
    if (typeof v.id !== "string" || !v.id.trim() || ids.has(v.id)) {
      throw new Error(`Invalid or duplicate vertex ID: ${v.id}`);
    }
    ids.add(v.id);
    if (![v.x, v.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) {
      throw new Error(`Invalid normalized coordinates for vertex ${v.id}`);
    }
    if (v.kind === "ordinary" || v.kind === "mastery") {
      const counts = v.kind === "ordinary" ? ordinary : mastery;
      const count = counts.get(v.category);
      if (count === undefined) throw new Error("Invalid category");
      counts.set(v.category, count + 1);
    } else {
      if (v.kind !== "center" && v.kind !== "reroll")
        throw new Error("Invalid cell kind");
      if ("category" in v) throw new Error("Unexpected category");
      if (v.kind === "center") centerCount++;
    }
  }
  if (centerCount !== 1) throw new Error("Expected one center");
  if ([...mastery.values()].some((n) => n !== 1))
    throw new Error("Expected one mastery per category");
  if (new Set(ordinary.values()).size !== 1)
    throw new Error("Unbalanced ordinary categories");

  const seenEdges = new Set<string>();
  for (const [u, v] of board.edges) {
    if (!ids.has(u) || !ids.has(v)) throw new Error("Unknown edge endpoint");
    if (u === v) throw new Error("Self-loop");
    const key = JSON.stringify([u, v].sort());
    if (seenEdges.has(key)) throw new Error("Duplicate undirected edge");
    seenEdges.add(key);
  }
  // Edges are intrinsically undirected, so adjacency is symmetric by construction.
  const first = board.vertices[0]!.id; // A unique center is already required.
  const visited = new Set<VertexId>([first]);
  const pending = [first];
  for (const id of pending) {
    for (const neighbor of neighborsOf(board, id)) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        pending.push(neighbor);
      }
    }
  }
  if (visited.size !== ids.size) throw new Error("Disconnected board");
}
