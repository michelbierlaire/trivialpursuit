import fc from "fast-check";
import { expect, it } from "vitest";
import { categories } from "../../src/engine/board";
import { transition } from "../../src/engine/game";
import type { Command, GameState, GameEvent } from "../../src/engine/game";
import { board, game, question, card } from "../fixtures/game";
import { projectStatistics } from "../../src/players/statistics";

it("deterministic replay, JSON round trips and event-count conservation across generated games", () => {
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 0, max: 99 }), {
        minLength: 1,
        maxLength: 150,
      }),
      fc.boolean(),
      (inputs, digital) => {
        const start = game({ source: digital ? "digital" : "physical" });
        let state = start.state;
        const events: GameEvent[] = [...start.events];
        for (const value of inputs) {
          const stage = state.stage;
          let command: Command;
          switch (stage.phase) {
            case "await-roll":
              command = { type: "roll", die: (value % 6) + 1 };
              break;
            case "await-destination":
              command = {
                type: "move",
                destination:
                  stage.destinations[value % stage.destinations.length]!,
              };
              break;
            case "await-category":
              command = {
                type: "choose-category",
                category: categories[value % 6]!,
              };
              break;
            case "await-question":
              command =
                stage.request.kind === "regular"
                  ? {
                      type: "provide-question",
                      question: question(stage.request.category, state.source),
                    }
                  : {
                      type: "provide-card",
                      card: card(state.source, "attempt-" + state.revision),
                    };
              break;
            case "await-reveal":
            case "final-await-reveal":
              command = { type: "reveal" };
              break;
            case "await-verdict":
            case "final-await-verdict":
              command = { type: "verdict", correct: value % 3 !== 0 };
              break;
            case "final-await-category": {
              const remaining = categories.filter((c) => !(c in stage.results));
              command = {
                type: "choose-category",
                category: remaining[value % remaining.length]!,
              };
              break;
            }
            case "game-over":
              return;
          }
          const prior = JSON.stringify(state);
          const full = { ...command, expectedRevision: state.revision };
          const out = transition(board, state, full);
          expect(out).toEqual(
            transition(board, JSON.parse(prior) as GameState, full),
          );
          expect(JSON.stringify(state)).toBe(prior);
          if (!out.ok) throw Error(out.reason);
          events.push(...out.events);
          state = out.state;
          expect(state.eventSequence).toBe(events.length);
          expect(
            state.players.every(
              (p) =>
                new Set(p.quarters).size === p.quarters.length &&
                board.vertices.some((v) => v.id === p.position),
            ),
          ).toBe(true);
          const stats = projectStatistics("p-a", events);
          const counts = Object.values(state.players[0]!.counts);
          expect(stats.total.correct).toBe(
            counts.reduce((sum, c) => sum + c.correct, 0),
          );
          expect(stats.total.incorrect).toBe(
            counts.reduce((sum, c) => sum + c.incorrect, 0),
          );
        }
      },
    ),
    { seed: 42, numRuns: 100 },
  );
});
