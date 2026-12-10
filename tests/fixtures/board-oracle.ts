// Independent expected adjacency: each vertex lists its own neighbors.
// No imports from the production engine.
function adjacency(
  arc: number,
  interior: number,
): ReadonlyMap<string, readonly string[]> {
  const ring = Array.from({ length: 6 * arc }, (_, k) => `R${k}`);
  const spokes = Array.from({ length: 6 }, (_, i) =>
    Array.from({ length: interior }, (_, j) => `S(${i},${j + 1})`),
  );
  return new Map([
    ["C", spokes.map((s) => s[0]!)],
    ...ring.map((id, k): [string, string[]] => [
      id,
      [
        ring[(k + ring.length - 1) % ring.length]!,
        ring[(k + 1) % ring.length]!,
        ...(k % arc === 0 ? [spokes[k / arc]![interior - 1]!] : []),
      ],
    ]),
    ...spokes.flatMap((s, i) =>
      s.map((id, j): [string, string[]] => [
        id,
        [s[j - 1] ?? "C", s[j + 1] ?? ring[arc * i]!],
      ]),
    ),
  ]);
}
export const expectedAdjacency = adjacency(6, 3);
export const expandedAdjacency = adjacency(7, 5);

// Boolean directed-edge dynamic programming, rather than recursive walk enumeration.
export function oracle(
  start: string,
  die: number,
  graph = expectedAdjacency,
): string[] {
  const directedEdges = [...graph].flatMap(([u, ns]) =>
    ns.map((v) => [u, v] as const),
  );
  let reachable = directedEdges.map(([u]) => u === start);
  for (let step = 1; step < die; step++) {
    reachable = directedEdges.map(([v, w]) =>
      directedEdges.some(
        ([u, head], i) => reachable[i] && head === v && u !== w,
      ),
    );
  }
  return [
    ...new Set(directedEdges.filter((_, i) => reachable[i]).map(([, v]) => v)),
  ].sort();
}
