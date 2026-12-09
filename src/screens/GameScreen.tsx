import { categories } from "../engine/board";
import type { Board as BoardData, Category } from "../engine/board";
import type { Command, GameState } from "../engine/game";
import { Board } from "../components/Board";
import { categoryInfo, cellLabel, pawnColors } from "../components/categories";
import { Modal } from "../components/Modal";

export function GameScreen({
  state,
  board,
  dispatch,
  notice,
  blocked,
  onNew,
  onAbandon,
}: {
  state: GameState;
  board: BoardData;
  dispatch: (command: Command) => void;
  notice: string;
  blocked: boolean;
  onNew: () => void;
  onAbandon: () => void;
}) {
  const stage = state.stage,
    active = state.players[state.activeIndex]!;
  const legal = stage.phase === "await-destination" ? stage.destinations : [];
  const mandatory = [
    "await-category",
    "await-verdict",
    "final-await-category",
    "final-await-verdict",
  ].includes(stage.phase);
  const final =
    stage.phase === "final-await-category" ||
    stage.phase === "final-await-verdict";
  function categoryButtons(
    results?: Readonly<Partial<Record<Category, boolean>>>,
  ) {
    return (
      <div className="category-buttons">
        {categories.map((c) => {
          const verdict = results?.[c];
          return (
            <button
              key={c}
              aria-label={
                categoryInfo[c].label +
                (verdict === undefined
                  ? ""
                  : verdict
                    ? " — Réussie"
                    : " — Échouée")
              }
              disabled={blocked || verdict !== undefined}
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
              {verdict !== undefined && (
                <span> — {verdict ? "Réussie" : "Échouée"}</span>
              )}
            </button>
          );
        })}
      </div>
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
                    data-testid="die"
                    aria-label={
                      stage.phase === "await-destination"
                        ? `Dé : ${stage.die}`
                        : "Dé non lancé"
                    }
                  >
                    {stage.phase === "await-destination" ? stage.die : "—"}
                  </div>
                  <div>
                    {stage.phase === "await-destination" ? (
                      <>
                        <strong>
                          Déplacement de {stage.die} case
                          {stage.die > 1 ? "s" : ""}
                        </strong>
                        <p>Choisis une destination sur le plateau.</p>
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
                      {legal.map((id) => {
                        const cell = board.vertices.find((v) => v.id === id)!;
                        return (
                          <button
                            key={id}
                            onClick={() =>
                              dispatch({ type: "move", destination: id })
                            }
                          >
                            Aller à {id} — {cellLabel(cell)}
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
                    <span>{p.position}</span>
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
          <p>{active.name}, choisis librement un thème.</p>
          {categoryButtons()}
        </Modal>
      )}
      {stage.phase === "await-verdict" && (
        <Modal title={categoryInfo[stage.question.category].label}>
          <p className="eyebrow">{active.name} · Question physique</p>
          {stage.mastery && <div className="callout">Gagner un quartier</div>}
          <p className="question-instruction">
            Lire la question de cette catégorie sur une carte physique, à voix
            haute si un autre joueur est présent. Réponds oralement, puis valide
            la réponse.
          </p>
          {verdictButtons()}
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
          <p className="eyebrow">{active.name} · Épreuve finale</p>
          <div className="final-score">
            <strong>
              {Object.values(stage.results).filter(Boolean).length}/3 bonnes
              réponses
            </strong>
            <span>
              {Object.values(stage.results).filter((v) => !v).length}/4 erreurs
            </span>
          </div>
          <p>
            Utilisez la même carte physique pour les six catégories. Trois
            bonnes réponses suffisent, dans n’importe quel ordre.
          </p>
          {stage.phase === "final-await-category" ? (
            categoryButtons(stage.results)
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
