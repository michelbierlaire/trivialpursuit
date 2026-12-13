import { boardForVersion, categories, isBoardVersion } from "../engine/board";
import { createGame, transition } from "../engine/game";
import type { GameState, GameEvent } from "../engine/game";
import { legalDestinations } from "../engine/movement";
import type { PlayerProfile } from "../players/profiles";
import { emptyLibrary, validateLibrary } from "../questions/bank";
import type { Library } from "../questions/bank";
import { mergeEvents, projectStatistics } from "../players/statistics";

export interface Workspace {
  readonly schemaVersion: 2;
  readonly library: Library;
  readonly revision: number;
  readonly activeGameId: string | null;
  readonly games: readonly GameState[];
  readonly events: readonly GameEvent[];
  readonly profiles: readonly PlayerProfile[];
  readonly preferences: { readonly largeText: boolean };
  readonly notice: string;
  readonly verdictBefore?: GameState;
}
export const emptyWorkspace = (): Workspace => ({
  schemaVersion: 2,
  library: emptyLibrary(),
  revision: 0,
  activeGameId: null,
  games: [],
  events: [],
  profiles: [],
  preferences: { largeText: false },
  notice: "",
});
export const activeGame = (w: Workspace): GameState | null =>
  w.games.find((g) => g.id === w.activeGameId) ?? null;
export function withGame(
  w: Workspace,
  g: GameState,
  events: readonly GameEvent[],
  verdictBefore?: GameState,
): Workspace {
  const { verdictBefore: _, ...previous } = w;
  void _;
  return {
    ...previous,
    ...(verdictBefore ? { verdictBefore } : {}),
    activeGameId: g.id,
    games: w.games.some((x) => x.id === g.id)
      ? w.games.map((x) => (x.id === g.id ? g : x))
      : [...w.games, g],
    events: mergeEvents(w.events, events),
  };
}
export function removeGame(w: Workspace, id: string): Workspace {
  return {
    ...w,
    games: w.games.filter((g) => g.id !== id),
    events: w.events.filter((e) => e.gameId !== id),
    ...(w.activeGameId === id ? { activeGameId: null, notice: "" } : {}),
    ...(w.verdictBefore?.id === id ? { verdictBefore: undefined } : {}),
  };
}
function requireValid(condition: unknown): asserts condition {
  if (!condition) throw Error("Sauvegarde invalide ou incompatible");
}
const nonblank = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0;
const integer = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const unique = (v: readonly unknown[]) => new Set(v).size === v.length;
function validSnapshot(
  q: import("../engine/game").QuestionSnapshot,
  g: GameState,
): boolean {
  return (
    q &&
    q.source === g.source &&
    categories.includes(q.category) &&
    (q.source === "physical" ||
      (nonblank(q.id) &&
        [1, 2, 3].includes(q.difficulty) &&
        (g.difficulty === "mixed" || g.difficulty === q.difficulty) &&
        nonblank(q.prompt) &&
        nonblank(q.answer) &&
        Array.isArray(q.variants) &&
        q.variants.every(nonblank) &&
        Array.isArray(q.references) &&
        q.references.length > 0 &&
        q.references.every((r) => nonblank(r) && r.startsWith("https://")) &&
        (q.explanation === undefined || nonblank(q.explanation))))
  );
}
export function validateWorkspace(value: unknown): Workspace {
  requireValid(value !== null && typeof value === "object");
  const raw = value as Workspace & { schemaVersion: number };
  const legacy = (value as { schemaVersion: number }).schemaVersion === 1;
  const w: Workspace = legacy
    ? { ...raw, schemaVersion: 2, library: emptyLibrary() }
    : raw;
  requireValid(
    w.schemaVersion === 2 &&
      integer(w.revision) &&
      Array.isArray(w.games) &&
      Array.isArray(w.events) &&
      Array.isArray(w.profiles) &&
      typeof w.preferences?.largeText === "boolean" &&
      typeof w.notice === "string",
  );
  requireValid(
    w.profiles.every(
      (p) =>
        nonblank(p.id) &&
        nonblank(p.name) &&
        (p.team === undefined || typeof p.team === "boolean"),
    ) && unique(w.profiles.map((p) => p.id)),
  );
  requireValid(
    unique(w.games.map((g) => g.id)) &&
      (w.activeGameId === null || w.games.some((g) => g.id === w.activeGameId)),
  );
  validateLibrary(w.library);
  const events = mergeEvents(w.events);
  projectStatistics("validation-sentinel", events);
  requireValid(events.every((e) => w.games.some((g) => g.id === e.gameId)));
  for (const g of w.games as readonly GameState[]) {
    requireValid(
      g.schemaVersion === 1 &&
        (g.boardVersion === undefined ||
          g.boardVersion === 1 ||
          (!legacy && isBoardVersion(g.boardVersion))) &&
        (g.source === "physical" || (!legacy && g.source === "digital")) &&
        integer(g.revision) &&
        integer(g.eventSequence) &&
        integer(g.activeIndex) &&
        Array.isArray(g.players) &&
        g.activeIndex < g.players.length,
    );
    const board = boardForVersion(g.boardVersion);
    const participants = g.players.map(({ id, name, pawn, profileId }) => ({
      id,
      name,
      pawn,
      profileId,
    }));
    createGame({ ...g, participants });
    requireValid(
      Array.isArray(g.finalCardIds) &&
        g.finalCardIds.every(nonblank) &&
        unique(g.finalCardIds),
    );
    const ge = events.filter((e) => e.gameId === g.id),
      start = ge[0],
      end = ge.at(-1);
    requireValid(
      start?.type === "started" &&
        start.startedAt === g.startedAt &&
        ge.length === g.eventSequence &&
        JSON.stringify(
          start.participants.map(({ id, name, pawn, profileId }) => ({
            id,
            name,
            pawn,
            profileId,
          })),
        ) === JSON.stringify(participants),
    );
    for (const p of g.players) {
      requireValid(
        (p.profileId === undefined ||
          w.profiles.some((x) => x.id === p.profileId)) &&
          board.vertices.some((v) => v.id === p.position) &&
          Array.isArray(p.quarters) &&
          unique(p.quarters) &&
          p.quarters.every((c: unknown) =>
            categories.some((category) => category === c),
          ) &&
          typeof p.finalBlocked === "boolean",
      );
      for (const c of categories) {
        const answers = ge.filter(
          (e) =>
            e.type === "answer" && e.participantId === p.id && e.category === c,
        );
        requireValid(
          p.counts?.[c]?.correct ===
            answers.filter((e) => e.type === "answer" && e.correct).length &&
            p.counts?.[c]?.incorrect ===
              answers.filter((e) => e.type === "answer" && !e.correct).length,
        );
      }
    }
    const s = g.stage,
      p = g.players[g.activeIndex]!;
    requireValid(s && typeof s === "object");
    requireValid((s.phase === "game-over") === (end?.type === "ended"));
    switch (s.phase) {
      case "await-roll":
        break;
      case "await-destination":
        requireValid(
          integer(s.die) &&
            s.die >= 1 &&
            s.die <= 6 &&
            JSON.stringify(s.destinations) ===
              JSON.stringify(legalDestinations(board, p.position, s.die)),
        );
        break;
      case "await-category":
        requireValid(p.position === "C" && p.quarters.length < 6);
        break;
      case "await-question":
        requireValid(
          !legacy &&
            g.source === "digital" &&
            s.request &&
            ((s.request.kind === "regular" &&
              categories.includes(s.request.category) &&
              typeof s.request.mastery === "boolean") ||
              (s.request.kind === "final" &&
                g.mode === "classic" &&
                p.position === "C" &&
                p.quarters.length === 6 &&
                !p.finalBlocked)),
        );
        break;
      case "await-reveal":
      case "await-verdict":
        requireValid(
          s.question?.source === g.source &&
            (s.phase !== "await-reveal" || g.source === "digital") &&
            validSnapshot(s.question, g) &&
            categories.includes(s.question.category) &&
            typeof s.mastery === "boolean",
        );
        break;
      case "final-await-category":
      case "final-await-reveal":
      case "final-await-verdict":
        requireValid(
          g.mode === "classic" &&
            p.position === "C" &&
            p.quarters.length === 6 &&
            s.card?.source === g.source &&
            (s.phase !== "final-await-reveal" || g.source === "digital") &&
            (s.card.source === "physical" ||
              (Array.isArray(s.card.questions) &&
                s.card.questions.length === 6 &&
                unique(s.card.questions.map((q) => q.category)) &&
                unique(s.card.questions.map((q) => q.id)) &&
                s.card.questions.every((q) => validSnapshot(q, g)))) &&
            g.finalCardIds.includes(s.card.id) &&
            s.results &&
            typeof s.results === "object" &&
            Object.entries(s.results).every(
              ([c, r]) =>
                categories.some((x) => x === c) && typeof r === "boolean",
            ) &&
            Object.keys(s.results).length < categories.length,
        );
        if (
          s.phase === "final-await-verdict" ||
          s.phase === "final-await-reveal"
        )
          requireValid(
            categories.includes(s.category) && !(s.category in s.results),
          );
        break;
      case "game-over":
        requireValid(
          end?.type === "ended" &&
            end.outcome === s.outcome &&
            (s.outcome === "abandoned" ||
              (end.outcome === "won" && s.winnerId === end.winnerId)),
        );
        break;
      default:
        throw Error("État de partie incompatible");
    }
  }
  if (w.verdictBefore !== undefined) {
    const before = w.verdictBefore;
    requireValid(
      before &&
        (before.stage?.phase === "await-verdict" ||
          before.stage?.phase === "final-await-verdict") &&
        integer(before.revision) &&
        integer(before.eventSequence),
    );
    const after = w.games.find((g) => g.id === before.id);
    requireValid(after && before.revision < after.revision);
    const tail = events.filter(
      (e) => e.gameId === before.id && e.sequence > before.eventSequence,
    );
    const answer = tail[0];
    requireValid(answer?.type === "answer");
    const prefix = events.filter(
      (e) => e.gameId !== before.id || e.sequence <= before.eventSequence,
    );
    validateWorkspace({
      ...w,
      verdictBefore: undefined,
      games: w.games.map((g) => (g.id === before.id ? before : g)),
      events: prefix,
    });
    const replay = transition(
      boardForVersion(before.boardVersion),
      { ...before, revision: after.revision - 1 },
      {
        type: "verdict",
        correct: answer.correct,
        expectedRevision: after.revision - 1,
      },
    );
    requireValid(
      replay.ok &&
        JSON.stringify(replay.state) === JSON.stringify(after) &&
        JSON.stringify(replay.events) === JSON.stringify(tail),
    );
  }
  return { ...w, events };
}
export const encodeBackup = (w: Workspace): string =>
  JSON.stringify(validateWorkspace(w), null, 2);
export const parseBackup = (json: string): Workspace =>
  validateWorkspace(JSON.parse(json));
