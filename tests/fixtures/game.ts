import { expect } from "vitest";
import { categories, createBoard } from "../../src/engine/board";
import type { Category } from "../../src/engine/board";
import { createGame, transition } from "../../src/engine/game";
import type {
  Command,
  GameConfig,
  GameState,
  QuestionSnapshot,
  FinalCard,
  GameEvent,
} from "../../src/engine/game";

export const board = createBoard();
export const config: GameConfig = {
  id: "game-1",
  startedAt: 100,
  mode: "classic",
  difficulty: "mixed",
  source: "physical",
  participants: [
    { id: "a", profileId: "p-a", name: "Alice", pawn: "red" },
    { id: "b", name: "Bob", pawn: "blue" },
  ],
};
export const game = (overrides: Partial<GameConfig> = {}) =>
  createGame({ ...config, ...overrides });
export function apply(state: GameState, command: Command) {
  const result = transition(board, state, {
    ...command,
    expectedRevision: state.revision,
  });
  if (!result.ok)
    throw Error(`Unexpected rejection: ${result.reason} for ${command.type}`);
  expect(result.state.revision).toBe(state.revision + 1);
  return result;
}
export function move(state: GameState, die: number, destination: string) {
  return apply(apply(state, { type: "roll", die }).state, {
    type: "move",
    destination,
  }).state;
}
export function question(
  category: Category,
  source: "physical" | "digital" = "physical",
): QuestionSnapshot {
  return source === "physical"
    ? { source, category }
    : {
        source,
        category,
        id: `q-${category}`,
        difficulty: 2,
        prompt: "Question ?",
        answer: "Réponse",
        variants: ["Variante"],
        references: ["Source"],
      };
}
export function card(
  source: "physical" | "digital" = "physical",
  id = "card-1",
): FinalCard {
  return source === "physical"
    ? { source, id }
    : {
        source,
        id,
        questions: categories.map((c) => question(c, "digital")) as Extract<
          QuestionSnapshot,
          { source: "digital" }
        >[],
      };
}
export function answer(state: GameState, correct: boolean) {
  if (
    state.stage.phase !== "await-question" ||
    state.stage.request.kind !== "regular"
  )
    throw Error("Expected regular request");
  let s = apply(state, {
    type: "provide-question",
    question: question(state.stage.request.category, state.source),
  }).state;
  if (s.stage.phase === "await-reveal") s = apply(s, { type: "reveal" }).state;
  return apply(s, { type: "verdict", correct });
}
export function enterFinal(source: "physical" | "digital" = "physical") {
  const start = game({ source });
  // Reach a complete classic game via legitimate moves, not fabricated player state.
  let state = start.state;
  const events: GameEvent[] = [...start.events];
  for (let i = 0; i < 6; i++) {
    const r = answer(move(state, i === 0 ? 4 : 6, `R${i * 6}`), true);
    state = r.state;
    events.push(...r.events);
  }
  state = move(state, 4, "C");
  return { state, events };
}
export function finalAnswer(
  state: GameState,
  category: Category,
  correct: boolean,
) {
  let s = apply(state, { type: "choose-category", category }).state;
  if (s.stage.phase === "final-await-reveal")
    s = apply(s, { type: "reveal" }).state;
  return apply(s, { type: "verdict", correct });
}
