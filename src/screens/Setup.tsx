import { useState } from "react";
import type { GameDifficulty, Mode, Participant, Source } from "../engine/game";
import type { PlayerProfile } from "../players/profiles";
import { createProfile } from "../players/profiles";
import { pawnColors } from "../components/categories";

export type SetupSlot = { name: string; profile: string };
export type SetupResult = {
  participants: readonly Participant[];
  newProfiles: readonly PlayerProfile[];
  mode: Mode;
  difficulty: GameDifficulty;
  source: Source;
};
type SetupProps = {
  profiles: readonly PlayerProfile[];
  onStart: (result: SetupResult) => void;
  idSource: () => string;
  randomSource: () => number;
};
const defaultSlot = (index: number): SetupSlot => ({
  name: "Joueur " + (index + 1),
  profile: "guest",
});
function randomIndex(n: number, source: () => number): number {
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const value = source();
    if (!Number.isInteger(value) || value < 0 || value >= 2 ** 32)
      throw Error("Invalid random word");
    if (value < limit) return value % n;
  }
}
export function Setup({
  profiles,
  onStart,
  idSource,
  randomSource,
}: SetupProps) {
  const [slots, setSlots] = useState<SetupSlot[]>([
    defaultSlot(0),
    defaultSlot(1),
  ]);
  const [mode, setMode] = useState<Mode>("classic");
  const [difficulty, setDifficulty] = useState<GameDifficulty>("mixed");
  const [source, setSource] = useState<Source>("digital");
  const [order, setOrder] = useState("manual");
  const [error, setError] = useState("");
  function update(index: number, patch: Partial<SetupSlot>) {
    setSlots((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    );
    setError("");
  }
  function reorder(index: number, delta: number) {
    setSlots((prev) => {
      const arr = [...prev],
        target = index + delta;
      [arr[index], arr[target]] = [arr[target]!, arr[index]!];
      return arr;
    });
  }
  function start() {
    if (slots.some((s) => !s.name.trim())) {
      setError("Chaque joueur doit avoir un nom.");
      return;
    }
    const existing = slots.filter(
      (s) => s.profile !== "guest" && s.profile !== "new",
    );
    if (new Set(existing.map((s) => s.profile)).size !== existing.length) {
      setError("Un profil ne peut être sélectionné qu’une fois.");
      return;
    }
    const arranged = [...slots];
    if (order === "random")
      for (let i = arranged.length - 1; i > 0; i--) {
        const j = randomIndex(i + 1, randomSource);
        [arranged[i], arranged[j]] = [arranged[j]!, arranged[i]!];
      }
    const newProfiles: PlayerProfile[] = [];
    const participants = arranged.map((s, i): Participant => {
      let profileId: string | undefined;
      if (s.profile === "new") {
        profileId = idSource();
        newProfiles.push(createProfile(profileId, s.name.trim()));
      } else if (s.profile !== "guest") profileId = s.profile;
      return {
        id: "a" + i,
        name: s.name.trim(),
        pawn: "pawn-" + i,
        ...(profileId ? { profileId } : {}),
      };
    });
    onStart({ participants, newProfiles, mode, difficulty, source });
  }
  return (
    <section className="setup">
      <div className="setup-intro">
        <p className="eyebrow">Le salon des connaissances</p>
        <h2>À vous de jouer.</h2>
        <p>Plusieurs générations, six catégories, un seul plateau.</p>
        <div className="prototype-note">
          <strong>Questions hors connexion</strong>
          <p>
            Les parties et profils sont sauvegardés sur cet appareil. Jouez avec
            vos cartes ou avec la banque numérique hors connexion.
          </p>
        </div>
      </div>
      <form
        className="setup-card"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <div className="form-heading">
          <p className="eyebrow">Préparation</p>
          <h2>Nouvelle partie</h2>
        </div>
        <div className="form-grid">
          <label>
            Nombre de joueurs
            <select
              value={slots.length}
              onChange={(e) => {
                const n = Number(e.target.value);
                setSlots((prev) =>
                  Array.from(
                    { length: n },
                    (_, i) => prev[i] ?? defaultSlot(i),
                  ),
                );
                setError("");
              }}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Mode de jeu
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
            >
              <option value="classic">Classique</option>
              <option value="quick">Rapide</option>
            </select>
          </label>
          <label>
            Difficulté
            <select
              value={difficulty}
              onChange={(e) =>
                setDifficulty(
                  e.target.value === "mixed"
                    ? "mixed"
                    : (Number(e.target.value) as GameDifficulty),
                )
              }
            >
              <option value="mixed">Mixte</option>
              <option value="1">Facile</option>
              <option value="2">Intermédiaire</option>
              <option value="3">Difficile</option>
            </select>
          </label>
          <label>
            Ordre de jeu
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="manual">Ordre affiché</option>
              <option value="random">Tirage au sort</option>
            </select>
          </label>
        </div>
        <label>
          Source des questions
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as Source)}
          >
            <option value="digital">Banque numérique</option>
            <option value="physical">Cartes physiques</option>
          </select>
        </label>
        <p className="muted small">
          La difficulté ne modifie pas les questions des cartes physiques.
        </p>
        <div className="slots">
          {slots.map((slot, i) => (
            <div className="slot" key={i}>
              <span
                className="pawn-token"
                style={{
                  background: pawnColors[i],
                  color: i === 2 ? "#302615" : "white",
                }}
              >
                {i + 1}
              </span>
              <label className="slot-name">
                <span>Nom du joueur {i + 1}</span>
                <input
                  value={slot.name}
                  readOnly={slot.profile !== "guest" && slot.profile !== "new"}
                  onChange={(e) => update(i, { name: e.target.value })}
                  maxLength={32}
                />
              </label>
              <label className="slot-profile">
                <span>Profil du joueur {i + 1}</span>
                <select
                  value={slot.profile}
                  onChange={(e) => {
                    const profile = e.target.value;
                    const found = profiles.find((p) => p.id === profile);
                    update(i, {
                      profile,
                      ...(found ? { name: found.name } : {}),
                    });
                  }}
                >
                  <option value="guest">Invité</option>
                  <option value="new">Nouveau profil</option>
                  {profiles.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="order-buttons">
                <button
                  type="button"
                  className="subtle"
                  aria-label={"Monter le joueur " + (i + 1)}
                  onClick={() => reorder(i, -1)}
                  disabled={i === 0}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="subtle"
                  aria-label={"Descendre le joueur " + (i + 1)}
                  onClick={() => reorder(i, 1)}
                  disabled={i === slots.length - 1}
                >
                  ↓
                </button>
              </div>
            </div>
          ))}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="source-pill">
          Source ·{" "}
          {source === "physical" ? "Cartes physiques" : "Banque numérique"}
        </div>
        <button type="submit" className="primary start-button">
          Commencer la partie <span aria-hidden="true">→</span>
        </button>
      </form>
    </section>
  );
}
