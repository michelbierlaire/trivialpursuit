import { expect, it } from "vitest";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { IndexedWorkspaceRepository } from "../../src/storage/indexeddb";
import { emptyWorkspace, withGame } from "../../src/storage/workspace";
import { createGame } from "../../src/engine/game";
const game = createGame({
  id: "g",
  startedAt: 1,
  source: "physical",
  mode: "quick",
  difficulty: "mixed",
  participants: [{ id: "a", name: "Alice", profileId: "p", pawn: "one" }],
});
const candidate = {
  ...withGame(
    { ...emptyWorkspace(), profiles: [{ id: "p", name: "Alice" }] },
    game.state,
    game.events,
  ),
  revision: 1,
};
it("stores and reopens a complete workspace atomically, with CAS on stale tabs", async () => {
  const factory = new IDBFactory();
  const a = new IndexedWorkspaceRepository(factory),
    b = new IndexedWorkspaceRepository(factory);
  expect(await a.load()).toEqual(emptyWorkspace());
  expect(await a.commit(0, candidate)).toEqual({ ok: true });
  expect(await b.load()).toEqual(candidate);
  const next = { ...candidate, revision: 2, preferences: { largeText: true } };
  expect(await b.commit(1, next)).toEqual({ ok: true });
  expect(
    await a.commit(1, { ...candidate, revision: 2, notice: "stale" }),
  ).toEqual({ ok: false, reason: "conflict" });
  expect(await a.load()).toEqual(next);
});
it("aborts a partial write and keeps the previous snapshot and statistics", async () => {
  const repo = new IndexedWorkspaceRepository(new IDBFactory());
  await repo.commit(0, candidate);
  const original = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (
    ...args: Parameters<typeof original>
  ) {
    if (this.name === "profiles") throw Error("simulated disk error");
    return original.apply(this, args);
  };
  try {
    expect(
      await repo.commit(1, {
        ...candidate,
        revision: 2,
        notice: "must not persist",
      }),
    ).toEqual({ ok: false, reason: "storage-error" });
  } finally {
    IDBObjectStore.prototype.put = original;
  }
  expect(await repo.load()).toEqual(candidate);
});
it("rejects invalid replacement and keeps persisted data", async () => {
  const repo = new IndexedWorkspaceRepository(new IDBFactory());
  await repo.commit(0, candidate);
  expect(
    await repo.commit(1, { ...candidate, revision: 2, activeGameId: "bad" }),
  ).toEqual({ ok: false, reason: "storage-error" });
  expect(await repo.load()).toEqual(candidate);
});
