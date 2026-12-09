import { useState } from "react";
import { categories } from "../engine/board";
import type { GameEvent } from "../engine/game";
import type { PlayerProfile } from "../players/profiles";
import { projectStatistics } from "../players/statistics";
import { categoryInfo } from "../components/categories";
import { Modal } from "../components/Modal";

export function Statistics({
  profiles,
  events,
  onRename,
  onClose,
}: {
  profiles: readonly PlayerProfile[];
  events: readonly GameEvent[];
  onRename: (id: string, name: string) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(profiles[0]?.id ?? "");
  const profile = profiles.find((p) => p.id === selected);
  const [name, setName] = useState(profile?.name ?? "");
  const stats = profile ? projectStatistics(profile.id, events) : null;
  const pct = (n: number | null) =>
    n === null
      ? "—"
      : new Intl.NumberFormat("fr-CH", {
          style: "percent",
          maximumFractionDigits: 1,
        }).format(n);
  return (
    <Modal title="Profils et statistiques" onClose={onClose}>
      <p className="muted">
        Profils enregistrés sur cet appareil. Les invités ne sont pas
        enregistrés.
      </p>
      {profile && stats ? (
        <>
          <label>
            Profil
            <select
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                setName(
                  profiles.find((p) => p.id === e.target.value)?.name ?? "",
                );
              }}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="inline-form">
            <label>
              Nom du profil
              <input
                value={name}
                maxLength={32}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button
              disabled={!name.trim() || name.trim() === profile.name}
              onClick={() => onRename(profile.id, name.trim())}
            >
              Renommer
            </button>
          </div>
          <div className="stat-grid">
            <div>
              <span>Réponses justes</span>
              <strong>
                {stats.total.correct}/
                {stats.total.correct + stats.total.incorrect}
              </strong>
            </div>
            <div>
              <span>Taux global</span>
              <strong>{pct(stats.total.rate)}</strong>
            </div>
            <div>
              <span>
                {stats.gamesPlayed} partie{stats.gamesPlayed !== 1 ? "s" : ""}
              </span>
              <strong>
                {stats.gamesWon} victoire{stats.gamesWon !== 1 ? "s" : ""}
              </strong>
            </div>
          </div>
          <p className="muted small">
            {stats.gamesCompleted} terminée(s) · {stats.gamesAbandoned}{" "}
            abandonnée(s)
          </p>
          <h3>Par catégorie</h3>
          <div className="category-stats">
            {categories.map((c) => {
              const r = stats.byCategory[c];
              return (
                <div key={c}>
                  <span
                    className="category-key"
                    style={{
                      background: categoryInfo[c].color,
                      color: categoryInfo[c].ink,
                    }}
                  >
                    {categoryInfo[c].symbol}
                  </span>
                  <span>{categoryInfo[c].label}</span>
                  <span>
                    {r.correct}/{r.correct + r.incorrect}
                  </span>
                  <strong>{pct(r.rate)}</strong>
                </div>
              );
            })}
          </div>
          <h3>Par source</h3>
          <div className="category-stats rates">
            {(["physical", "digital"] as const).map((source) => {
              const r = stats.bySource[source];
              return (
                <div key={source} data-testid={"source-" + source}>
                  <span>
                    {source === "physical"
                      ? "Cartes physiques"
                      : "Questions numériques"}
                  </span>
                  <span>
                    {r.correct}/{r.correct + r.incorrect}
                  </span>
                  <strong>{pct(r.rate)}</strong>
                </div>
              );
            })}
          </div>
          <h3>Par difficulté numérique</h3>
          <div className="category-stats rates">
            {([1, 2, 3] as const).map((difficulty) => {
              const r = stats.byDifficulty[difficulty];
              return (
                <div key={difficulty} data-testid={"difficulty-" + difficulty}>
                  <span>
                    {["Facile", "Intermédiaire", "Difficile"][difficulty - 1]}
                  </span>
                  <span>
                    {r.correct}/{r.correct + r.incorrect}
                  </span>
                  <strong>{pct(r.rate)}</strong>
                </div>
              );
            })}
          </div>
          <h3>Historique</h3>
          <ul className="history">
            {stats.history.map((h) => (
              <li key={h.gameId}>
                <span>{new Date(h.startedAt).toLocaleDateString("fr-CH")}</span>
                <span>
                  {
                    {
                      "in-progress": "En cours",
                      won: "Gagnée",
                      lost: "Perdue",
                      abandoned: "Abandonnée",
                    }[h.status]
                  }
                </span>
                <strong>
                  {h.answers.correct}/{h.answers.correct + h.answers.incorrect}
                </strong>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Les cartes physiques ne possèdent pas de difficulté numérique
            connue.
          </p>
        </>
      ) : (
        <p>
          Aucun profil permanent pour l’instant. Crée un nouveau profil lors de
          la préparation d’une partie.
        </p>
      )}
    </Modal>
  );
}
