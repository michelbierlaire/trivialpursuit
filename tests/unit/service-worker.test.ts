import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const template = readFileSync("scripts/service-worker.js", "utf8");
const assets = ["./", "index.html", "assets/new.js"];
function install(html: string) {
  const listeners = new Map<
    string,
    (event: { waitUntil(p: Promise<void>): void }) => void
  >();
  const put = vi.fn(async (_url: string, _response: Response) => {
    void _url;
    void _response;
  });
  const remove = vi.fn(async () => true);
  const fetch = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    return new Response(url.pathname.endsWith(".js") ? "new code" : html);
  });
  const cache = { put, addAll: vi.fn(async () => {}) };
  runInNewContext(
    template
      .replace('"__VERSION__"', '"v2"')
      .replace('["__FILES__"]', JSON.stringify(assets)),
    {
      self: {
        registration: { scope: "https://example.org/game/" },
        addEventListener: (
          name: string,
          fn: typeof listeners extends Map<string, infer V> ? V : never,
        ) => listeners.set(name, fn),
      },
      caches: { open: async () => cache, delete: remove },
      fetch,
      URL,
      Request,
    },
  );
  let pending: Promise<void> | undefined;
  listeners.get("install")!({
    waitUntil: (p) => {
      pending = p;
    },
  });
  return { pending: pending!, fetch, put, remove };
}

it("installs fresh versioned resources under their canonical offline URLs", async () => {
  const result = install('<script src="./assets/new.js"></script>');
  await result.pending;
  expect(result.fetch).toHaveBeenCalledTimes(3);
  for (const [request] of result.fetch.mock.calls) {
    expect(new URL(request.url).searchParams.get("v")).toBe("v2");
    expect(request.cache).toBe("reload");
  }
  expect(result.put.mock.calls.map((call) => call[0])).toEqual(
    assets.map((path) => new URL(path, "https://example.org/game/").href),
  );
});

it("rejects a stale index from an intermediary instead of activating a broken upgrade", async () => {
  const result = install('<script src="./assets/old.js"></script>');
  await expect(result.pending).rejects.toThrow("index");
  expect(result.put).not.toHaveBeenCalled();
});
