/* Campus Path service worker — offline-first app shell + data cache. */
const CACHE = "campus-path-v27";
const CORE = [
  "/",
  "/auth",
  "/student",
  "/teachers",
  "/cr",
  "/updates",
  "/settings",
  "/right-now",
  "/shop",
  "/shop/new",
  "/shop/my",
  "/shop/wishlist",
  "/shop/requests",
  "/shop/inbox",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/brand/campus-path-icon.svg",
  "/rpi-campus-3d.jpg",
];

function notificationOptions(payload) {
  const urgent = payload.urgent === true;
  const tag = payload.tag || payload.id || `campus-path-${Date.now()}`;
  return {
    body: payload.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag,
    renotify: payload.renotify === true && Boolean(payload.tag),
    requireInteraction: urgent,
    vibrate: urgent ? [250, 120, 250, 120, 250] : [120, 60, 120],
    data: {
      url: payload.url || "/student",
      id: payload.id || "",
      type: payload.type || "",
      receivedAt: Date.now(),
    },
  };
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "SHOW_NOTIFICATION") {
    self.registration.showNotification(
      event.data.title || "Campus Path",
      notificationOptions(event.data),
    );
  }
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "CLEAR_CACHE") {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { body: event.data?.text() || "" };
  }
  const title = payload.title || "Campus Path";
  // Tell open tabs so they can play the custom sound (background sound can't be changed).
  const broadcast = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clients) => {
      for (const client of clients) client.postMessage({ type: "PUSH_RECEIVED", payload });
    })
    .catch(() => {});
  event.waitUntil(
    Promise.all([
      broadcast,
      self.registration.showNotification(title, notificationOptions(payload)),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/student";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((c) => new URL(c.url).origin === self.location.origin);
      if (existing) return existing.focus().then(() => existing.navigate(url));
      return self.clients.openWindow(url);
    }),
  );
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Cache all at once; ignore individual failures (e.g. a missing route in dev).
      .then((cache) => Promise.allSettled(CORE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
        ),
      self.clients.claim(),
    ]),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Sign-in redirects must always reach the network.
  if (url.pathname.startsWith("/~oauth")) return;
  // Live notice fetches must never be served from the offline cache.
  if (url.pathname.startsWith("/api/")) return;

  /**
   * Puts a successful response in the cache, and returns the promise so the
   * caller can keep the worker alive until the write is done.
   *
   * The write must be handed to `event.waitUntil()`. A fire-and-forget
   * `caches.open().then(c.put())` is cut short when the browser tears the
   * worker down, which silently loses the cache entry — the asset then never
   * becomes available offline, and the installed app opens on a blank screen
   * with no network to fall back on.
   */
  const cacheWrite = (res) => {
    if (!(res && res.ok && res.type === "basic")) return Promise.resolve();
    const copy = res.clone();
    return caches
      .open(CACHE)
      .then((cache) => cache.put(request, copy))
      .catch(() => {
        // A full or unavailable cache must not break the response.
      });
  };

  if (request.mode === "navigate") {
    // Network-first: a new deploy must never be hidden by an old cached shell.
    event.respondWith(
      fetch(request)
        .then((res) => {
          event.waitUntil(cacheWrite(res));
          return res;
        })
        .catch(async () => {
          // Offline: serve the cached shell for this route, or the cached
          // home shell. The last one is a safety net — the app is a
          // single-page app, so any cached shell boots the router.
          const hit = await caches.match(request);
          if (hit) return hit;
          const fallback = await caches.match("/");
          return fallback || Response.error();
        }),
    );
    return;
  }

  // Static assets: cache-first, but only cache successful responses. The
  // filenames carry a content hash, so a hit is always the right version.
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request)
          .then((res) => {
            event.waitUntil(cacheWrite(res));
            return res;
          })
          .catch(() => Response.error()),
    ),
  );
});
