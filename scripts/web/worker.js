// The exporter prepends SHELL with immutable, build-specific URLs and integrity hashes.
const prefix = "trekkin-web-shell-";
const cacheName = prefix + SHELL.version;
const files = new Map(SHELL.files);

self.addEventListener("install", (event) => {
  // Atomic install. A redirect, login page, missing chunk or different build must
  // never replace the working app shell. No cookies or user responses are stored.
  const requests = SHELL.files.map(([url, integrity]) => new Request(url, {
    integrity, credentials: "omit", redirect: "error", cache: "reload",
  }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
});

self.addEventListener("activate", (event) => {
  // Keep the previous version while any open tabs are still using its chunks.
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cached(path) {
  const cache = await caches.open(cacheName);
  return cache.match(path, { ignoreVary: true });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.search ||
      request.headers.has("range") || request.headers.has("authorization")) return;

  const path = url.pathname;
  if (path === "/" || path === "/index.html") {
    if (request.mode !== "navigate") return;
    // Prefer a new release when online. Never write a navigation response to cache.
    event.respondWith(fetch(request).catch(async () => (await cached("/index.html")) ?? Response.error()));
  } else if (files.has(path) && (
    (request.destination === "script" && path.endsWith(".js")) ||
    (request.destination === "image" && path === "/trekkin-icon.png") ||
    (request.destination === "manifest" && path === "/manifest.webmanifest")
  )) {
    event.respondWith(cached(path).then((hit) => hit ?? fetch(request)));
  }
});
