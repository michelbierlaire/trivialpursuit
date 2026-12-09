import { useEffect, useState } from "react";
import { App } from "../App";
import { IndexedWorkspaceRepository } from "./indexeddb";
import type { Workspace } from "./workspace";
import { useOffline } from "./offline";

const repository = new IndexedWorkspaceRepository();
export function PersistentApp() {
  const [initial, setInitial] = useState<Workspace | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { status, waiting } = useOffline();
  useEffect(() => {
    let cancelled = false;
    repository
      .load()
      .then((w) => {
        if (!cancelled) setInitial(w);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  if (error)
    return (
      <main className="main-content">
        <h1>Culture générale</h1>
        <p role="alert">
          Impossible de lire les sauvegardes locales. Aucune donnée n’a été
          effacée.
        </p>
        <button
          onClick={() => {
            setError(false);
            setAttempt((n) => n + 1);
          }}
        >
          Réessayer
        </button>
      </main>
    );
  if (!initial)
    return (
      <main className="main-content">
        <p role="status">Chargement des sauvegardes…</p>
      </main>
    );
  return (
    <App
      initialWorkspace={initial}
      repository={repository}
      offlineStatus={status}
      onUpdate={
        waiting
          ? () => {
              navigator.serviceWorker.addEventListener(
                "controllerchange",
                () => window.location.reload(),
                { once: true },
              );
              waiting.postMessage({ type: "SKIP_WAITING" });
            }
          : undefined
      }
    />
  );
}
