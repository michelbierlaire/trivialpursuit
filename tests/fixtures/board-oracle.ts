// Independent expected adjacency: each vertex lists its own neighbors.
// No imports from the production engine.
const ring = Array.from({ length: 36 }, (_, k) => `R${k}`);
const spokes = Array.from({ length: 6 }, (_, i) =>
  [1, 2, 3].map((j) => `S(${i},${j})`),
);
export const expectedAdjacency: ReadonlyMap<string, readonly string[]> =
  new Map([
    ["C", spokes.map((s) => s[0]!)],
    ...ring.map((id, k): [string, string[]] => [
      id,
      [
        ring[(k + 35) % 36]!,
        ring[(k + 1) % 36]!,
        ...(k % 6 === 0 ? [spokes[k / 6]![2]!] : []),
      ],
    ]),
    ...spokes.flatMap((s, i): [string, string[]][] => [
      [s[0]!, ["C", s[1]!]],
      [s[1]!, [s[0]!, s[2]!]],
      [s[2]!, [s[1]!, ring[6 * i]!]],
    ]),
  ]);

// Boolean directed-edge dynamic programming, rather than recursive walk enumeration.
export function oracle(start: string, die: number): string[] {
  const directedEdges = [...expectedAdjacency].flatMap(([u, ns]) =>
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
