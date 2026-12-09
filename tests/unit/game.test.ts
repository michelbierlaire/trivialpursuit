import { describe, expect, it } from "vitest";
import { categories } from "../../src/engine/board";
import { createGame, transition } from "../../src/engine/game";
import type { Command, GameConfig, GameState } from "../../src/engine/game";
import {
  apply,
  answer,
  board,
  card,
  config,
  enterFinal,
  finalAnswer,
  game,
  move,
  question,
} from "../fixtures/game";

function reject(
  state: GameState,
  command: Command,
  reason: string,
  revision = state.revision,
) {
  const before = JSON.stringify(state);
  const r = transition(board, state, {
    ...command,
    expectedRevision: revision,
  });
  expect(r).toEqual({ ok: false, reason, state, events: [] });
  expect(r.state).toBe(state);
  expect(JSON.stringify(state)).toBe(before);
}
describe("Configuration and initialization (MOV-001, PLR-001)", () => {
  it("preserves participant order, initializes immutable state and emits start", () => {
    const { state, events } = game();
    expect(state).toMatchObject({
      schemaVersion: 1,
      id: "game-1",
      revision: 0,
      eventSequence: 1,
      activeIndex: 0,
      stage: { phase: "await-roll" },
      source: "physical",
      mode: "classic",
      difficulty: "mixed",
    });
    expect(
      state.players.map((p) => [p.id, p.position, p.quarters, p.finalBlocked]),
    ).toEqual([
      ["a", "C", [], false],
      ["b", "C", [], false],
    ]);
    expect(state.players[0]?.counts.arts).toEqual({ correct: 0, incorrect: 0 });
    expect(events).toEqual([
      {
        type: "started",
        gameId: "game-1",
        sequence: 1,
        startedAt: 100,
        participants: config.participants,
      },
    ]);
    expect(Object.isFrozen(state)).toBe(true);
    expect(Object.isFrozen(state.players[0]?.counts.arts)).toBe(true);
  });
  it("supports 1 and 6 participants and fixed selected difficulty", () => {
    expect(
      game({ participants: [config.participants[0]!], difficulty: 1 }).state
        .players,
    ).toHaveLength(1);
    expect(
      game({
        participants: Array.from({ length: 6 }, (_, i) => ({
          id: String(i),
          name: "Same name",
          pawn: String(i),
        })),
      }).state.players,
    ).toHaveLength(6);
  });
  it.each([
    { participants: [] },
    {
      participants: Array.from({ length: 7 }, (_, i) => ({
        id: String(i),
        name: "P",
        pawn: String(i),
      })),
    },
    { id: "" },
    { startedAt: -1 },
    { startedAt: NaN },
    { mode: "bad" },
    { source: "bad" },
    { difficulty: 7 },
    { participants: [{ id: "", name: "A", pawn: "a" }] },
    { participants: [{ id: "a", name: " ", pawn: "a" }] },
    { participants: [{ id: "a", name: "A", pawn: "" }] },
    { participants: [{ id: "a", name: "A", pawn: "a", profileId: "" }] },
    {
      participants: [
        config.participants[0],
        { ...config.participants[1], id: "a" },
      ],
    },
    {
      participants: [
        config.participants[0],
        { ...config.participants[1], pawn: "red" },
      ],
    },
    {
      participants: [
        config.participants[0],
        { ...config.participants[1], profileId: "p-a" },
      ],
    },
  ])("rejects invalid config %j", (overrides) => {
    expect(() =>
      createGame({ ...config, ...overrides } as GameConfig),
    ).toThrow();
  });
  it("copies config rather than freezing caller input", () => {
    const participant = { id: "X", name: "Before", pawn: "x" };
    const { state } = game({ participants: [participant] });
    participant.name = "After";
    expect(state.players[0]?.name).toBe("Before");
  });
});
describe("Regular turns and rewards", () => {
  it("wrong answer advances; shared cells allowed; right answer retains player and updates counts", () => {
    let state = move(game().state, 1, "S(0,1)");
    expect(state.stage).toEqual({
      phase: "await-question",
      request: { kind: "regular", category: "arts", mastery: false },
    });
    const wrong = answer(state, false);
    expect(wrong.events).toEqual([
      {
        type: "answer",
        gameId: "game-1",
        sequence: 2,
        participantId: "a",
        profileId: "p-a",
        category: "arts",
        source: "physical",
        correct: false,
        final: false,
      },
    ]);
    expect(wrong.state.activeIndex).toBe(1);
    expect(wrong.state.players[0]?.counts.arts).toEqual({
      correct: 0,
      incorrect: 1,
    });
    state = move(wrong.state, 1, "S(0,1)");
    const right = answer(state, true);
    expect(right.state.players.map((p) => p.position)).toEqual([
      "S(0,1)",
      "S(0,1)",
    ]);
    expect(right.state.activeIndex).toBe(1);
    expect(right.state.players[1]?.counts.arts).toEqual({
      correct: 1,
      incorrect: 0,
    });
    expect(right.state.players[1]?.quarters).toEqual([]);
    expect(right.events[0]).not.toHaveProperty("profileId");
    expect(right.events[0]).not.toHaveProperty("difficulty");
    state = answer(move(right.state, 1, "S(0,2)"), false).state;
    expect(state.activeIndex).toBe(0);
  });
  it("station success grants one quarter; reroll no question; acquired station is ordinary", () => {
    let state = move(game().state, 4, "R0");
    expect(state.stage).toMatchObject({
      request: { kind: "regular", category: "geography", mastery: true },
    });
    state = answer(state, true).state;
    expect(state.players[0]?.quarters).toEqual(["geography"]);
    state = move(state, 3, "R3");
    expect(state.stage).toEqual({ phase: "await-roll" });
    state = move(state, 3, "R0");
    expect(state.stage).toMatchObject({ request: { mastery: false } });
    state = answer(state, true).state;
    expect(state.players[0]?.quarters).toEqual(["geography"]);
  });
  it("station failure earns nothing and switches player", () => {
    const s = answer(move(game().state, 4, "R0"), false).state;
    expect(s.activeIndex).toBe(1);
    expect(s.players[0]?.quarters).toEqual([]);
  });
  it("center without quarters allows any category, not a mastery reward", () => {
    let s = answer(move(game().state, 1, "S(0,1)"), true).state;
    s = move(s, 1, "C");
    expect(s.stage.phase).toBe("await-category");
    s = apply(s, { type: "choose-category", category: "sports" }).state;
    s = answer(s, true).state;
    expect(s.players[0]?.quarters).toEqual([]);
    expect(s.players[0]?.counts.sports.correct).toBe(1);
  });
  it("crossing center, station or reroll does not trigger effects", () => {
    let s = answer(move(game().state, 4, "R0"), true).state;
    s = move(s, 5, "S(1,1)");
    expect(s.stage).toMatchObject({
      phase: "await-question",
      request: { category: "science", mastery: false },
    });
    s = answer(s, true).state;
    s = move(s, 4, "R7"); // crosses mastery station R6
    expect(s.stage).toMatchObject({
      request: { category: "history", mastery: false },
    });
    s = answer(s, true).state;
    s = move(s, 3, "R10"); // crosses reroll R9
    expect(s.stage).toMatchObject({
      request: { category: "sports", mastery: false },
    });
    expect(s.players[0]?.quarters).toEqual(["geography"]);
  });
  it("solo wrong verdict retains same player, advances revision", () => {
    const s = answer(
      move(
        game({ participants: [config.participants[0]!] }).state,
        1,
        "S(0,1)",
      ),
      false,
    ).state;
    expect(s.activeIndex).toBe(0);
    expect(s.stage.phase).toBe("await-roll");
  });
  it("digital question must be revealed before verdict; actual difficulty recorded; snapshots isolated", () => {
    let s = move(game({ source: "digital" }).state, 1, "S(0,1)");
    const q = {
      ...(question("arts", "digital") as Extract<
        ReturnType<typeof question>,
        { source: "digital" }
      >),
      variants: ["original"],
    };
    s = apply(s, { type: "provide-question", question: q }).state;
    expect(s.stage.phase).toBe("await-reveal");
    reject(s, { type: "verdict", correct: true }, "wrong-phase");
    q.variants = ["changed"];
    expect(s.stage).toMatchObject({ question: { variants: ["original"] } });
    s = apply(s, { type: "reveal" }).state;
    const r = apply(s, { type: "verdict", correct: true });
    expect(r.events[0]).toMatchObject({
      source: "digital",
      difficulty: 2,
      final: false,
    });
  });
  it("quick mode wins immediately on sixth mastery, and produces answer then completion", () => {
    let s = game({ mode: "quick" }).state;
    for (let i = 0; i < 5; i++)
      s = answer(move(s, i === 0 ? 4 : 6, `R${6 * i}`), true).state;
    const r = answer(move(s, 6, "R30"), true);
    expect(r.state.stage).toEqual({
      phase: "game-over",
      outcome: "won",
      winnerId: "a",
    });
    expect(r.state.players[0]?.quarters).toEqual(categories);
    expect(r.events.map((e) => [e.type, e.sequence])).toEqual([
      ["answer", 7],
      ["ended", 8],
    ]);
    expect(r.events[1]).toMatchObject({ outcome: "won", winnerId: "a" });
    reject(r.state, { type: "roll", die: 1 }, "game-over");
  });
});
describe("Rejections and source switching (RULE-006, Q-001)", () => {
  it("rejects stale revision, illegal die and destination, duplicate actions, wrong phases", () => {
    let s = game().state;
    reject(s, { type: "roll", die: 1 }, "stale-revision", -1);
    for (const d of [0, 7, 1.2, NaN])
      reject(s, { type: "roll", die: d }, "invalid-die");
    for (const cmd of [
      { type: "move", destination: "R0" },
      { type: "choose-category", category: "arts" },
      { type: "provide-question", question: question("arts") },
      { type: "provide-card", card: card() },
      { type: "reveal" },
      { type: "verdict", correct: true },
    ] as Command[])
      reject(s, cmd, "wrong-phase");
    s = apply(s, { type: "roll", die: 1 }).state;
    expect(s.stage).toMatchObject({
      phase: "await-destination",
      die: 1,
      destinations: [
        "S(0,1)",
        "S(1,1)",
        "S(2,1)",
        "S(3,1)",
        "S(4,1)",
        "S(5,1)",
      ],
    });
    reject(s, { type: "roll", die: 1 }, "stale-revision", 0);
    reject(s, { type: "roll", die: 1 }, "wrong-phase");
    reject(s, { type: "move", destination: "R0" }, "illegal-destination");
    reject(s, { type: "move", destination: "missing" }, "illegal-destination");
    s = apply(s, { type: "move", destination: "S(0,1)" }).state;
    reject(s, { type: "provide-card", card: card() }, "wrong-phase");
    reject(
      s,
      { type: "provide-question", question: question("science") },
      "invalid-question",
    );
    reject(
      s,
      { type: "provide-question", question: question("arts", "digital") },
      "invalid-question",
    );
    s = apply(s, {
      type: "provide-question",
      question: question("arts"),
    }).state;
    reject(s, { type: "reveal" }, "wrong-phase");
    reject(
      s,
      { type: "provide-question", question: question("arts") },
      "wrong-phase",
    );
    reject(
      s,
      { type: "verdict", correct: "yes" } as unknown as Command,
      "invalid-verdict",
    );
    s = apply(s, { type: "verdict", correct: true }).state;
    reject(
      s,
      { type: "verdict", correct: true },
      "stale-revision",
      s.revision - 1,
    );
  });
  it("can switch sources before resolution but not mid-question or mid-card", () => {
    let s = game().state;
    reject(
      s,
      { type: "switch-source", source: "physical" },
      "unchanged-source",
    );
    reject(
      s,
      { type: "switch-source", source: "bad" } as unknown as Command,
      "invalid-source",
    );
    s = apply(s, { type: "switch-source", source: "digital" }).state;
    s = apply(s, { type: "roll", die: 1 }).state;
    s = apply(s, { type: "switch-source", source: "physical" }).state;
    s = apply(s, { type: "move", destination: "S(0,1)" }).state;
    s = apply(s, { type: "switch-source", source: "digital" }).state;
    expect(s.stage.phase).toBe("await-question");
    s = apply(s, {
      type: "provide-question",
      question: question("arts", "digital"),
    }).state;
    reject(s, { type: "switch-source", source: "physical" }, "wrong-phase");
    s = apply(s, { type: "reveal" }).state;
    reject(s, { type: "switch-source", source: "physical" }, "wrong-phase");
    s = apply(s, { type: "verdict", correct: true }).state;
    expect(
      apply(s, { type: "switch-source", source: "physical" }).state.source,
    ).toBe("physical");
  });
  it("rejects digital question malformed or outside selected difficulty", () => {
    const s = move(
      game({ source: "digital", difficulty: 1 }).state,
      1,
      "S(0,1)",
    );
    const q = question("arts", "digital") as Extract<
      ReturnType<typeof question>,
      { source: "digital" }
    >;
    for (const invalid of [
      { ...q, id: "" },
      { ...q, difficulty: 0 },
      { ...q, prompt: "" },
      { ...q, answer: "" },
      { ...q, variants: [""] },
      { ...q, references: [] },
      { ...q, references: [""] },
      q,
    ]) {
      reject(
        s,
        { type: "provide-question", question: invalid } as Command,
        "invalid-question",
      );
    }
    expect(
      apply(s, { type: "provide-question", question: { ...q, difficulty: 1 } })
        .state.stage.phase,
    ).toBe("await-reveal");
  });
  it("rejects invalid category and permits switching at center before choosing", () => {
    let s = answer(move(game().state, 1, "S(0,1)"), true).state;
    s = move(s, 1, "C");
    reject(
      s,
      { type: "choose-category", category: "bad" } as unknown as Command,
      "invalid-category",
    );
    s = apply(s, { type: "switch-source", source: "digital" }).state;
    expect(s.stage.phase).toBe("await-category");
  });
  it("abandonment emits one terminal outcome, no winner", () => {
    const r = apply(game().state, { type: "abandon" });
    expect(r.state.stage).toEqual({ phase: "game-over", outcome: "abandoned" });
    expect(r.events).toEqual([
      { type: "ended", gameId: "game-1", sequence: 2, outcome: "abandoned" },
    ]);
    reject(r.state, { type: "abandon" }, "game-over");
  });
});
describe("Classic final card (FINAL-002–006)", () => {
  it("all 64 answer sequences, any order, stop at third correct or fourth incorrect", () => {
    const start = apply(enterFinal().state, {
      type: "provide-card",
      card: card(),
    }).state;
    const order = [
      "sports",
      "arts",
      "geography",
      "history",
      "science",
      "entertainment",
    ] as const;
    for (let mask = 0; mask < 64; mask++) {
      let s = start,
        correct = 0,
        incorrect = 0,
        attempts = 0;
      for (let i = 0; i < 6; i++) {
        const outcome = Boolean(mask & (1 << i));
        if (outcome) correct++;
        else incorrect++;
        const r = finalAnswer(s, order[i]!, outcome);
        s = r.state;
        attempts++;
        expect(r.events[0]).toMatchObject({
          type: "answer",
          category: order[i],
          correct: outcome,
          final: true,
          source: "physical",
        });
        if (correct === 3 || incorrect === 4) break;
        expect(s.stage.phase).toBe("final-await-category");
      }
      expect(s.players[0]?.quarters).toEqual(categories);
      expect(
        Object.values(s.players[0]!.counts).reduce(
          (sum, c) => sum + c.correct + c.incorrect,
          0,
        ),
      ).toBe(6 + attempts);
      if (correct === 3) {
        expect(s.stage).toEqual({
          phase: "game-over",
          outcome: "won",
          winnerId: "a",
        });
      } else {
        expect(s.stage.phase).toBe("await-roll");
        expect(s.activeIndex).toBe(1);
        expect(s.players[0]?.finalBlocked).toBe(true);
      }
    }
  });
  it("failure retains quarters and requires leaving and returning for a fresh card", () => {
    let s = apply(enterFinal().state, {
      type: "provide-card",
      card: card(),
    }).state;
    for (const c of categories.slice(0, 4)) s = finalAnswer(s, c, false).state;
    expect(s.players[0]?.position).toBe("C");
    expect(s.players[0]?.finalBlocked).toBe(true);
    s = answer(move(s, 1, "S(0,1)"), false).state; // Bob
    s = move(s, 1, "S(0,1)");
    expect(s.players[0]?.finalBlocked).toBe(false);
    s = answer(s, true).state;
    s = move(s, 1, "C");
    expect(s.stage).toEqual({
      phase: "await-question",
      request: { kind: "final" },
    });
    expect(
      apply(s, { type: "provide-card", card: card("physical", "card-2") }).state
        .stage.phase,
    ).toBe("final-await-category");
  });
  it("digital card reserves six distinct category questions and reveals individually", () => {
    let s = enterFinal("digital").state;
    expect(s.stage).toEqual({
      phase: "await-question",
      request: { kind: "final" },
    });
    reject(
      s,
      { type: "provide-question", question: question("arts", "digital") },
      "wrong-phase",
    );
    const c = card("digital") as Extract<
      ReturnType<typeof card>,
      { source: "digital" }
    >;
    for (const invalid of [
      card(),
      { ...c, id: "" },
      { ...c, questions: c.questions.slice(1) },
      { ...c, questions: [...c.questions.slice(1), c.questions[1]!] },
      { ...c, questions: c.questions.map((q) => ({ ...q, id: "same" })) },
      { ...c, questions: c.questions.map((q) => ({ ...q, answer: "" })) },
    ]) {
      reject(s, { type: "provide-card", card: invalid }, "invalid-card");
    }
    s = apply(s, { type: "provide-card", card: c }).state;
    reject(s, { type: "switch-source", source: "physical" }, "wrong-phase");
    reject(
      s,
      { type: "choose-category", category: "bad" } as unknown as Command,
      "invalid-category",
    );
    s = apply(s, { type: "choose-category", category: "science" }).state;
    expect(s.stage).toMatchObject({
      phase: "final-await-reveal",
      category: "science",
    });
    reject(s, { type: "verdict", correct: true }, "wrong-phase");
    reject(s, { type: "switch-source", source: "physical" }, "wrong-phase");
    s = apply(s, { type: "reveal" }).state;
    reject(s, { type: "switch-source", source: "physical" }, "wrong-phase");
    const r = apply(s, { type: "verdict", correct: true });
    expect(r.events[0]).toMatchObject({ difficulty: 2, final: true });
    expect(r.state.stage).toMatchObject({
      phase: "final-await-category",
      card: c,
      results: { science: true },
    });
    reject(
      r.state,
      { type: "choose-category", category: "science" },
      "category-used",
    );
  });
  it("physical final can be requested immediately if unresolved digital provider fails", () => {
    let s = enterFinal("digital").state;
    s = apply(s, { type: "switch-source", source: "physical" }).state;
    s = apply(s, { type: "provide-card", card: card() }).state;
    expect(s.stage.phase).toBe("final-await-category");
  });
});

it("rejects reused card attempt ID and permits a new card after a failed final", () => {
  let s = apply(enterFinal().state, {
    type: "provide-card",
    card: card(),
  }).state;
  for (const c of categories.slice(0, 4)) s = finalAnswer(s, c, false).state;
  s = answer(move(s, 1, "S(0,1)"), false).state;
  s = answer(move(s, 1, "S(0,1)"), true).state;
  s = move(s, 1, "C");
  reject(s, { type: "provide-card", card: card() }, "invalid-card");
  expect(
    apply(s, {
      type: "provide-card",
      card: card("physical", "another-attempt"),
    }).state.finalCardIds,
  ).toEqual(["card-1", "another-attempt"]);
});
it("round-trips the pending final question and the partial results without a new card or draw", () => {
  let s = apply(enterFinal("digital").state, {
    type: "provide-card",
    card: card("digital"),
  }).state;
  s = finalAnswer(s, "sports", true).state;
  s = apply(s, { type: "choose-category", category: "arts" }).state;
  const restored = JSON.parse(JSON.stringify(s)) as GameState;
  expect(restored).toEqual(s);
  const cmd = { type: "reveal", expectedRevision: s.revision } as const;
  expect(transition(board, restored, cmd)).toEqual(transition(board, s, cmd));
  s = apply(restored, { type: "reveal" }).state;
  const r = apply(s, { type: "verdict", correct: false });
  expect(r.state.stage).toMatchObject({
    phase: "final-await-category",
    results: { sports: true, arts: false },
    card: card("digital"),
  });
  reject(
    r.state,
    { type: "verdict", correct: false },
    "stale-revision",
    s.revision,
  );
});
it("rejects unsupported commands, null question or malformed card without changing state", () => {
  reject(
    game().state,
    { type: "undo" } as unknown as Command,
    "unknown-command",
  );
  const s = move(game({ source: "digital" }).state, 1, "S(0,1)");
  reject(
    s,
    { type: "provide-question", question: null } as unknown as Command,
    "invalid-question",
  );
  const q = question("arts", "digital") as Extract<
    ReturnType<typeof question>,
    { source: "digital" }
  >;
  reject(
    s,
    {
      type: "provide-question",
      question: { ...q, variants: null },
    } as unknown as Command,
    "invalid-question",
  );
  reject(
    s,
    { type: "provide-question", question: { ...q, explanation: " " } },
    "invalid-question",
  );
  expect(
    apply(s, {
      type: "provide-question",
      question: { ...q, explanation: "Explanation" },
    }).state.stage.phase,
  ).toBe("await-reveal");
  const f = enterFinal("digital").state;
  reject(
    f,
    { type: "provide-card", card: null } as unknown as Command,
    "invalid-card",
  );
  reject(
    f,
    {
      type: "provide-card",
      card: { source: "digital", id: "bad", questions: null },
    } as unknown as Command,
    "invalid-card",
  );
});

it("does not freeze or mutate caller-owned restored snapshots during a transition", () => {
  const restored = JSON.parse(JSON.stringify(game().state)) as GameState;
  const player = restored.players[0]!;
  expect(Object.isFrozen(player)).toBe(false);
  const r = apply(restored, { type: "roll", die: 1 });
  expect(Object.isFrozen(player)).toBe(false);
  expect(Object.isFrozen(r.state.players[0])).toBe(true);
  expect(restored.stage.phase).toBe("await-roll");
});
