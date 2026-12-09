import { emptyWorkspace, validateWorkspace } from "./workspace";
import type { Workspace } from "./workspace";

export type CommitResult =
  { ok: true } | { ok: false; reason: "conflict" | "storage-error" };
export interface WorkspaceRepository {
  load(): Promise<Workspace>;
  commit(expectedRevision: number, next: Workspace): Promise<CommitResult>;
}
const stores = ["meta", "games", "profiles", "events"] as const;
type Metadata = Omit<Workspace, "games" | "profiles" | "events"> & {
  gameIds: string[];
  profileIds: string[];
};
export class IndexedWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly factory: IDBFactory = globalThis.indexedDB) {}
  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = this.factory.open("culture-generale-workspace", 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("meta");
        db.createObjectStore("games", { keyPath: "id" });
        db.createObjectStore("profiles", { keyPath: "id" });
        db.createObjectStore("events", { keyPath: ["gameId", "sequence"] });
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () =>
        reject(Error("Base de données bloquée par un autre onglet"));
      req.onsuccess = () => {
        req.result.onversionchange = () => req.result.close();
        resolve(req.result);
      };
    });
  }
  async load(): Promise<Workspace> {
    const db = await this.open();
    try {
      return await new Promise<Workspace>((resolve, reject) => {
        const tx = db.transaction(stores, "readonly");
        const meta = tx.objectStore("meta").get("workspace"),
          games = tx.objectStore("games").getAll(),
          profiles = tx.objectStore("profiles").getAll(),
          events = tx.objectStore("events").getAll();
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => {
          try {
            if (!meta.result) {
              if (
                games.result.length ||
                profiles.result.length ||
                events.result.length
              )
                throw Error("Sauvegarde incomplète");
              resolve(emptyWorkspace());
              return;
            }
            const { gameIds, profileIds, ...metadata } =
              meta.result as Metadata;
            if (
              gameIds.length !== games.result.length ||
              profileIds.length !== profiles.result.length
            )
              throw Error("Sauvegarde incomplète");
            resolve(
              validateWorkspace({
                ...metadata,
                games: gameIds.map((id) =>
                  games.result.find((g) => g.id === id),
                ),
                profiles: profileIds.map((id) =>
                  profiles.result.find((p) => p.id === id),
                ),
                events: events.result,
              }),
            );
          } catch (error) {
            reject(error);
          }
        };
      });
    } finally {
      db.close();
    }
  }
  async commit(
    expectedRevision: number,
    next: Workspace,
  ): Promise<CommitResult> {
    let db: IDBDatabase | undefined;
    try {
      next = validateWorkspace(next);
      if (next.revision !== expectedRevision + 1)
        throw Error("Invalid revision");
      db = await this.open();
      const database = db;
      return await new Promise<CommitResult>((resolve) => {
        const tx = database.transaction(stores, "readwrite");
        let reason: "conflict" | "storage-error" = "storage-error";
        tx.oncomplete = () => resolve({ ok: true });
        tx.onabort = () => resolve({ ok: false, reason });
        const meta = tx.objectStore("meta");
        const req = meta.get("workspace");
        req.onsuccess = () => {
          try {
            if ((req.result?.revision ?? 0) !== expectedRevision) {
              reason = "conflict";
              tx.abort();
              return;
            }
            const { games, profiles, events, ...metadata } = next;
            for (const [name, rows] of [
              ["games", games],
              ["profiles", profiles],
              ["events", events],
            ] as const) {
              const store = tx.objectStore(name);
              store.clear();
              for (const row of rows) store.put(row);
            }
            meta.put(
              {
                ...metadata,
                gameIds: games.map((g) => g.id),
                profileIds: profiles.map((p) => p.id),
              },
              "workspace",
            );
          } catch {
            tx.abort();
          }
        };
      });
    } catch {
      return { ok: false, reason: "storage-error" };
    } finally {
      db?.close();
    }
  }
}
