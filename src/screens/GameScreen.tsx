import type { ReactNode } from "react";
import { categories } from "../engine/board";
import type { Board as BoardData, Category } from "../engine/board";
import type { Command, GameState, DigitalQuestion } from "../engine/game";
import { Board } from "../components/Board";
import { categoryInfo, cellLabel, pawnColors } from "../components/categories";
import type { Report, ReportReason } from "../questions/bank";
import { Modal } from "../components/Modal";
import { QuestionSpeech } from "../components/QuestionSpeech";

// Positions in a 3 × 3 grid, numbered from the top left.
const diePips = [
  [],
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
] as const;

export function GameScreen({
  state,
  board,
  dispatch,
  notice,
  muted,
  silenceControl,
  blocked,
  onReport,
  reports,
  onBank,
  onRetry,
  onCorrect,
  onNew,
  onAbandon,
}: {
  state: GameState;
  board: BoardData;
  dispatch: (command: Command) => void;
  notice: string;
  muted: boolean;
  silenceControl: ReactNode;
  blocked: boolean;
  onReport: (id: string, reason: ReportReason) => void;
  reports: readonly Report[];
  onBank: () => void;
  onRetry: () => void;
  onCorrect?: () => void;
  onNew: () => void;
  onAbandon: () => void;
}) {
  const stage = state.stage,
    active = state.players[state.activeIndex]!;
  const legal = stage.phase === "await-destination" ? stage.destinations : [];
  const mandatory = [
    "await-category",
    "await-question",
    "await-reveal",
    "final-await-reveal",
    "await-verdict",
    "final-await-category",
    "final-await-verdict",
  ].includes(stage.phase);
  const final =
    stage.phase === "final-await-category" ||
    stage.phase === "final-await-reveal" ||
    stage.phase === "final-await-verdict";
  const correction = onCorrect && (
    <button className="subtle" disabled={blocked} onClick={onCorrect}>
      Corriger la dernière réponse
    </button>
  );
  function categoryButtons(
    results?: Readonly<Partial<Record<Category, boolean>>>,
  ) {
    return (
      <div className="category-buttons">
        {categories.map((c) => {
          const answered = results?.[c] !== undefined;
          return (
            <button
              key={c}
              aria-label={
                categoryInfo[c].label + (answered ? " — Répondue" : "")
              }
              disabled={blocked || answered}
              onClick={() => dispatch({ type: "choose-category", category: c })}
            >
              <span
                aria-hidden="true"
                className="category-key"
                style={{
                  background: categoryInfo[c].color,
                  color: categoryInfo[c].ink,
                }}
              >
                {categoryInfo[c].symbol}
              </span>
              {categoryInfo[c].label}
              {answered && <span> — Répondue</span>}
            </button>
          );
        })}
      </div>
    );
  }
  function sourceSwitch() {
    return (
      <button
        className="subtle"
        disabled={blocked}
        onClick={() =>
          dispatch({
            type: "switch-source",
            source: state.source === "physical" ? "digital" : "physical",
          })
        }
      >
        {state.source === "physical"
          ? "Passer à la banque numérique"
          : "Passer aux cartes physiques"}
      </button>
    );
  }
  function digitalPrompt(q: DigitalQuestion, revealed: boolean) {
    return (
      <>
        <p className="question-instruction" data-testid="question-prompt">
          {q.prompt}
        </p>
        {!revealed && !muted && (
          <QuestionSpeech key={q.id} prompt={q.prompt} disabled={blocked} />
        )}
        {!revealed ? (
          <button
            className="primary"
            disabled={blocked}
            onClick={() => dispatch({ type: "reveal" })}
          >
            Révéler la réponse
          </button>
        ) : (
          <>
            <div className="callout" data-testid="question-answer">
              <strong>{q.answer}</strong>
              {q.variants.length > 0 && (
                <p>Variantes acceptées : {q.variants.join(", ")}</p>
              )}
              {q.explanation && <p>{q.explanation}</p>}
            </div>
            <details>
              <summary>Sources documentaires</summary>
              <ul>
                {q.references.map((url) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {url}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Signaler cette question</summary>
              {(
                [
                  ["error", "Erreur"],
                  ["ambiguity", "Ambiguïté"],
                  ["difficulty", "Difficulté"],
                ] as const
              ).map(([reason, label]) => (
                <button
                  key={reason}
                  disabled={
                    blocked ||
                    reports.some((r) => r.id === q.id && r.reason === reason)
                  }
                  onClick={() => onReport(q.id, reason)}
                >
                  {label}
                  {reports.some((r) => r.id === q.id && r.reason === reason)
                    ? " · Signalée"
                    : ""}
                </button>
              ))}
            </details>
            {verdictButtons()}
          </>
        )}
      </>
    );
  }
  function verdictButtons() {
    return (
      <div className="verdict-buttons">
        <button
          className="good"
          disabled={blocked}
          onClick={() => dispatch({ type: "verdict", correct: true })}
        >
          <span aria-hidden="true">✓</span> <span>Bonne réponse</span>
        </button>
        <button
          className="bad"
          disabled={blocked}
          onClick={() => dispatch({ type: "verdict", correct: false })}
        >
          <span aria-hidden="true">×</span> <span>Mauvaise réponse</span>
        </button>
      </div>
    );
  }
  return (
    <>
      <div className="game-layout" inert={mandatory || blocked}>
        <section className="board-panel" aria-label="Plateau">
          <div className="board-top">
            <h2>Plateau de jeu</h2>
            <span className="mode-tag">
              {state.mode === "classic" ? "Mode classique" : "Mode rapide"}
            </span>
          </div>
          <div className="board-frame">
            <Board
              board={board}
              players={state.players}
              activeIndex={state.activeIndex}
              legal={legal}
              onMove={(destination) => dispatch({ type: "move", destination })}
            />
          </div>
          <div className="legend" aria-label="Catégories">
            {categories.map((c) => (
              <span key={c}>
                <span
                  className="category-key"
                  style={{
                    background: categoryInfo[c].color,
                    color: categoryInfo[c].ink,
                  }}
                >
                  {categoryInfo[c].symbol}
                </span>
                {categoryInfo[c].label}
              </span>
            ))}
            <span>
              <b>◎</b> Station
            </span>
            <span>
              <b>↻</b> Relancer
            </span>
          </div>
        </section>
        <aside className="control-panel">
          <div className="turn-card" aria-live="polite">
            {!mandatory && correction}
            {stage.phase === "game-over" ? (
              <>
                <p className="eyebrow">Fin de partie</p>
                <h2>
                  {stage.outcome === "won" ? "Victoire !" : "Partie abandonnée"}
                </h2>
                {stage.outcome === "won" && (
                  <p>
                    {state.players.find((p) => p.id === stage.winnerId)?.name}{" "}
                    remporte la partie.
                  </p>
                )}
                {stage.outcome === "won" && notice && <p>{notice}</p>}
                <button className="primary" onClick={onNew}>
                  Nouvelle partie
                </button>
              </>
            ) : (
              <>
                <p className="eyebrow">Tour de jeu</p>
                <h2 data-testid="active-player">{active.name}</h2>
                <div className="turn-status">
                  <div
                    className="die"
                    role="img"
                    aria-label={
                      stage.phase === "await-destination"
                        ? `Dé : ${stage.die}`
                        : "Dé non lancé"
                    }
                  >
                    {stage.phase === "await-destination" ? (
                      <svg
                        viewBox="0 0 36 36"
                        width="36"
                        height="36"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        {diePips[stage.die]!.map((position) => (
                          <circle
                            key={position}
                            cx={6 + (position % 3) * 12}
                            cy={6 + Math.floor(position / 3) * 12}
                            r="4"
                          />
                        ))}
                      </svg>
                    ) : (
                      "—"
                    )}
                  </div>
                  <div>
                    {stage.phase === "await-destination" ? (
                      <>
                        <strong>
                          Déplacement de {stage.die} case
                          {stage.die > 1 ? "s" : ""}
                        </strong>
                        <p>
                          Choisis une case numérotée sur le plateau ou dans la
                          liste.
                        </p>
                      </>
                    ) : (
                      <>
                        <strong>{notice || "À toi de jouer"}</strong>
                        <p>
                          {stage.phase === "await-roll"
                            ? "Lance le dé pour commencer."
                            : "Question en cours."}
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <div className="source-pill">
                  Source ·{" "}
                  {state.source === "physical"
                    ? "Cartes physiques"
                    : "Banque numérique"}
                </div>
                {["await-roll", "await-destination"].includes(stage.phase) &&
                  sourceSwitch()}
                {stage.phase === "await-roll" && (
                  <button
                    className="primary roll-button"
                    onClick={() => dispatch({ type: "roll", die: 0 })}
                  >
                    Lancer le dé <span aria-hidden="true">⚄</span>
                  </button>
                )}
                {stage.phase === "await-destination" && (
                  <div className="destinations">
                    <h3>Destinations possibles</h3>
                    <div className="destination-list">
                      {legal.map((id, index) => {
                        const cell = board.vertices.find((v) => v.id === id)!;
                        return (
                          <button
                            key={id}
                            data-destination={id}
                            onClick={() =>
                              dispatch({ type: "move", destination: id })
                            }
                          >
                            Aller à la case {index + 1} — {cellLabel(cell)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="players-panel">
            <p className="eyebrow">Joueurs</p>
            {state.players.map((p, i) => {
              const counts = Object.values(p.counts),
                correct = counts.reduce((n, c) => n + c.correct, 0),
                total = correct + counts.reduce((n, c) => n + c.incorrect, 0);
              return (
                <article
                  className={
                    i === state.activeIndex && stage.phase !== "game-over"
                      ? "player active"
                      : "player"
                  }
                  key={p.id}
                  data-testid={"player-" + p.id}
                >
                  <div className="player-heading">
                    <span
                      className="pawn-token"
                      style={{
                        background: pawnColors[i],
                        color: i === 2 ? "#302615" : "white",
                      }}
                    >
                      {i + 1}
                    </span>
                    <strong>{p.name}</strong>
                    <span className="player-fraction">
                      {p.quarters.length}/6
                    </span>
                  </div>
                  <div
                    className="reward-row"
                    aria-label={`${p.quarters.length} quartiers sur 6`}
                  >
                    {categories.map((c) => (
                      <span
                        key={c}
                        className={
                          p.quarters.includes(c) ? "reward earned" : "reward"
                        }
                        style={
                          p.quarters.includes(c)
                            ? {
                                background: categoryInfo[c].color,
                                color: categoryInfo[c].ink,
                              }
                            : {}
                        }
                        aria-label={
                          categoryInfo[c].label +
                          (p.quarters.includes(c) ? " acquis" : " non acquis")
                        }
                      >
                        {categoryInfo[c].symbol}
                      </span>
                    ))}
                  </div>
                  <div className="player-meta">
                    <span>
                      {cellLabel(
                        board.vertices.find((v) => v.id === p.position)!,
                      )}
                    </span>
                    <span>
                      Réponses : {correct}/{total}
                    </span>
                  </div>
                  {p.finalBlocked && (
                    <p className="small blocked-note">
                      Doit quitter le centre avant une nouvelle tentative.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
          {stage.phase !== "game-over" && (
            <button className="subtle abandon" onClick={onAbandon}>
              Abandonner la partie
            </button>
          )}
          <p className="session-warning">Parties et statistiques locales</p>
        </aside>
      </div>
      {stage.phase === "await-category" && (
        <Modal title="Choisir une catégorie">
          {silenceControl}
          <p>{active.name}, choisis librement un thème.</p>
          {categoryButtons()}
          {sourceSwitch()}
        </Modal>
      )}
      {stage.phase === "await-question" && !blocked && (
        <Modal title="Question indisponible">
          {silenceControl}
          <p>
            Aucune question numérique admissible pour cette catégorie et cette
            difficulté. La difficulté ne sera pas modifiée.
          </p>
          {sourceSwitch()}
          <button onClick={onBank}>Importer une banque</button>
          <button onClick={onRetry}>Réessayer le tirage</button>
        </Modal>
      )}
      {(stage.phase === "await-reveal" || stage.phase === "await-verdict") && (
        <Modal title={categoryInfo[stage.question.category].label}>
          {silenceControl}
          <p className="eyebrow">
            {active.name} ·{" "}
            {stage.question.source === "physical"
              ? "Question physique"
              : "Question numérique"}
          </p>
          {stage.mastery && <div className="callout">Gagner un quartier</div>}
          {stage.question.source === "digital" ? (
            digitalPrompt(stage.question, stage.phase === "await-verdict")
          ) : (
            <>
              <p className="question-instruction">
                Lire la question de cette catégorie sur une carte physique, à
                voix haute si un autre joueur est présent. Réponds oralement,
                puis valide la réponse.
              </p>
              {verdictButtons()}
            </>
          )}
        </Modal>
      )}
      {final && (
        <Modal
          title={
            stage.phase === "final-await-category"
              ? "Épreuve finale"
              : categoryInfo[stage.category].label
          }
        >
          {silenceControl}
          <p className="eyebrow">{active.name} · Épreuve finale</p>
          <div className="final-score">
            <strong>
              {Object.keys(stage.results).length}/{categories.length} questions
              répondues
            </strong>
          </div>
          <p>
            {stage.card.source === "physical"
              ? "Utilisez la même carte physique pour les six catégories."
              : "Les six questions numériques ont été réservées sur une seule carte."}{" "}
            Réponds aux six questions dans l’ordre de ton choix. Il faut au
            moins trois bonnes réponses pour gagner.
          </p>
          {stage.phase === "final-await-category" ? (
            <>
              {categoryButtons(stage.results)}
              {correction}
              {notice && <p role="status">{notice}</p>}
            </>
          ) : stage.card.source === "digital" ? (
            digitalPrompt(
              stage.card.questions.find((q) => q.category === stage.category)!,
              stage.phase === "final-await-verdict",
            )
          ) : (
            <>
              <p className="question-instruction">
                Lire la question de cette catégorie sur la même carte, puis
                valider la réponse orale.
              </p>
              {verdictButtons()}
            </>
          )}
        </Modal>
      )}
    </>
  );
}
