// Ports for application orchestration. Implementations and persistence are later phases.
import type { Category } from "../engine/board";
import type {
  Command,
  FinalCard,
  GameDifficulty,
  GameEvent,
  GameState,
  QuestionSnapshot,
} from "../engine/game";

type RequestContext = Readonly<{ gameId: string; revision: number }> &
  (
    | Readonly<{ source: "physical" }>
    | Readonly<{ source: "digital"; difficulty: GameDifficulty }>
  );
export type RegularRequest = RequestContext & Readonly<{ category: Category }>;
export type FinalRequest = RequestContext;
export type ProviderFailure = "unavailable" | "provider-error";
export type ProviderResult<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; reason: ProviderFailure }>;
export interface QuestionProvider {
  resolveQuestion(
    request: RegularRequest,
  ): Promise<ProviderResult<QuestionSnapshot>>;
  resolveFinal(request: FinalRequest): Promise<ProviderResult<FinalCard>>;
}
export type Resolution =
  | Readonly<{ ok: true; command: Command & { expectedRevision: number } }>
  | Readonly<{ ok: false; reason: ProviderFailure | "wrong-phase" }>;

/** Obtain an explicit input for the pure engine. Never mutate or advance the snapshot;
 * a late provider response still carries the revision at which it was requested.
 */
export async function resolvePending(
  state: GameState,
  provider: QuestionProvider,
): Promise<Resolution> {
  if (state.stage.phase !== "await-question")
    return { ok: false, reason: "wrong-phase" };
  const context: RequestContext = {
    gameId: state.id,
    revision: state.revision,
    ...(state.source === "digital"
      ? { source: "digital", difficulty: state.difficulty }
      : { source: "physical" }),
  };
  try {
    if (state.stage.request.kind === "regular") {
      const r = await provider.resolveQuestion({
        ...context,
        category: state.stage.request.category,
      });
      return r.ok
        ? {
            ok: true,
            command: {
              type: "provide-question",
              question: r.value,
              expectedRevision: state.revision,
            },
          }
        : r;
    }
    const r = await provider.resolveFinal(context);
    return r.ok
      ? {
          ok: true,
          command: {
            type: "provide-card",
            card: r.value,
            expectedRevision: state.revision,
          },
        }
      : r;
  } catch {
    return { ok: false, reason: "provider-error" };
  }
}
export type UsageChange = Readonly<{
  operation: "reserve" | "display" | "release";
  questionId: string;
  reservationId: string;
}>;
/** All snapshot, event and usage writes must commit in one transaction.
 * A null previous revision means a new game. Failed commits leave durable data unchanged.
 */
export interface CommitBatch {
  readonly previousRevision: number | null;
  readonly snapshot: GameState;
  readonly events: readonly GameEvent[];
  readonly usage: readonly UsageChange[];
}
export type CommitResult =
  | Readonly<{ ok: true }>
  | Readonly<{ ok: false; reason: "conflict" | "storage-error" }>;
export interface GameRepository {
  load(gameId: string): Promise<GameState | null>;
  commit(batch: CommitBatch): Promise<CommitResult>;
}
