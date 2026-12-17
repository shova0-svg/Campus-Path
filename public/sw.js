/* Campus Path service worker — offline-first app shell + data cache. */

/**
 * How long a navigation may wait for the network before the cached page is
 * used instead. A slow or flaky connection has to fall back fast: a student on
 * weak mobile data is better served the cached app straight away than left
 * staring at a blank page for the browser's full network timeout.
 */
const NAVIGATION_TIMEOUT_MS = 3000;

/** Bumped whenever the caching strategy itself changes. */
const STRATEGY_VERSION = "v28";

/**
 * Stamped by `scripts/generate-precache-manifest.mjs` after every build.
 *
 * A browser installs a new service worker only when `sw.js` changes bytes. The
 * precache list lives in a separate manifest that the worker fetches itself, so
 * without this constant a deploy that only renamed chunks would never reach an
 * installed app — the old worker would keep serving asset names the new build
 * no longer has. Do not edit by hand; the build script owns it.
 */
const BUILD_VERSION = "dev";

/**
 * Runtime cache for images and fonts that were not in the precache list.
 *
 * It is deliberately *not* versioned per build: the photos in it belong to
 * listings and avatars that do not change when the app is redeployed, so
 * throwing them away on every deploy would cost a student mobile data for
 * nothing.
 */
const RUNTIME_CACHE = `campus-path-runtime-${STRATEGY_VERSION}`;

/** Most bytes of runtime-cached images/fonts to keep. */
const RUNTIME_CACHE_MAX_BYTES = 12 * 1024 * 1024;

/** Largest single runtime entry worth keeping. */
const RUNTIME_ENTRY_MAX_BYTES = 2 * 1024 * 1024;

/**
 * The URL the generic app shell is stored under.
 *
 * The shell is the server-rendered HTML of `/`. One copy boots every route:
 * the client router sees that the dehydrated match does not line up with the
 * requested URL and re-resolves the route itself. The HTML carries the build
 * manifest and a splash body and nothing personal, so a single copy is safe to
 * share between users of the same phone.
 */
const SHELL_KEY = "/__shell";

/** Prefix of the per-build precache names. */
const PRECACHE_PREFIX = `campus-path-${STRATEGY_VERSION}-`;

/**
 * The precache to read from, resolved on first use.
 *
 * It cannot be a constant and it cannot be remembered across restarts: the
 * worker is torn down when idle and woken again for the next fetch, and a
 * stale or default name would open an empty cache and leave the app with
 * nothing to serve offline. So it is looked up from the cache storage the
 * first time it is needed and then kept for the life of this worker.
 */
let resolvedPrecache = null;

async function precache() {
  if (resolvedPrecache) return resolvedPrecache;
  try {
    const keys = await caches.keys();
    const names = keys.filter((key) => key.startsWith(PRECACHE_PREFIX)).sort();
    if (names.length > 0) {
      resolvedPrecache = names[names.length - 1];
      return resolvedPrecache;
    }
  } catch (_) {
    // Fall through to the null return below.
  }
  return null;
}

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
  if (event.data?.type === "CLEAR_PERSONAL") {
    // Sign-out. The precached shell and assets stay — they hold no personal
    // data and the app still has to open offline to show the sign-in screen —
    // but the runtime cache is dropped because it holds the shop photos and
    // avatars this user looked at.
    event.waitUntil(caches.delete(RUNTIME_CACHE));
  }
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

/**
 * The page shown when a navigation arrives and this device has never loaded the
 * app with internet, so there is no shell and no cached page to serve.
 *
 * It is self-contained on purpose: no stylesheet, no script, no font. Anything
 * it referenced would itself be unavailable.
 */
const NEVER_INSTALLED_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Campus Path</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem;
    font: 15px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif;
    background: radial-gradient(circle at top, #14365F 0%, #0B1F3A 55%, #081628 100%);
    color: #fff;
  }
  .card {
    max-width: 26rem; width: 100%; text-align: center; padding: 2.25rem 1.75rem;
    border-radius: 1.5rem; background: rgba(255,255,255,.06);
    border: 1px solid rgba(255,255,255,.14);
  }
  .mark {
    width: 52px; height: 52px; margin: 0 auto 1rem; border-radius: 1rem;
    display: grid; place-items: center; font-size: 1.4rem;
    background: #F6D98A; color: #0B1F3A;
  }
  h1 { margin: 0 0 .5rem; font-size: 1.2rem; letter-spacing: -.01em; }
  p { margin: 0 0 .4rem; color: rgba(255,255,255,.78); }
  .bn { color: rgba(255,255,255,.9); }
</style>
</head>
<body>
  <div class="card">
    <div class="mark">✦</div>
    <h1>Open Campus Path once with internet</h1>
    <p>The app has not been downloaded to this device yet, so there is nothing to show offline.</p>
    <p class="bn">একবার ইন্টারনেট চালু করে Campus Path খুলুন — এরপর ইন্টারনেট ছাড়াই ব্যবহার করতে পারবেন।</p>
  </div>
</body>
</html>`;

function neverInstalledResponse() {
  return new Response(NEVER_INSTALLED_HTML, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

/**
 * Only a response worth reusing is ever cached.
 *
 * Redirects, error responses and anything that is not a same-origin 200 are
 * rejected. A cached redirect would send an offline visitor round in circles,
 * and a cached error would be shown again and again with no network to fix it.
 */
function isCacheable(res) {
  if (!res) return false;
  if (res.status !== 200) return false;
  if (res.redirected) return false;
  if (res.type !== "basic") return false;
  return true;
}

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
function cacheWrite(cacheName, request, res, event) {
  if (!cacheName || !isCacheable(res)) return;
  const copy = res.clone();
  const write = caches
    .open(cacheName)
    .then((cache) => cache.put(request, copy))
    .catch(() => {
      // A full or unavailable cache must not break the response.
    });
  if (event) event.waitUntil(write);
}

/** Fetches with a deadline; resolves to null when the deadline passes. */
async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The size of a response body, from its header when it has one. */
async function responseSize(res) {
  const declared = Number(res?.headers.get("content-length") ?? 0);
  if (declared > 0) return declared;
  try {
    // A cross-origin image is an opaque response with no readable headers, so
    // the body has to be measured instead.
    return (await res.clone().blob()).size;
  } catch (_) {
    return 0;
  }
}

/** Trims the runtime cache to its byte budget, oldest entries first. */
async function trimRuntimeCache() {
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    const keys = await cache.keys();
    let total = 0;
    const sized = [];
    for (const request of keys) {
      const len = await responseSize(await cache.match(request));
      total += len;
      sized.push({ request, len });
    }
    if (total <= RUNTIME_CACHE_MAX_BYTES) return;
    // Cache keys come back in insertion order, so the oldest are dropped first.
    for (const entry of sized) {
      if (total <= RUNTIME_CACHE_MAX_BYTES) break;
      await cache.delete(entry.request);
      total -= entry.len;
    }
  } catch (_) {
    // Trimming is best-effort; a failure must not break a response.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // The manifest is fetched fresh, never from a cache, so a new build is
      // always seen. A failure here means the app cannot be made offline-ready
      // and the install must fail rather than leave a half-populated cache.
      const response = await fetch("/precache-manifest.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`precache manifest: HTTP ${response.status}`);
      const manifest = await response.json();

      // The build version is stamped into this script, so a worker that has it
      // already knows which cache it is building. Falling back to the manifest
      // keeps an unstamped development worker working.
      const name = `${PRECACHE_PREFIX}${BUILD_VERSION === "dev" ? manifest.version : BUILD_VERSION}`;
      const cache = await caches.open(name);
      const assets = Array.isArray(manifest.assets) ? manifest.assets : [];

      // Assets are added one at a time and a single failure is tolerated: a
      // file that 404s must not stop the rest from being precached. The shell
      // is the one entry that is required, because without it the app cannot
      // boot offline at all.
      await Promise.allSettled(
        assets.map(async (url) => {
          const res = await fetch(url, { cache: "no-store" });
          if (!isCacheable(res)) throw new Error(`not cacheable: ${url}`);
          await cache.put(url, res);
        }),
      );

      const shellRoutes = manifest.shellRoutes ?? ["/"];
      const shellResponse = await fetch(shellRoutes[0], { cache: "no-store" });
      if (!isCacheable(shellResponse)) {
        throw new Error(`app shell: HTTP ${shellResponse.status}`);
      }
      await cache.put(SHELL_KEY, shellResponse.clone());
      await cache.put("/", shellResponse);

      // Deep links get their own HTML so a cold open on them is served the
      // right document rather than the generic shell.
      await Promise.allSettled(
        shellRoutes
          .filter((route) => route !== "/")
          .map(async (route) => {
            const res = await fetch(route, { cache: "no-store" });
            if (!isCacheable(res)) throw new Error(`not cacheable: ${route}`);
            await cache.put(route, res);
          }),
      );

      // Only now, with the new cache complete, is it safe to point this worker
      // at it. The previous version's cache is untouched until activate.
      resolvedPrecache = name;
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const current = await precache();
      // Only this app's older precaches are removed, and only once the new one
      // is in place, so a client is never left between two versions.
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(PRECACHE_PREFIX) && key !== current)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  // Sign-in redirects must always reach the network.
  if (sameOrigin && url.pathname.startsWith("/~oauth")) return;
  // Live notice fetches must never be served from the offline cache.
  if (sameOrigin && url.pathname.startsWith("/api/")) return;
  // The manifest is always fetched fresh, or a new build would never be seen.
  if (sameOrigin && url.pathname === "/precache-manifest.json") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, event));
    return;
  }

  const isImageOrFont =
    request.destination === "image" || request.destination === "font";

  // Images and fonts that were not precached — shop photos, avatars — are
  // stale-while-revalidate so a listing seen once is still visible offline.
  if (isImageOrFont) {
    event.respondWith(handleRuntime(request, event));
    return;
  }

  if (sameOrigin) {
    event.respondWith(handlePrecachedAsset(request, event));
  }
});

/**
 * Navigations: network-first with a short timeout, then the cached HTML for
 * that URL, then the generic shell.
 */
async function handleNavigation(request, event) {
  const network = await fetchWithTimeout(request, NAVIGATION_TIMEOUT_MS);
  if (network && network.ok) {
    // A live response is always handed back, including one that arrived via a
    // redirect. `cacheWrite` refuses redirected responses, so a redirect is
    // never stored — which is what would send an offline visitor round in
    // circles — but it is still followed while the network is there.
    cacheWrite(await precache(), request, network, event);
    return network;
  }

  const name = await precache();
  if (name) {
    const cache = await caches.open(name);
    const exact = await cache.match(request, { ignoreSearch: true });
    if (exact) return exact;
    const shell = await cache.match(SHELL_KEY);
    if (shell) return shell;
  }

  // Nothing was ever installed on this device. Saying so is the only honest
  // thing to show; the old behaviour was a splash that could never hydrate.
  return neverInstalledResponse();
}

/** Hashed scripts and styles: cache-first. */
async function handlePrecachedAsset(request, event) {
  const name = await precache();
  if (name) {
    const hit = await caches.open(name).then((cache) => cache.match(request));
    if (hit) return hit;
  }

  try {
    const res = await fetch(request);
    if (isCacheable(res)) cacheWrite(name, request, res, event);
    return res;
  } catch (_) {
    return Response.error();
  }
}

/** Runtime images and fonts: stale-while-revalidate, capped. */
async function handleRuntime(request, event) {
  const name = await precache();
  if (name) {
    // A precached font or icon is authoritative and never revalidated.
    const hit = await caches.open(name).then((cache) => cache.match(request));
    if (hit) return hit;
  }

  const cache = await caches.open(RUNTIME_CACHE);
  const hit = await cache.match(request);

  const network = fetch(request)
    .then(async (res) => {
      if (!res.ok || res.status !== 200) return res;
      const length = await responseSize(res);
      if (length <= RUNTIME_ENTRY_MAX_BYTES) {
        await cache.put(request, res.clone());
        event.waitUntil(trimRuntimeCache());
      }
      return res;
    })
    .catch(() => null);

  if (hit) {
    event.waitUntil(network);
    return hit;
  }
  return (await network) ?? Response.error();
}
