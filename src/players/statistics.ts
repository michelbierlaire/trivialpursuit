import { categories } from "../engine/board";
import type { Category } from "../engine/board";
import type {
  Difficulty,
  GameEvent,
  Participant,
  Source,
} from "../engine/game";
export interface Rate {
  readonly correct: number;
  readonly incorrect: number;
  readonly rate: number | null;
}
export type HistoryStatus = "in-progress" | "won" | "lost" | "abandoned";
export interface GameHistory {
  readonly gameId: string;
  readonly startedAt: number;
  readonly status: HistoryStatus;
  readonly answers: Rate;
}
export interface Statistics {
  readonly profileId: string;
  readonly gamesPlayed: number;
  readonly gamesWon: number;
  readonly gamesCompleted: number;
  readonly gamesAbandoned: number;
  readonly total: Rate;
  readonly byCategory: Readonly<Record<Category, Rate>>;
  readonly byDifficulty: Readonly<Record<Difficulty, Rate>>;
  readonly bySource: Readonly<Record<Source, Rate>>;
  readonly history: readonly GameHistory[];
}
type Counter = { correct: number; incorrect: number };
const empty = (): Counter => ({ correct: 0, incorrect: 0 });
const rate = (c: Counter): Rate => ({
  ...c,
  rate:
    c.correct + c.incorrect === 0
      ? null
      : c.correct / (c.correct + c.incorrect),
});
function count(c: Counter, correct: boolean): void {
  if (correct) c.correct++;
  else c.incorrect++;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object") {
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}
function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
/** De-duplicate events by stable game/sequence key; conflicting payloads reject the entire merge. */
export function mergeEvents(
  ...streams: readonly (readonly GameEvent[])[]
): GameEvent[] {
  const unique = new Map<string, GameEvent>();
  for (const e of streams.flat()) {
    if (!e.gameId.trim() || !Number.isSafeInteger(e.sequence) || e.sequence < 1)
      throw Error("Invalid event key");
    const key = JSON.stringify([e.gameId, e.sequence]);
    const prior = unique.get(key);
    if (prior && canonical(prior) !== canonical(e))
      throw Error("Conflicting event payload");
    if (!prior) unique.set(key, e);
  }
  return [...unique.values()].sort(
    (a, b) => compareId(a.gameId, b.gameId) || a.sequence - b.sequence,
  );
}
interface GameRecord {
  startedAt: number;
  participants: readonly Participant[];
  sequence: number;
  participant?: Participant;
  status: HistoryStatus;
  ended: boolean;
  answers: Counter;
}
/** Rebuild local statistics exclusively from committed game events. */
export function projectStatistics(
  profileId: string,
  events: readonly GameEvent[],
): Statistics {
  const games = new Map<string, GameRecord>();
  const total = empty();
  const byCategory = Object.fromEntries(
    categories.map((c) => [c, empty()]),
  ) as Record<Category, Counter>;
  const byDifficulty = { 1: empty(), 2: empty(), 3: empty() };
  const bySource = { physical: empty(), digital: empty() };
  for (const e of mergeEvents(events)) {
    let g = games.get(e.gameId);
    if (e.type === "started") {
      if (
        g ||
        e.sequence !== 1 ||
        !Number.isSafeInteger(e.startedAt) ||
        e.startedAt < 0 ||
        !Array.isArray(e.participants) ||
        e.participants.length < 1 ||
        e.participants.length > 6 ||
        new Set(e.participants.map((p) => p.id)).size !==
          e.participants.length ||
        new Set(
          e.participants
            .filter((p) => p.profileId !== undefined)
            .map((p) => p.profileId),
        ).size !==
          e.participants.filter((p) => p.profileId !== undefined).length
      )
        throw Error("Invalid game start");
      g = {
        startedAt: e.startedAt,
        participants: e.participants,
        sequence: 1,
        participant: e.participants.find((p) => p.profileId === profileId),
        status: "in-progress",
        ended: false,
        answers: empty(),
      };
      games.set(e.gameId, g);
      continue;
    }
    if (!g || g.ended || e.sequence !== g.sequence + 1)
      throw Error("Orphan, out-of-sequence or post-completion event");
    g.sequence = e.sequence;
    if (e.type === "answer") {
      const p = g.participants.find((p) => p.id === e.participantId);
      if (!p || p.profileId !== e.profileId)
        throw Error("Invalid participant identity");
      if (
        !categories.includes(e.category) ||
        typeof e.correct !== "boolean" ||
        typeof e.final !== "boolean" ||
        (e.source === "physical"
          ? e.difficulty !== undefined
          : e.source !== "digital" || ![1, 2, 3].includes(e.difficulty!))
      )
        throw Error("Invalid answer payload");
      if (e.participantId === g.participant?.id) {
        count(g.answers, e.correct);
        count(total, e.correct);
        count(byCategory[e.category], e.correct);
        count(bySource[e.source], e.correct);
        if (e.difficulty !== undefined)
          count(byDifficulty[e.difficulty], e.correct);
      }
    } else if (e.type === "ended") {
      if (e.outcome !== "won" && e.outcome !== "abandoned")
        throw Error("Invalid game outcome");
      g.ended = true;
      if (
        e.outcome === "won" &&
        !g.participants.some((p) => p.id === e.winnerId)
      )
        throw Error("Invalid winner");
      g.status =
        e.outcome === "abandoned"
          ? "abandoned"
          : e.winnerId === g.participant?.id
            ? "won"
            : "lost";
    } else {
      throw Error("Unknown event type");
    }
  }
  const history = [...games]
    .filter(([, g]) => g.participant !== undefined)
    .map(([gameId, g]) => ({
      gameId,
      startedAt: g.startedAt,
      status: g.status,
      answers: rate(g.answers),
    }))
    .sort((a, b) => a.startedAt - b.startedAt || compareId(a.gameId, b.gameId));
  return {
    profileId,
    gamesPlayed: history.length,
    gamesWon: history.filter((h) => h.status === "won").length,
    gamesCompleted: history.filter(
      (h) => h.status === "won" || h.status === "lost",
    ).length,
    gamesAbandoned: history.filter((h) => h.status === "abandoned").length,
    total: rate(total),
    byCategory: Object.fromEntries(
      categories.map((c) => [c, rate(byCategory[c])]),
    ) as Record<Category, Rate>,
    byDifficulty: {
      1: rate(byDifficulty[1]),
      2: rate(byDifficulty[2]),
      3: rate(byDifficulty[3]),
    },
    bySource: {
      physical: rate(bySource.physical),
      digital: rate(bySource.digital),
    },
    history,
  };
}
