/* global self, caches, fetch, URL */
const version = "__VERSION__";
const files = ["__FILES__"];
const prefix = "culture-generale:" + self.registration.scope + ":";
const name = prefix + version;
const urls = files.map((f) => new URL(f, self.registration.scope).href);
const index = new URL("index.html", self.registration.scope).href;
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(urls)));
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
