import { expect, it } from "vitest";
import { createProfile, renameProfile } from "../../src/players/profiles";
import { projectStatistics, mergeEvents } from "../../src/players/statistics";
import {
  answer,
  apply,
  config,
  game,
  move,
  enterFinal,
  finalAnswer,
  card,
} from "../fixtures/game";
import type { GameEvent } from "../../src/engine/game";

it("keeps stable profile ID on rename and validates names", () => {
  const p = createProfile("p-a", "Alice");
  expect(p).toEqual({ id: "p-a", name: "Alice" });
  expect(renameProfile(p, "Alicia")).toEqual({ id: "p-a", name: "Alicia" });
  expect(p.name).toBe("Alice");
  expect(createProfile("team", "Team", true)).toEqual({
    id: "team",
    name: "Team",
    team: true,
  });
  expect(() => createProfile("", "A")).toThrow();
  expect(() => createProfile("a", " ")).toThrow();
  expect(() => renameProfile(p, " ")).toThrow();
});
it("projects predetermined counts, final answers, source, difficulty and game history, excluding guests", () => {
  const started = enterFinal("digital");
  let s = apply(started.state, {
    type: "provide-card",
    card: card("digital"),
  }).state;
  const events: GameEvent[] = [...started.events];
  for (const [cat, correct] of [
    ["sports", false],
    ["arts", true],
    ["science", true],
    ["history", true],
    ["geography", false],
    ["entertainment", true],
  ] as const) {
    const r = finalAnswer(s, cat, correct);
    s = r.state;
    events.push(...r.events);
  }
  const b = game({ id: "game-2", startedAt: 200 });
  const r = answer(move(b.state, 1, "S(0,1)"), false);
  const guest = answer(move(r.state, 1, "S(0,1)"), true);
  const ended = apply(guest.state, { type: "abandon" });
  events.push(...b.events, ...r.events, ...guest.events, ...ended.events);
  const p = renameProfile(createProfile("p-a", "Alice"), "Alicia");
  const stats = projectStatistics(p.id, events);
  expect(stats).toMatchObject({
    profileId: "p-a",
    gamesPlayed: 2,
    gamesWon: 1,
    gamesCompleted: 1,
    gamesAbandoned: 1,
    total: { correct: 10, incorrect: 3, rate: 10 / 13 },
    byCategory: {
      arts: { correct: 2, incorrect: 1, rate: 2 / 3 },
      sports: { correct: 1, incorrect: 1, rate: 0.5 },
    },
    byDifficulty: {
      1: { correct: 0, incorrect: 0, rate: null },
      2: { correct: 10, incorrect: 2, rate: 10 / 12 },
    },
    bySource: {
      digital: { correct: 10, incorrect: 2, rate: 10 / 12 },
      physical: { correct: 0, incorrect: 1, rate: 0 },
    },
  });
  expect(
    stats.history.map((h) => [
      h.gameId,
      h.startedAt,
      h.status,
      h.answers.correct,
      h.answers.incorrect,
    ]),
  ).toEqual([
    ["game-1", 100, "won", 10, 2],
    ["game-2", 200, "abandoned", 0, 1],
  ]);
  expect(projectStatistics("unknown", events)).toMatchObject({
    gamesPlayed: 0,
    total: { correct: 0, incorrect: 0, rate: null },
    history: [],
  });
});
it("deduplicates imported/replayed events independent of field order and rejects conflicts", () => {
  const g = game();
  const r = answer(move(g.state, 1, "S(0,1)"), true);
  const events = [...g.events, ...r.events];
  const restored = JSON.parse(JSON.stringify(events)) as GameEvent[];
  const reversedKeys = Object.fromEntries(
    Object.entries(restored[1]!).reverse(),
  ) as unknown as GameEvent;
  expect(mergeEvents(events, [...restored, reversedKeys])).toEqual(events);
  expect(projectStatistics("p-a", [...events, ...restored]).total).toEqual({
    correct: 1,
    incorrect: 0,
    rate: 1,
  });
  expect(() =>
    mergeEvents(events, [{ ...r.events[0], correct: false } as GameEvent]),
  ).toThrow(/conflict/i);
  expect(projectStatistics("p-a", events).history[0]?.status).toBe(
    "in-progress",
  );
});
it("counts losses for permanent participants and sorts history chronologically", () => {
  const g = game({
    participants: [
      config.participants[0]!,
      { ...config.participants[1]!, profileId: "p-b" },
    ],
    mode: "quick",
    startedAt: 200,
  });
  let s = g.state;
  const events: GameEvent[] = [...g.events];
  for (let i = 0; i < 6; i++) {
    const r = answer(move(s, i ? 6 : 4, `R${6 * i}`), true);
    s = r.state;
    events.push(...r.events);
  }
  const prior = game({
    id: "prior",
    startedAt: 50,
    participants: [{ ...config.participants[1]!, profileId: "p-b" }],
  });
  expect(projectStatistics("p-b", [...events, ...prior.events])).toMatchObject({
    gamesPlayed: 2,
    gamesCompleted: 1,
    gamesWon: 0,
    history: [
      { gameId: "prior", status: "in-progress" },
      { gameId: "game-1", status: "lost" },
    ],
  });
});
it("rejects orphan, invalid sequence, conflicting profile identity and events after termination", () => {
  const g = game();
  const r = answer(move(g.state, 1, "S(0,1)"), true);
  const e = r.events[0]!;
  expect(() => projectStatistics("p-a", [e])).toThrow();
  expect(() =>
    projectStatistics("p-a", [...g.events, { ...e, sequence: 3 }]),
  ).toThrow();
  expect(() =>
    projectStatistics("p-a", [
      ...g.events,
      { ...e, profileId: "other" } as GameEvent,
    ]),
  ).toThrow();
  expect(() =>
    projectStatistics("p-a", [
      ...g.events,
      { ...e, participantId: "unknown" } as GameEvent,
    ]),
  ).toThrow();
  const ended = apply(g.state, { type: "abandon" });
  expect(() =>
    projectStatistics("p-a", [
      ...g.events,
      ...ended.events,
      { ...e, sequence: 3 },
    ]),
  ).toThrow();
});

it("rejects malformed event keys, outcome, answer payload and participant list", () => {
  const g = game(),
    r = answer(move(g.state, 1, "S(0,1)"), true),
    e = r.events[0]!;
  for (const invalid of [
    { ...e, gameId: "" },
    { ...e, sequence: 0 },
    { ...e, sequence: 1.5 },
    { ...e, category: "wrong" },
    { ...e, source: "unknown" },
    { ...e, correct: 1 },
    { ...e, final: "yes" },
    { ...e, difficulty: 1 },
    { ...e, source: "digital" },
    { ...e, source: "digital", difficulty: 4 },
    { ...e, type: "unknown" },
    {
      type: "ended",
      gameId: "game-1",
      sequence: 2,
      outcome: "won",
      winnerId: "missing",
    },
    { type: "ended", gameId: "game-1", sequence: 2, outcome: "unknown" },
  ]) {
    expect(() =>
      projectStatistics("p-a", [...g.events, invalid as GameEvent]),
    ).toThrow();
  }
  expect(() =>
    projectStatistics("p-a", [{ ...g.events[0], sequence: 2 } as GameEvent]),
  ).toThrow();
  expect(() =>
    projectStatistics("p-a", [
      {
        ...g.events[0],
        participants: [config.participants[0], config.participants[0]],
      } as GameEvent,
    ]),
  ).toThrow();
  expect(() =>
    projectStatistics("p-a", [
      ...g.events,
      { ...g.events[0], sequence: 2 } as GameEvent,
    ]),
  ).toThrow();
});
