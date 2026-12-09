import { expect, it } from "vitest";
import { resolvePending } from "../../src/application/contracts";
import type { QuestionProvider } from "../../src/application/contracts";
import {
  apply,
  board,
  card,
  enterFinal,
  game,
  move,
  question,
} from "../fixtures/game";
import { transition } from "../../src/engine/game";

it("uses explicit source, category, difficulty and expected revision to resolve a question", async () => {
  const state = move(game({ source: "digital" }).state, 1, "S(0,1)");
  const provider: QuestionProvider = {
    resolveQuestion: async (request) => {
      expect(request).toMatchObject({
        gameId: state.id,
        revision: state.revision,
        source: "digital",
        difficulty: "mixed",
        category: "arts",
      });
      return { ok: true, value: question("arts", "digital") };
    },
    resolveFinal: async () => {
      throw Error("Unexpected final request");
    },
  };
  const result = await resolvePending(state, provider);
  expect(result).toEqual({
    ok: true,
    command: {
      type: "provide-question",
      question: question("arts", "digital"),
      expectedRevision: state.revision,
    },
  });
  if (!result.ok) throw Error("Provider failed");
  const switched = apply(state, {
    type: "switch-source",
    source: "physical",
  }).state;
  expect(transition(board, switched, result.command)).toMatchObject({
    ok: false,
    reason: "stale-revision",
  });
});
it("resolves six-category card once; physical request excludes difficulty and no state changes on errors", async () => {
  const state = enterFinal().state;
  const provider: QuestionProvider = {
    resolveQuestion: async () => {
      throw Error("unexpected");
    },
    resolveFinal: async (request) => {
      expect(request).toEqual({
        gameId: state.id,
        revision: state.revision,
        source: "physical",
      });
      return { ok: true, value: card() };
    },
  };
  expect(await resolvePending(state, provider)).toEqual({
    ok: true,
    command: {
      type: "provide-card",
      card: card(),
      expectedRevision: state.revision,
    },
  });
  const before = JSON.stringify(state);
  expect(
    await resolvePending(state, {
      ...provider,
      resolveFinal: async () => ({ ok: false, reason: "unavailable" }),
    }),
  ).toEqual({ ok: false, reason: "unavailable" });
  expect(
    await resolvePending(state, {
      ...provider,
      resolveFinal: async () => {
        throw Error("provider failed");
      },
    }),
  ).toEqual({ ok: false, reason: "provider-error" });
  expect(JSON.stringify(state)).toBe(before);
  expect(await resolvePending(game().state, provider)).toEqual({
    ok: false,
    reason: "wrong-phase",
  });
});

it("does not advance an unanswered request on provider unavailability", async () => {
  const state = move(game().state, 1, "S(0,1)");
  const provider: QuestionProvider = {
    resolveQuestion: async (request) => {
      expect(request).toEqual({
        gameId: state.id,
        revision: state.revision,
        source: "physical",
        category: "arts",
      });
      return { ok: false, reason: "unavailable" };
    },
    resolveFinal: async () => {
      throw Error("unexpected");
    },
  };
  expect(await resolvePending(state, provider)).toEqual({
    ok: false,
    reason: "unavailable",
  });
  expect(state.stage.phase).toBe("await-question");
});
