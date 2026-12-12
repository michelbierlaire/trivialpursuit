import { categories } from "./board";
import type { Board, BoardVersion, Category, VertexId } from "./board";
import { legalDestinations } from "./movement";

export type Difficulty = 1 | 2 | 3;
export type GameDifficulty = Difficulty | "mixed";
export type Source = "physical" | "digital";
export type Mode = "classic" | "quick";
export interface Participant {
  readonly id: string;
  readonly profileId?: string;
  readonly name: string;
  readonly pawn: string;
}
export interface GameConfig {
  readonly boardVersion?: BoardVersion;
  readonly id: string;
  readonly startedAt: number;
  readonly mode: Mode;
  readonly difficulty: GameDifficulty;
  readonly source: Source;
  readonly participants: readonly Participant[];
}
export interface Counts {
  readonly correct: number;
  readonly incorrect: number;
}
export interface Player extends Participant {
  readonly position: VertexId;
  readonly quarters: readonly Category[];
  readonly counts: Readonly<Record<Category, Counts>>;
  readonly finalBlocked: boolean;
}
export interface DigitalQuestion {
  readonly source: "digital";
  readonly category: Category;
  readonly id: string;
  readonly difficulty: Difficulty;
  readonly prompt: string;
  readonly answer: string;
  readonly variants: readonly string[];
  readonly explanation?: string;
  readonly references: readonly string[];
}
export type QuestionSnapshot =
  DigitalQuestion | Readonly<{ source: "physical"; category: Category }>;
export type FinalCard =
  | Readonly<{ source: "physical"; id: string }>
  | Readonly<{
      source: "digital";
      id: string;
      questions: readonly DigitalQuestion[];
    }>;
export type QuestionRequest =
  | Readonly<{ kind: "regular"; category: Category; mastery: boolean }>
  | Readonly<{ kind: "final" }>;
type FinalProgress = Readonly<{
  card: FinalCard;
  results: Readonly<Partial<Record<Category, boolean>>>;
}>;
type GameOutcome =
  | Readonly<{ outcome: "won"; winnerId: string }>
  | Readonly<{ outcome: "abandoned" }>;
export type Stage =
  | Readonly<{ phase: "await-roll" }>
  | Readonly<{
      phase: "await-destination";
      die: number;
      destinations: readonly VertexId[];
    }>
  | Readonly<{ phase: "await-category" }>
  | Readonly<{ phase: "await-question"; request: QuestionRequest }>
  | Readonly<{
      phase: "await-reveal";
      question: QuestionSnapshot;
      mastery: boolean;
    }>
  | Readonly<{
      phase: "await-verdict";
      question: QuestionSnapshot;
      mastery: boolean;
    }>
  | (Readonly<{ phase: "final-await-category" }> & FinalProgress)
  | (Readonly<{ phase: "final-await-reveal"; category: Category }> &
      FinalProgress)
  | (Readonly<{ phase: "final-await-verdict"; category: Category }> &
      FinalProgress)
  | (Readonly<{ phase: "game-over" }> & GameOutcome);
export interface GameState {
  readonly boardVersion?: BoardVersion;
  readonly schemaVersion: 1;
  readonly id: string;
  readonly startedAt: number;
  readonly mode: Mode;
  readonly difficulty: GameDifficulty;
  readonly source: Source;
  readonly players: readonly Player[];
  readonly activeIndex: number;
  readonly stage: Stage;
  readonly revision: number;
  readonly eventSequence: number;
  // Final card IDs are attempt identifiers, not question IDs.
  readonly finalCardIds: readonly string[];
}
type EventPayload =
  | Readonly<{
      type: "started";
      startedAt: number;
      participants: readonly Participant[];
    }>
  | Readonly<{
      type: "answer";
      participantId: string;
      profileId?: string;
      category: Category;
      source: Source;
      difficulty?: Difficulty;
      correct: boolean;
      final: boolean;
    }>
  | (Readonly<{ type: "ended" }> & GameOutcome);
export type GameEvent = EventPayload &
  Readonly<{ gameId: string; sequence: number }>;
export type Command =
  | Readonly<{ type: "roll"; die: number }>
  | Readonly<{ type: "move"; destination: VertexId }>
  | Readonly<{ type: "choose-category"; category: Category }>
  | Readonly<{ type: "provide-question"; question: QuestionSnapshot }>
  | Readonly<{ type: "provide-card"; card: FinalCard }>
  | Readonly<{ type: "reveal" }>
  | Readonly<{ type: "verdict"; correct: boolean }>
  | Readonly<{ type: "switch-source"; source: Source }>
  | Readonly<{ type: "abandon" }>;
export type Rejection =
  | "stale-revision"
  | "game-over"
  | "wrong-phase"
  | "invalid-die"
  | "illegal-destination"
  | "invalid-category"
  | "category-used"
  | "invalid-question"
  | "invalid-card"
  | "invalid-verdict"
  | "invalid-source"
  | "unchanged-source"
  | "unknown-command";
export type Accepted = Readonly<{
  ok: true;
  state: GameState;
  events: readonly GameEvent[];
}>;
export type TransitionResult =
  | Accepted
  | Readonly<{
      ok: false;
      reason: Rejection;
      state: GameState;
      events: readonly [];
    }>;

// All engine values are plain serializable records, arrays and scalars.
function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    const copy = Array.isArray(value)
      ? value.map((child) => freeze(child))
      : Object.fromEntries(
          Object.entries(value).map(([key, child]) => [key, freeze(child)]),
        );
    return Object.freeze(copy) as T;
  }
  return value;
}
function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function validDifficulty(value: unknown): value is Difficulty {
  return value === 1 || value === 2 || value === 3;
}
function validSource(value: unknown): value is Source {
  return value === "physical" || value === "digital";
}
function validCategory(value: Category): boolean {
  return categories.includes(value);
}
function initialCounts(): Record<Category, Counts> {
  return Object.fromEntries(
    categories.map((c) => [c, { correct: 0, incorrect: 0 }]),
  ) as Record<Category, Counts>;
}
function validateConfig(config: GameConfig): void {
  if (
    !nonblank(config.id) ||
    !Number.isSafeInteger(config.startedAt) ||
    config.startedAt < 0
  )
    throw Error("Invalid game identity or start time");
  if (config.mode !== "classic" && config.mode !== "quick")
    throw Error("Invalid mode");
  if (config.difficulty !== "mixed" && !validDifficulty(config.difficulty))
    throw Error("Invalid difficulty");
  if (!validSource(config.source)) throw Error("Invalid question source");
  if (config.participants.length < 1 || config.participants.length > 6)
    throw Error("Expected one to six participants");
  const ids = new Set<string>(),
    pawns = new Set<string>(),
    profiles = new Set<string>();
  for (const p of config.participants) {
    if (
      !nonblank(p.id) ||
      !nonblank(p.name) ||
      !nonblank(p.pawn) ||
      ids.has(p.id) ||
      pawns.has(p.pawn)
    )
      throw Error("Invalid or duplicate participant/pawn");
    ids.add(p.id);
    pawns.add(p.pawn);
    if (p.profileId !== undefined) {
      if (!nonblank(p.profileId) || profiles.has(p.profileId))
        throw Error("Invalid or duplicate profile");
      profiles.add(p.profileId);
    }
  }
}
export function createGame(config: GameConfig): Accepted {
  validateConfig(config);
  const participants = config.participants.map((p) => ({ ...p }));
  const players = participants.map((p) => ({
    ...p,
    position: "C",
    quarters: [],
    counts: initialCounts(),
    finalBlocked: false,
  }));
  return freeze({
    ok: true,
    state: {
      schemaVersion: 1,
      ...(config.boardVersion === undefined
        ? {}
        : { boardVersion: config.boardVersion }),
      id: config.id,
      startedAt: config.startedAt,
      mode: config.mode,
      difficulty: config.difficulty,
      source: config.source,
      players,
      activeIndex: 0,
      stage: { phase: "await-roll" },
      revision: 0,
      eventSequence: 1,
      finalCardIds: [],
    },
    events: [
      {
        type: "started",
        gameId: config.id,
        sequence: 1,
        startedAt: config.startedAt,
        participants,
      },
    ],
  });
}
function validQuestion(
  q: QuestionSnapshot,
  source: Source,
  category: Category,
  difficulty: GameDifficulty,
): boolean {
  if (!q || q.source !== source || q.category !== category) return false;
  if (q.source === "physical") return true;
  return (
    nonblank(q.id) &&
    validDifficulty(q.difficulty) &&
    (difficulty === "mixed" || q.difficulty === difficulty) &&
    nonblank(q.prompt) &&
    nonblank(q.answer) &&
    Array.isArray(q.variants) &&
    q.variants.every(nonblank) &&
    Array.isArray(q.references) &&
    q.references.length > 0 &&
    q.references.every(nonblank) &&
    (q.explanation === undefined || nonblank(q.explanation))
  );
}
function validCard(card: FinalCard, state: GameState): boolean {
  if (
    !card ||
    card.source !== state.source ||
    !nonblank(card.id) ||
    state.finalCardIds.includes(card.id)
  )
    return false;
  if (card.source === "physical") return true;
  return (
    Array.isArray(card.questions) &&
    card.questions.length === categories.length &&
    card.questions.every(
      (q) =>
        q &&
        validCategory(q.category) &&
        validQuestion(q, "digital", q.category, state.difficulty),
    ) &&
    new Set(card.questions.map((q) => q.category)).size === categories.length &&
    new Set(card.questions.map((q) => q.id)).size === categories.length
  );
}
function copyQuestion(q: QuestionSnapshot): QuestionSnapshot {
  return q.source === "physical"
    ? { source: q.source, category: q.category }
    : { ...q, variants: [...q.variants], references: [...q.references] };
}
function copyCard(card: FinalCard): FinalCard {
  return card.source === "physical"
    ? { ...card }
    : {
        ...card,
        questions: card.questions.map((q) => ({
          ...q,
          variants: [...q.variants],
          references: [...q.references],
        })),
      };
}
function request(category: Category, mastery: boolean): Stage {
  return {
    phase: "await-question",
    request: { kind: "regular", category, mastery },
  };
}
const roll: Stage = { phase: "await-roll" };

export function transition(
  board: Board,
  state: GameState,
  command: Command & { readonly expectedRevision: number },
): TransitionResult {
  const reject = (reason: Rejection): TransitionResult => ({
    ok: false,
    reason,
    state,
    events: [],
  });
  if (command.expectedRevision !== state.revision)
    return reject("stale-revision");
  const stage = state.stage;
  if (stage.phase === "game-over") return reject("game-over");
  const player = state.players[state.activeIndex]!;
  function accepted(
    patch: Partial<GameState>,
    payloads: readonly EventPayload[] = [],
  ): Accepted {
    const events = payloads.map((payload, i) => ({
      ...payload,
      gameId: state.id,
      sequence: state.eventSequence + i + 1,
    }));
    return freeze({
      ok: true,
      state: {
        ...state,
        ...patch,
        revision: state.revision + 1,
        eventSequence: state.eventSequence + events.length,
      },
      events,
    });
  }
  const replace = (p: Player) =>
    state.players.map((old, i) => (i === state.activeIndex ? p : old));
  const nextPlayer = (state.activeIndex + 1) % state.players.length;
  function score(
    category: Category,
    correct: boolean,
    question: QuestionSnapshot,
    final: boolean,
    mastery: boolean,
  ): TransitionResult {
    const previous = player.counts[category];
    const counts = {
      ...player.counts,
      [category]: {
        correct: previous.correct + Number(correct),
        incorrect: previous.incorrect + Number(!correct),
      },
    };
    const quarters =
      correct && mastery ? [...player.quarters, category] : player.quarters;
    const updated = { ...player, counts, quarters };
    const event: EventPayload = {
      type: "answer",
      participantId: player.id,
      ...(player.profileId === undefined
        ? {}
        : { profileId: player.profileId }),
      category,
      source: question.source,
      ...(question.source === "digital"
        ? { difficulty: question.difficulty }
        : {}),
      correct,
      final,
    };
    const win = () =>
      accepted(
        {
          players: replace(updated),
          stage: { phase: "game-over", outcome: "won", winnerId: player.id },
        },
        [event, { type: "ended", outcome: "won", winnerId: player.id }],
      );
    if (stage.phase === "final-await-verdict") {
      const results = { ...stage.results, [category]: correct };
      const values = Object.values(results);
      if (values.length === categories.length) {
        if (values.filter(Boolean).length >= 3) return win();
        return accepted(
          {
            players: replace({ ...updated, finalBlocked: true }),
            stage: roll,
            activeIndex: nextPlayer,
          },
          [event],
        );
      }
      return accepted(
        {
          players: replace(updated),
          stage: { phase: "final-await-category", card: stage.card, results },
        },
        [event],
      );
    }
    if (state.mode === "quick" && quarters.length === categories.length)
      return win();
    return accepted(
      {
        players: replace(updated),
        stage: roll,
        activeIndex: correct ? state.activeIndex : nextPlayer,
      },
      [event],
    );
  }
  switch (command.type) {
    case "roll": {
      if (stage.phase !== "await-roll") return reject("wrong-phase");
      if (!Number.isInteger(command.die) || command.die < 1 || command.die > 6)
        return reject("invalid-die");
      return accepted({
        stage: {
          phase: "await-destination",
          die: command.die,
          destinations: legalDestinations(board, player.position, command.die),
        },
      });
    }
    case "move": {
      if (stage.phase !== "await-destination") return reject("wrong-phase");
      if (!stage.destinations.includes(command.destination))
        return reject("illegal-destination");
      const cell = board.vertices.find((v) => v.id === command.destination)!;
      const moved = {
        ...player,
        position: cell.id,
        finalBlocked: cell.kind === "center" ? player.finalBlocked : false,
      };
      let next: Stage;
      if (cell.kind === "center") {
        next =
          player.quarters.length === categories.length && !player.finalBlocked
            ? { phase: "await-question", request: { kind: "final" } }
            : { phase: "await-category" };
      } else if (cell.kind === "reroll") {
        next = roll;
      } else {
        next = request(
          cell.category!,
          cell.kind === "mastery" && !player.quarters.includes(cell.category),
        );
      }
      return accepted({ players: replace(moved), stage: next });
    }
    case "choose-category": {
      if (
        stage.phase !== "await-category" &&
        stage.phase !== "final-await-category"
      )
        return reject("wrong-phase");
      if (!validCategory(command.category)) return reject("invalid-category");
      if (stage.phase === "await-category")
        return accepted({ stage: request(command.category, false) });
      if (command.category in stage.results) return reject("category-used");
      return accepted({
        stage: {
          ...stage,
          phase:
            stage.card.source === "digital"
              ? "final-await-reveal"
              : "final-await-verdict",
          category: command.category,
        },
      });
    }
    case "provide-question": {
      if (stage.phase !== "await-question" || stage.request.kind !== "regular")
        return reject("wrong-phase");
      if (
        !validQuestion(
          command.question,
          state.source,
          stage.request.category,
          state.difficulty,
        )
      )
        return reject("invalid-question");
      return accepted({
        stage: {
          phase: state.source === "digital" ? "await-reveal" : "await-verdict",
          question: copyQuestion(command.question),
          mastery: stage.request.mastery,
        },
      });
    }
    case "provide-card": {
      if (stage.phase !== "await-question" || stage.request.kind !== "final")
        return reject("wrong-phase");
      if (!validCard(command.card, state)) return reject("invalid-card");
      return accepted({
        finalCardIds: [...state.finalCardIds, command.card.id],
        stage: {
          phase: "final-await-category",
          card: copyCard(command.card),
          results: {},
        },
      });
    }
    case "reveal":
      if (stage.phase === "await-reveal")
        return accepted({ stage: { ...stage, phase: "await-verdict" } });
      if (stage.phase === "final-await-reveal")
        return accepted({ stage: { ...stage, phase: "final-await-verdict" } });
      return reject("wrong-phase");
    case "verdict":
      if (
        stage.phase !== "await-verdict" &&
        stage.phase !== "final-await-verdict"
      )
        return reject("wrong-phase");
      if (typeof command.correct !== "boolean")
        return reject("invalid-verdict");
      if (stage.phase === "await-verdict")
        return score(
          stage.question.category,
          command.correct,
          stage.question,
          false,
          stage.mastery,
        );
      return score(
        stage.category,
        command.correct,
        stage.card.source === "physical"
          ? { source: "physical", category: stage.category }
          : stage.card.questions.find((q) => q.category === stage.category)!,
        true,
        false,
      );
    case "switch-source":
      if (!validSource(command.source)) return reject("invalid-source");
      if (
        ![
          "await-roll",
          "await-destination",
          "await-category",
          "await-question",
        ].includes(stage.phase)
      )
        return reject("wrong-phase");
      if (state.source === command.source) return reject("unchanged-source");
      return accepted({ source: command.source });
    case "abandon":
      return accepted({ stage: { phase: "game-over", outcome: "abandoned" } }, [
        { type: "ended", outcome: "abandoned" },
      ]);
    default:
      return reject("unknown-command");
  }
}
