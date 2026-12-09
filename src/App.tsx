import { useRef, useState } from "react";
import { createBoard } from "./engine/board";
import { createGame, transition } from "./engine/game";
import type { Command, GameEvent, GameState } from "./engine/game";
import { rollDie } from "./engine/random";
import type { RandomSource } from "./engine/random";
import { renameProfile } from "./players/profiles";
import type { PlayerProfile } from "./players/profiles";
import { Setup } from "./screens/Setup";
import type { SetupResult } from "./screens/Setup";
import { GameScreen } from "./screens/GameScreen";
import { Statistics } from "./screens/Statistics";
import { Modal } from "./components/Modal";
import "./styles/game.css";

const board = createBoard();
const randomWord = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
const defaultId = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (word) =>
    word.toString(16).padStart(8, "0"),
  ).join("");
type Session = {
  game: GameState | null;
  events: readonly GameEvent[];
  profiles: readonly PlayerProfile[];
  notice: string;
};
type Overlay = "rules" | "stats" | "abandon" | null;

export function App({
  randomSource = randomWord,
  idSource = defaultId,
}: { randomSource?: RandomSource; idSource?: () => string } = {}) {
  const [session, setSession] = useState<Session>({
    game: null,
    events: [],
    profiles: [],
    notice: "",
  });
  const current = useRef(session);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [largeText, setLargeText] = useState(false);
  const update = (next: Session) => {
    current.current = next;
    setSession(next);
  };
  function start(result: SetupResult) {
    if (current.current.game) return;
    const created = createGame({
      id: idSource(),
      startedAt: Date.now(),
      mode: result.mode,
      difficulty: result.difficulty,
      source: "physical",
      participants: result.participants,
    });
    const old = current.current;
    update({
      game: created.state,
      events: [...old.events, ...created.events],
      profiles: [...old.profiles, ...result.newProfiles],
      notice: "",
    });
  }
  function dispatch(command: Command) {
    const old = current.current,
      state = old.game;
    if (
      !state ||
      state.id !== session.game?.id ||
      state.revision !== session.game.revision
    )
      return;
    const actual =
      command.type === "roll"
        ? { type: "roll" as const, die: rollDie(randomSource) }
        : command;
    let r = transition(board, state, {
      ...actual,
      expectedRevision: state.revision,
    });
    if (!r.ok) return;
    const events = [...r.events];
    // Physical prompts are always available; no bank, asynchronous draw or persistence is required.
    if (
      r.state.stage.phase === "await-question" &&
      r.state.source === "physical"
    ) {
      const pending = r.state;
      const request =
        pending.stage.phase === "await-question" ? pending.stage.request : null;
      if (request) {
        const supplied: Command =
          request.kind === "regular"
            ? {
                type: "provide-question",
                question: { source: "physical", category: request.category },
              }
            : {
                type: "provide-card",
                card: {
                  source: "physical",
                  id: pending.id + "-card-" + pending.revision,
                },
              };
        const response = transition(board, pending, {
          ...supplied,
          expectedRevision: pending.revision,
        });
        if (!response.ok) return;
        events.push(...response.events);
        r = response;
      }
    }
    const next = r.state;
    let notice = "";
    if (command.type === "move" && next.stage.phase === "await-roll")
      notice = "Relance !";
    if (
      command.type === "verdict" &&
      state.stage.phase === "final-await-verdict" &&
      next.stage.phase === "await-roll"
    )
      notice = "Épreuve finale échouée";
    update({ ...old, game: next, events: [...old.events, ...events], notice });
  }
  const game = session.game;
  const mandatory =
    game &&
    [
      "await-category",
      "await-verdict",
      "final-await-category",
      "final-await-verdict",
    ].includes(game.stage.phase);
  return (
    <div
      className="app-shell"
      data-text-size={largeText ? "large" : "standard"}
    >
      <header className="app-header" inert={Boolean(overlay || mandatory)}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ✳
          </span>
          <div>
            <h1>Culture générale</h1>
            <p>Six univers · Une partie</p>
          </div>
        </div>
        <nav aria-label="Outils">
          <button
            className="header-button"
            aria-label={largeText ? "Réduire le texte" : "Agrandir le texte"}
            aria-pressed={largeText}
            onClick={() => setLargeText((v) => !v)}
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
        {game ? (
          <GameScreen
            state={game}
            board={board}
            dispatch={dispatch}
            notice={session.notice}
            blocked={Boolean(overlay)}
            onNew={() => update({ ...current.current, game: null, notice: "" })}
            onAbandon={() => setOverlay("abandon")}
          />
        ) : (
          <div inert={Boolean(overlay)}>
            <Setup
              profiles={session.profiles}
              onStart={start}
              randomSource={randomSource}
              idSource={idSource}
            />
          </div>
        )}
      </main>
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
              quartiers et donne trois bonnes réponses sur les six questions de
              la même carte, dans n'importe quel ordre. Quatre erreurs font
              perdre l'épreuve ; il faut quitter le centre puis y revenir.
            </p>
            <p>
              Les réponses se valident manuellement, sans annulation. Plusieurs
              pions peuvent partager une case.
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
    </div>
  );
}
