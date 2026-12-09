import { neighborsOf } from "./board";
import type { Board, VertexId } from "./board";

/** Exact-length non-backtracking walks; only terminal vertices are deduplicated.
 * No occupancy, arrival effects or previous-turn direction enter this calculation.
 */
export function legalDestinations(
  board: Board,
  start: VertexId,
  die: number,
): VertexId[] {
  if (!Number.isInteger(die) || die < 1 || die > 6)
    throw new RangeError("Die must be an integer from 1 to 6");
  const adjacency = new Map(
    board.vertices.map((v) => [v.id, neighborsOf(board, v.id)]),
  );
  if (!adjacency.has(start)) throw new RangeError(`Unknown vertex: ${start}`);
  const destinations = new Set<VertexId>();
  function visit(
    current: VertexId,
    previous: VertexId | undefined,
    remaining: number,
  ): void {
    if (remaining === 0) {
      destinations.add(current);
      return;
    }
    for (const next of adjacency.get(current)!) {
      if (next !== previous) visit(next, current, remaining - 1);
    }
  }
  visit(start, undefined, die);
  return [...destinations].sort();
}
