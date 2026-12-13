import {
  drawQuestion,
  drawCard,
  recordUsage,
  reservedQuestions,
  reportQuestion,
  importPack,
  resetHistory,
  questions,
} from "./questions/bank";
import type { ReportReason } from "./questions/bank";
import { useRef, useState } from "react";
import {
  boardForVersion,
  categories,
  currentBoardVersion,
} from "./engine/board";
import { createGame, transition } from "./engine/game";
import type { Command } from "./engine/game";
import { rollDie } from "./engine/random";
import type { RandomSource } from "./engine/random";
import { renameProfile } from "./players/profiles";
import {
  activeGame,
  emptyWorkspace,
  withGame,
  removeGame,
  encodeBackup,
  parseBackup,
} from "./storage/workspace";
import type { Workspace } from "./storage/workspace";
import type { WorkspaceRepository, CommitResult } from "./storage/indexeddb";
import { Setup } from "./screens/Setup";
import type { SetupResult } from "./screens/Setup";
import { GameScreen } from "./screens/GameScreen";
import { Statistics } from "./screens/Statistics";
import { Modal } from "./components/Modal";
import { useTurnAnnouncement } from "./components/useTurnAnnouncement";
import "./styles/game.css";

const randomWord = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
const defaultId = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (word) =>
    word.toString(16).padStart(8, "0"),
  ).join("");
type Overlay = "rules" | "stats" | "abandon" | "saves" | "bank" | null;

export function App({
  randomSource = randomWord,
  idSource = defaultId,
  initialWorkspace = emptyWorkspace(),
  repository,
  offlineStatus = "Mode de session",
  onUpdate,
}: {
  randomSource?: RandomSource;
  idSource?: () => string;
  initialWorkspace?: Workspace;
  repository?: WorkspaceRepository;
  offlineStatus?: string;
  onUpdate?: () => void;
} = {}) {
  const [session, setSession] = useState(initialWorkspace);
  const current = useRef(session);
  const [muted, setMuted] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{
    candidate: Workspace;
    reason: string;
  } | null>(null);
  const [replacement, setReplacement] = useState<Workspace | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState("");
  const [bankMessage, setBankMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const locked = useRef(false);
  const largeText = session.preferences.largeText;
  function accept(next: Workspace) {
    current.current = next;
    setSession(next);
  }
  async function persist(next: Workspace) {
    locked.current = true;
    setSaving(true);
    let result: CommitResult;
    try {
      result = await repository!.commit(current.current.revision, next);
    } catch {
      result = { ok: false, reason: "storage-error" };
    }
    if (result.ok) {
      accept(next);
      setFailure(null);
      locked.current = false;
    } else setFailure({ candidate: next, reason: result.reason });
    setSaving(false);
  }
  function update(next: Workspace) {
    if (locked.current) return;
    const candidate = { ...next, revision: current.current.revision + 1 };
    if (repository) void persist(candidate);
    else accept(candidate);
  }
  function download(w: Workspace) {
    const url = URL.createObjectURL(
      new Blob([encodeBackup(w)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "culture-generale-sauvegarde.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function start(result: SetupResult) {
    if (locked.current || activeGame(current.current)) return;
    const created = createGame({
      id: idSource(),
      boardVersion: currentBoardVersion,
      startedAt: Date.now(),
      mode: result.mode,
      difficulty: result.difficulty,
      source: result.source,
      participants: result.participants,
    });
    announceFirstPlayer(created.state);
    const old = current.current;
    update(
      withGame(
        {
          ...old,
          profiles: [...old.profiles, ...result.newProfiles],
          notice: "",
        },
        created.state,
        created.events,
      ),
    );
  }
  function dispatch(action: Command | "correct-verdict" | null) {
    const old = current.current,
      currentGame = activeGame(old);
    if (
      locked.current ||
      !currentGame ||
      currentGame.id !== activeGame(session)?.id ||
      currentGame.revision !== activeGame(session)?.revision
    )
      return;
    let state = currentGame;
    let command: Command | null;
    if (action === "correct-verdict") {
      const before = old.verdictBefore;
      if (before?.id !== currentGame.id) return;
      const answer = old.events.find(
        (event) =>
          event.gameId === before.id &&
          event.sequence === before.eventSequence + 1,
      );
      if (answer?.type !== "answer") return;
      state = { ...before, revision: currentGame.revision };
      command = { type: "verdict", correct: !answer.correct };
    } else {
      command = action;
    }
    const board = boardForVersion(state.boardVersion);
    const actual =
      command?.type === "roll"
        ? { type: "roll" as const, die: rollDie(randomSource) }
        : command;
    const result = actual
      ? transition(board, state, {
          ...actual,
          expectedRevision: state.revision,
        })
      : state.stage.phase === "await-question"
        ? { ok: true as const, state, events: [] }
        : null;
    if (!result || !result.ok) return;
    let r = result;
    const events = [...r.events];
    let library = old.library;
    // Supply and record the display in the same revision-checked transaction.
    if (r.state.stage.phase === "await-question") {
      const pending = r.state,
        request = r.state.stage.request;
      const reserved = reservedQuestions(old.games);
      let supplied: Command | null = null;
      const cardId = pending.id + "-card-" + pending.revision;
      if (request.kind === "regular") {
        const question =
          pending.source === "physical"
            ? { source: "physical" as const, category: request.category }
            : drawQuestion(
                library,
                request.category,
                pending.difficulty,
                reserved,
                randomSource,
              );
        if (question) supplied = { type: "provide-question", question };
      } else {
        const card =
          pending.source === "physical"
            ? { source: "physical" as const, id: cardId }
            : drawCard(
                library,
                pending.difficulty,
                reserved,
                randomSource,
                cardId,
              );
        if (card) supplied = { type: "provide-card", card };
      }
      if (supplied) {
        const response = transition(board, pending, {
          ...supplied,
          expectedRevision: pending.revision,
        });
        if (!response.ok) return;
        events.push(...response.events);
        r = response;
        if (
          supplied.type === "provide-question" &&
          supplied.question.source === "digital"
        )
          library = recordUsage(library, supplied.question.id);
      }
    }
    if (
      r.state.stage.phase === "final-await-reveal" &&
      r.state.stage.card.source === "digital" &&
      actual?.type === "choose-category"
    ) {
      const final = r.state.stage;
      const q =
        final.card.source === "digital"
          ? final.card.questions.find((q) => q.category === final.category)
          : undefined;
      if (q) library = recordUsage(library, q.id);
    }
    const next = r.state;
    let notice = "";
    if (command?.type === "move" && next.stage.phase === "await-roll")
      notice = "Relance !";
    if (
      command?.type === "verdict" &&
      state.stage.phase === "final-await-verdict" &&
      (next.stage.phase === "await-roll" || next.stage.phase === "game-over")
    ) {
      const correct =
        Object.values(state.stage.results).filter(Boolean).length +
        Number(command.correct);
      const score = `${correct} bonne${correct > 1 ? "s" : ""} réponse${correct > 1 ? "s" : ""} sur ${categories.length}.`;
      notice =
        next.stage.phase === "await-roll"
          ? `Épreuve finale échouée. ${score}`
          : score;
    }
    if (action === "correct-verdict" && command?.type === "verdict") {
      const feedback = "Dernière réponse corrigée.";
      if (next.stage.phase === "final-await-category") {
        notice = feedback;
      } else {
        const verdict = command.correct
          ? "Réponse correcte."
          : "Réponse incorrecte.";
        notice = notice
          ? `${feedback} ${verdict} ${notice}`
          : `${feedback} ${verdict}`;
      }
    }
    const previousEvents =
      action === "correct-verdict"
        ? old.events.filter(
            (event) =>
              event.gameId !== state.id ||
              event.sequence <= state.eventSequence,
          )
        : old.events;
    const verdictBefore =
      action === "correct-verdict"
        ? old.verdictBefore
        : command?.type === "verdict"
          ? state
          : undefined;
    update(
      withGame(
        { ...old, notice, library, events: previousEvents },
        next,
        events,
        verdictBefore,
      ),
    );
  }
  const game = activeGame(session);
  const announceFirstPlayer = useTurnAnnouncement(game, muted);
  const mandatory =
    game &&
    [
      "await-category",
      "await-question",
      "await-reveal",
      "final-await-reveal",
      "await-verdict",
      "final-await-category",
      "final-await-verdict",
    ].includes(game.stage.phase);
  const silenceControl = (
    <button
      className="subtle"
      aria-pressed={muted}
      onClick={() => setMuted((value) => !value)}
    >
      Mode silencieux{" "}
      <span aria-hidden="true">· {muted ? "Activé" : "Désactivé"}</span>
    </button>
  );
  return (
    <div
      className="app-shell"
      data-text-size={largeText ? "large" : "standard"}
    >
      <header
        className="app-header"
        inert={Boolean(overlay || mandatory || saving || failure)}
      >
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ✳
          </span>
          <div>
            <h1>Culture générale</h1>
            <p>Six catégories · Une partie</p>
          </div>
        </div>
        <nav aria-label="Outils">
          {!mandatory && silenceControl}
          <button
            className="header-button"
            onClick={() => {
              setBankMessage("");
              setOverlay("bank");
            }}
          >
            Questions
          </button>
          <button className="header-button" onClick={() => setOverlay("saves")}>
            Mes parties
          </button>
          <button
            className="header-button"
            aria-label={largeText ? "Réduire le texte" : "Agrandir le texte"}
            aria-pressed={largeText}
            onClick={() =>
              update({
                ...current.current,
                preferences: { largeText: !largeText },
              })
            }
          >
            {largeText ? "A−" : "A+"}
          </button>
          <button className="header-button" onClick={() => setOverlay("rules")}>
            Règles
          </button>
          <button className="header-button" onClick={() => setOverlay("stats")}>
            Profils et statistiques
          </button>
        </nav>
      </header>
      <main className="main-content">
        <p className="session-warning" role="status">
          {saving
            ? "Enregistrement…"
            : repository
              ? offlineStatus
              : "Mode de session"}
        </p>

        {onUpdate && (!game || game.stage.phase === "game-over") && (
          <button onClick={onUpdate}>Installer la mise à jour</button>
        )}
        {game ? (
          <GameScreen
            state={game}
            board={boardForVersion(game.boardVersion)}
            dispatch={dispatch}
            notice={session.notice}
            muted={muted}
            silenceControl={silenceControl}
            blocked={Boolean(overlay || saving || failure)}
            onReport={(id, reason: ReportReason) =>
              update({
                ...current.current,
                library: reportQuestion(current.current.library, id, reason),
              })
            }
            reports={session.library.reports}
            onRetry={() => dispatch(null)}
            onCorrect={
              session.verdictBefore?.id === game.id
                ? () => dispatch("correct-verdict")
                : undefined
            }
            onBank={() => {
              setBankMessage("");
              setOverlay("bank");
            }}
            onNew={() =>
              update({ ...current.current, activeGameId: null, notice: "" })
            }
            onAbandon={() => setOverlay("abandon")}
          />
        ) : (
          <div inert={Boolean(overlay || saving || failure)}>
            <Setup
              profiles={session.profiles}
              onStart={start}
              randomSource={randomSource}
              idSource={idSource}
            />
          </div>
        )}
      </main>
      {overlay === "bank" && (
        <Modal
          title="Banque de questions"
          onClose={() => {
            setOverlay(null);
            setConfirmReset(false);
          }}
        >
          <p>
            {questions(session.library).length} questions ·{" "}
            {Object.keys(session.library.used).length} déjà posées ·{" "}
            {session.library.reports.length} signalements
          </p>
          <label>
            Importer une banque JSON
            <input
              type="file"
              accept=".json,application/json"
              disabled={saving || Boolean(failure)}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const value = JSON.parse(await file.text());
                  const old = current.current;
                  update({ ...old, library: importPack(old.library, value) });
                  setBankMessage("Banque validée.");
                } catch {
                  setBankMessage(
                    "Import refusé : format invalide ou conflit. Aucune donnée modifiée.",
                  );
                }
              }}
            />
          </label>
          <button
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(session.library.reports, null, 2)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "signalements-questions.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Exporter les signalements
          </button>
          {confirmReset ? (
            <div>
              <p>
                Effacer l’historique des tirages ? Les signalements et les
                parties seront conservés.
              </p>
              <button
                className="bad"
                disabled={saving || Boolean(failure)}
                onClick={() => {
                  update({
                    ...current.current,
                    library: resetHistory(current.current.library),
                  });
                  setConfirmReset(false);
                }}
              >
                Confirmer la réinitialisation
              </button>
              <button onClick={() => setConfirmReset(false)}>Annuler</button>
            </div>
          ) : (
            <button onClick={() => setConfirmReset(true)}>
              Réinitialiser l’historique
            </button>
          )}
          {bankMessage && <p role="status">{bankMessage}</p>}
        </Modal>
      )}
      {overlay === "rules" && (
        <Modal title="Règles" onClose={() => setOverlay(null)}>
          <div className="rules">
            <p>
              Lance le dé et choisis une destination à exactement cette
              distance. Les changements de direction aux intersections sont
              autorisés, sans demi-tour.
            </p>
            <p>
              Sur une case ordinaire, réponds oralement à la question de sa
              catégorie. Une bonne réponse permet de rejouer ; une erreur passe
              le tour au joueur suivant.
            </p>
            <p>
              Une bonne réponse sur une station permet de gagner son quartier,
              s'il manque. Sur une case Relancer, lance de nouveau le dé sans
              question. Au centre, choisis librement la catégorie tant que tu
              n'as pas les six quartiers.
            </p>
            <p>
              <strong>Mode rapide :</strong> gagne en obtenant les six
              quartiers.
            </p>
            <p>
              <strong>Mode classique :</strong> reviens au centre avec les six
              quartiers et réponds aux six questions de la même carte, dans
              n'importe quel ordre. Il faut au moins trois bonnes réponses pour
              gagner. En cas d'échec, quitte le centre puis reviens-y.
            </p>
            <p>
              Les réponses se valident manuellement. Tu peux corriger le dernier
              verdict avant de reprendre le jeu. Plusieurs pions peuvent
              partager une case.
            </p>
          </div>
        </Modal>
      )}
      {overlay === "stats" && (
        <Statistics
          profiles={session.profiles}
          events={session.events}
          onClose={() => setOverlay(null)}
          onRename={(id, name) =>
            update({
              ...current.current,
              profiles: current.current.profiles.map((p) =>
                p.id === id ? renameProfile(p, name) : p,
              ),
            })
          }
        />
      )}
      {overlay === "abandon" && (
        <Modal title="Abandonner la partie">
          <p>
            La partie sera terminée et comptabilisée comme abandonnée. Cette
            action est définitive.
          </p>
          <div className="verdict-buttons">
            <button onClick={() => setOverlay(null)}>
              Continuer la partie
            </button>
            <button
              className="bad"
              onClick={() => {
                dispatch({ type: "abandon" });
                setOverlay(null);
              }}
            >
              Confirmer l’abandon
            </button>
          </div>
        </Modal>
      )}
      {overlay === "saves" && (
        <Modal
          title="Mes parties"
          onClose={() => {
            setOverlay(null);
            setDeleteId(null);
            setReplacement(null);
            setImportError("");
          }}
        >
          <p>
            Les parties et profils sont enregistrés sur cet appareil. Exporte
            régulièrement une copie.
          </p>
          {game && game.stage.phase !== "game-over" && (
            <button
              onClick={() => {
                update({ ...current.current, activeGameId: null, notice: "" });
                setOverlay(null);
              }}
            >
              Mettre en pause
            </button>
          )}
          <ul className="save-list">
            {session.games.map((g) => (
              <li key={g.id}>
                <strong>{g.players.map((p) => p.name).join(", ")}</strong> ·{" "}
                {new Date(g.startedAt).toLocaleDateString("fr-CH")} ·{" "}
                {g.stage.phase === "game-over" ? "Terminée" : "En cours"}
                <div className="verdict-buttons">
                  <button
                    onClick={() => {
                      update({
                        ...current.current,
                        activeGameId: g.id,
                        notice: "",
                      });
                      setOverlay(null);
                    }}
                  >
                    Reprendre
                  </button>
                  {deleteId === g.id ? (
                    <>
                      <span>
                        Supprimer aussi les statistiques de cette partie ?
                      </span>
                      <button
                        className="bad"
                        onClick={() => {
                          update(removeGame(current.current, g.id));
                          setDeleteId(null);
                        }}
                      >
                        Confirmer la suppression
                      </button>
                      <button onClick={() => setDeleteId(null)}>Annuler</button>
                    </>
                  ) : (
                    <button onClick={() => setDeleteId(g.id)}>Supprimer</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <button onClick={() => download(session)}>
            Exporter la sauvegarde
          </button>
          <label>
            Importer une sauvegarde JSON{" "}
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setReplacement(null);
                setImportError("");
                try {
                  setReplacement(parseBackup(await file.text()));
                } catch {
                  setImportError("Fichier invalide ou incompatible.");
                }
              }}
            />
          </label>
          {importError && <p role="alert">{importError}</p>}
          {replacement && (
            <div>
              <p>
                Remplacer toutes les parties, tous les profils et toutes les
                statistiques de cet appareil par la sauvegarde importée ?
              </p>
              <button
                className="bad"
                onClick={() => {
                  update(replacement);
                  setReplacement(null);
                  setOverlay(null);
                }}
              >
                Confirmer le remplacement
              </button>
              <button onClick={() => setReplacement(null)}>
                Annuler l’import
              </button>
            </div>
          )}
        </Modal>
      )}
      {failure && (
        <Modal title="Enregistrement impossible">
          <p role="alert">
            {failure.reason === "conflict"
              ? "Une autre fenêtre a modifié la sauvegarde. Exporte cette copie avant de recharger."
              : "La modification n’a pas été validée. Réessaie sans recommencer le lancer ou la réponse."}
          </p>
          <button onClick={() => download(failure.candidate)}>
            Exporter la copie non enregistrée
          </button>
          {failure.reason !== "conflict" && (
            <button
              disabled={saving}
              onClick={() => void persist(failure.candidate)}
            >
              Réessayer
            </button>
          )}
          <button onClick={() => window.location.reload()}>
            Recharger la sauvegarde enregistrée
          </button>
        </Modal>
      )}
    </div>
  );
}
