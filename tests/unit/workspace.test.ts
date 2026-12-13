import { describe, expect, it } from "vitest";
import { createBoard } from "../../src/engine/board";
import { createGame, transition } from "../../src/engine/game";
import type { Command } from "../../src/engine/game";
import {
  emptyWorkspace,
  withGame,
  encodeBackup,
  parseBackup,
  activeGame,
  validateWorkspace,
  removeGame,
} from "../../src/storage/workspace";
import type { Workspace } from "../../src/storage/workspace";
const board = createBoard();
const created = createGame({
  id: "game",
  startedAt: 1,
  source: "physical",
  mode: "classic",
  difficulty: "mixed",
  participants: [{ id: "a", name: "Alice", profileId: "p", pawn: "one" }],
});
const initial = withGame(
  { ...emptyWorkspace(), profiles: [{ id: "p", name: "Alice" }] },
  created.state,
  created.events,
);
function afterRoll() {
  const r = transition(board, created.state, {
    type: "roll",
    die: 4,
    expectedRevision: 0,
  });
  if (!r.ok) throw Error("test fixture");
  return withGame(initial, r.state, r.events);
}
describe("versioned workspace backup", () => {
  it("round trips exact rolled destination, event sequence, preferences and IDs", () => {
    const w = {
      ...afterRoll(),
      preferences: { largeText: true },
      notice: "Relance !",
    };
    const restored = parseBackup(encodeBackup(w));
    expect(restored).toEqual(w);
    expect(activeGame(restored)?.stage).toMatchObject({
      phase: "await-destination",
      die: 4,
    });
  });
  it("restores a pending roll on either layout in the same backup", () => {
    const old = afterRoll();
    const legacy = activeGame(old)!;
    expect(legacy).not.toHaveProperty("boardVersion");
    expect(legacy.stage).toMatchObject({
      phase: "await-destination",
      destinations: ["R0", "R12", "R18", "R24", "R30", "R6"],
    });

    const expandedGame = createGame({
      id: "expanded",
      startedAt: 2,
      source: "physical",
      mode: "classic",
      difficulty: "mixed",
      boardVersion: 2,
      participants: [{ id: "b", name: "Bob", pawn: "two" }],
    });
    const pending = transition(createBoard(2), expandedGame.state, {
      type: "roll",
      die: 4,
      expectedRevision: 0,
    });
    if (!pending.ok) throw Error("test fixture");
    const mixed = withGame(old, pending.state, [
      ...expandedGame.events,
      ...pending.events,
    ]);
    const restored = parseBackup(encodeBackup(mixed));
    expect(restored.games[0]).toEqual(legacy);
    expect(activeGame(restored)).toMatchObject({
      boardVersion: 2,
      stage: {
        phase: "await-destination",
        destinations: Array.from({ length: 6 }, (_, i) => `S(${i},4)`),
      },
    });
  });
  it("keeps multiple games without losing events and deletes a chosen game only", () => {
    const second = createGame({
      id: "second",
      startedAt: 2,
      source: "physical",
      mode: "quick",
      difficulty: 1,
      participants: [{ id: "b", name: "Bob", pawn: "two" }],
    });
    const w = withGame(initial, second.state, second.events);
    expect(w.games.map((g) => g.id)).toEqual(["game", "second"]);
    expect(activeGame(w)?.id).toBe("second");
    const next = removeGame(w, "second");
    expect(next.games.map((g) => g.id)).toEqual(["game"]);
    expect(next.activeGameId).toBeNull();
    expect(next.events).toEqual(initial.events);
    expect(w.games).toHaveLength(2);
  });
  it("deduplicates identical imported events and rejects conflicts", () => {
    const w = { ...initial, events: [...initial.events, ...initial.events] };
    expect(parseBackup(JSON.stringify(w))).toEqual(initial);
    const conflicting = { ...initial.events[0], startedAt: 2 };
    expect(() =>
      parseBackup(JSON.stringify({ ...w, events: [...w.events, conflicting] })),
    ).toThrow();
  });
  it.each([
    { schemaVersion: 3 },
    { revision: -1 },
    { activeGameId: "missing" },
    { preferences: { largeText: "yes" } },
    { profiles: [{ id: "p", name: "" }] },
    { profiles: [] },
    { games: [] },
    { events: [] },
  ])("rejects corrupted or unsupported workspace %j", (patch) => {
    expect(() =>
      parseBackup(JSON.stringify({ ...initial, ...patch })),
    ).toThrow();
  });
  it.each([
    { schemaVersion: 2 },
    { boardVersion: 99 },
    { activeIndex: 5 },
    { revision: -1 },
    { eventSequence: 99 },
    { source: "unsupported" },
    { stage: { phase: "unknown" } },
    { stage: { phase: "await-destination", die: 4, destinations: ["C"] } },
    { players: [{ ...created.state.players[0], position: "missing" }] },
    { players: [{ ...created.state.players[0], quarters: ["arts", "arts"] }] },
  ])("rejects invalid snapshots %j", (patch) => {
    expect(() =>
      validateWorkspace({
        ...initial,
        games: [{ ...created.state, ...patch }],
      } as Workspace),
    ).toThrow();
  });
  it("rejects malformed JSON and inconsistent verdict counts", () => {
    expect(() => parseBackup("not json")).toThrow();
    const g = created.state;
    const player = g.players[0]!;
    expect(() =>
      validateWorkspace({
        ...initial,
        games: [
          {
            ...g,
            players: [
              {
                ...player,
                counts: {
                  ...player.counts,
                  arts: { correct: 1, incorrect: 0 },
                },
              },
            ],
          },
        ],
      }),
    ).toThrow();
  });
});

it("validates every snapshot in a complete classic physical game, including final card verdicts", () => {
  let w = initial;
  function apply(command: Command) {
    const previous = activeGame(w)!;
    const r = transition(board, previous, {
      ...command,
      expectedRevision: previous.revision,
    });
    if (!r.ok) throw Error(r.reason);
    w = withGame(w, r.state, r.events);
    if (r.state.stage.phase === "await-question") {
      const request = r.state.stage.request;
      apply(
        request.kind === "regular"
          ? {
              type: "provide-question",
              question: { source: "physical", category: request.category },
            }
          : { type: "provide-card", card: { source: "physical", id: "final" } },
      );
    }
    expect(parseBackup(encodeBackup(w))).toEqual(w);
  }
  for (let i = 0; i < 6; i++) {
    apply({ type: "roll", die: i === 0 ? 4 : 6 });
    apply({ type: "move", destination: "R" + i * 6 });
    apply({ type: "verdict", correct: true });
  }
  apply({ type: "roll", die: 4 });
  apply({ type: "move", destination: "C" });
  for (const category of [
    "history",
    "arts",
    "science",
    "sports",
    "geography",
    "entertainment",
  ] as const) {
    apply({ type: "choose-category", category });
    apply({ type: "verdict", correct: true });
  }
  expect(activeGame(w)?.stage).toMatchObject({
    phase: "game-over",
    outcome: "won",
  });
});

it("preserves a verdict checkpoint in a backup and rejects a mismatched checkpoint", () => {
  let w = initial;
  for (const command of [
    { type: "roll", die: 4 },
    { type: "move", destination: "R0" },
    {
      type: "provide-question",
      question: { source: "physical", category: "geography" },
    },
  ] satisfies Command[]) {
    const state = activeGame(w)!;
    const result = transition(board, state, {
      ...command,
      expectedRevision: state.revision,
    });
    if (!result.ok) throw Error(result.reason);
    w = withGame(w, result.state, result.events);
  }
  const before = activeGame(w)!;
  const result = transition(board, before, {
    type: "verdict",
    correct: true,
    expectedRevision: before.revision,
  });
  if (!result.ok) throw Error(result.reason);
  const recorded = withGame(w, result.state, result.events, before);
  expect(parseBackup(encodeBackup(recorded)).verdictBefore).toEqual(before);
  expect(() =>
    validateWorkspace({
      ...recorded,
      verdictBefore: { ...before, eventSequence: before.eventSequence + 1 },
    }),
  ).toThrow();
});

it("migrates existing version-one physical backups without losing games", () => {
  const { library: _, ...old } = initial;
  void _;
  expect(validateWorkspace({ ...old, schemaVersion: 1 })).toEqual(initial);
});
it("round-trips a digital game", () => {
  const digital = createGame({
    ...created.state,
    id: "digital",
    source: "digital",
    participants: [{ id: "a", name: "Alice", pawn: "one" }],
  });
  const w = withGame(emptyWorkspace(), digital.state, digital.events);
  expect(parseBackup(encodeBackup(w))).toEqual(w);
});
