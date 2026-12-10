/* global self, caches, fetch, URL, Request */
const version = "__VERSION__";
const files = ["__FILES__"];
const prefix = "culture-generale:" + self.registration.scope + ":";
const name = prefix + version;
const urls = files.map((f) => new URL(f, self.registration.scope).href);
const index = new URL("index.html", self.registration.scope).href;
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // A fresh build must never reuse an older HTML response from the HTTP cache.
      // Version the network request, but retain canonical keys for offline navigation.
      const responses = await Promise.all(
        urls.map((url) => {
          const target = new URL(url);
          target.searchParams.set("v", version);
          return fetch(new Request(target, { cache: "reload" }));
        }),
      );
      if (responses.some((response) => !response.ok))
        throw Error("Offline resource unavailable");
      const html = await responses[urls.indexOf(index)].clone().text();
      if (
        files
          .filter((file) => file.startsWith("assets/"))
          .some((file) => !html.includes(file))
      )
        throw Error("Stale index for new offline build");
      const cache = await caches.open(name);
      await Promise.all(urls.map((url, i) => cache.put(url, responses[i])));
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(self.registration.scope)
  )
    return;
  const url = request.mode === "navigate" ? index : request.url;
  if (!urls.includes(url)) return;
  event.respondWith(
    caches
      .open(name)
      .then(async (cache) => (await cache.match(url)) || fetch(request)),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (event.data?.type === "STATUS" && event.ports[0]) {
    event.waitUntil(
      caches
        .open(name)
        .then(async (cache) =>
          event.ports[0].postMessage(
            (await Promise.all(urls.map((u) => cache.match(u)))).every(Boolean),
          ),
        )
        .catch(() => event.ports[0].postMessage(false)),
    );
  }
});
