# Offline first — design

**Status:** design for `feat/offline-first`. Nothing here is deployed to production.

Campus Path's tagline is "Offline first". Today the installed app does **not** open with no
internet: it shows a page whose entire body text is the two words "Campus Path". This document
records why, and what is being built to fix it.

---

## 1. Root cause (measured, not guessed)

Reproduced with Playwright (Chromium, service worker enabled) against a local production build
(`cd .vercel/output && npx srvx --static ./static ./functions/__server.func/index.mjs`).

### 1.1 The "Campus Path" page is dead server HTML, not an offline fallback

`src/routes/index.tsx` renders a splash until it knows whether the app is running standalone:

```tsx
function AppSplash() { /* … <span …>Campus Path</span> … */ }
if (!standaloneKnown) return <AppSplash />;
```

`standaloneKnown` starts `false` and is only set inside a `useEffect`, so it is **always false
during SSR**. The HTML the service worker precaches for `/` is therefore the splash markup. Offline
the body text measured **11 characters: "Campus Path"**. It never becomes an app because every
script it references fails to load.

### 1.2 The precache list contains no JavaScript or CSS

`public/sw.js` `CORE` is 13 HTML routes plus the manifest, four icons, one SVG and
`rpi-campus-3d.jpg`. After install, the cache dump was:

```
campus-path-v27: 20 entries
hashed /assets/ entries: 0
```

Offline, **90+ distinct requests failed** with `net::ERR_FAILED`: every `/assets/*.js`,
`/assets/styles-*.css`, `/fonts/inter-latin.woff2`, `/fonts/noto-bangla-bengali.woff2`.
No script runs → no hydration → no client router → the page cannot navigate. In-app navigation
offline found `links: []`, because there is no DOM to click.

### 1.3 Offline navigation results

Every response was `200` from the service worker, and every one was unusable:

| path | title | body | what was actually served |
|---|---|---|---|
| `/` | Campus Path — Find your way on campus | "Campus Path" (11 ch) | cached SSR HTML, no chunks |
| `/updates` | Class Updates | 125 ch, signed-out copy | cached SSR HTML of `/updates` |
| `/teachers` | Teachers | "0 teachers · 0 departments" | cached SSR HTML |
| `/student` | Account | "Not signed in" | cached SSR HTML, **signed out** |
| `/shop` | Campus Shop | 369 ch | cached SSR HTML |
| `/routine` | Campus Path | "Campus Path" | not a route → fell back to cached `/` |
| `/settings` | Campus Path | **0 ch, 2 body children** | **blank** |

### 1.4 Which of the suspected causes are real

| # | Hypothesis | Verdict | Evidence |
|---|---|---|---|
| a | navigations are network-only, or the offline fallback is returned for every route | **Partly** | network-first **with no timeout**; on failure it serves the *cached HTML of that URL*, and only then falls back to cached `/`. There is no `offline.html` at all. |
| b | hashed JS/CSS chunks and fonts are not precached | **Real, and the main cause** | `hashed /assets/ entries: 0`; 90+ `ERR_FAILED`. |
| c | SSR HTML of a route cannot be reused for another route, and there is no generic shell | **Real** | `/index.html` → 404; no static shell file exists. But see §1.5 — a generic shell *is* possible. |
| d | startup code needs the network and treats offline as signed-out | **Real** | `use-auth.tsx` gates everything on `navigator.onLine`; if it says `true` while the network is dead, `getUser()` rejects → `safeRemove(CACHE_KEY)` + `signOut()` + `apply(null)`. |
| e | data caches are localStorage-only and partial; some screens read the network directly | **Real** | `src/lib/cache.ts` is memory + localStorage, no IndexedDB. `resources.ts` covers only 6 collections; notices, class updates, profile, shop images, CR data and admin lists are not prefetched. |
| f | maps iframe, 3D image, 2D plan, QR chunks, icons, avatars, shop images unavailable offline | **Mostly real** | `rpi-campus-3d.jpg` *is* precached. Fonts, 2D plan, QR scanner chunk, `og-image.png`, `sounds/notify.mp3` are not. Avatars/shop images are remote. Google Maps is an external iframe and cannot work offline by definition. |
| g | cache versioning leaves mixed old/new files | **Real** | `CACHE = "campus-path-v27"` deletes other caches on activate, but HTML is cached by URL while JS is content-hashed, so cached HTML points at JS filenames a new deploy has removed. There is no build-coherent precache manifest. |

### 1.5 A single generic shell boots every route — proven

The most important unknown was whether one cached HTML document can boot *any* route. It can.
A test server answered **every** navigation with the single verbatim SSR HTML of `/`, serving
hashed assets from disk:

| route | rendered | body | console errors |
|---|---|---|---|
| `/` | yes | 3083 ch landing | 0 |
| `/updates` | yes | "Class Updates / ক্লাস আপডেট" | 0 |
| `/teachers` | yes | "130 teachers · 9 departments" | 0 |
| `/student` | yes | sign-in screen (signed out) | 0 |
| `/shop` | yes | "CAMPUS SHOP …" | 0 (four 401s from Supabase, expected signed-out) |
| `/right-now` | yes | "RIGHT NOW ON CAMPUS …" | 0 |
| `/settings` | blank | 0 ch | 0 — blank online too, see §1.7 |
| `/cr` | yes | sign-in screen | 1 × React #418, see §1.7 |

This works because `hydrate()` in
`node_modules/@tanstack/router-core/dist/esm/load-client.js` compares the dehydrated match ids
against the client candidates and, on mismatch, sets `pendingBoundary` and falls back to a
client-side load. The client router then resolves the real URL itself.

**The shell carries no user data.** Nothing in `src/` reads a cookie or an auth token during SSR
(verified by grep for `cookie`, `headers()`, `createServerFn`); the inline payload is the build
manifest plus the splash body. One shell is therefore safe to share between users on the same
phone — but see §4 for the sign-out rule.

A variant with the dehydrated matches emptied and the body stripped also boots every route, but
throws React #418 on **every** route because the client renders into an empty body. **Decision:
serve the verbatim SSR HTML of `/` as the shell. Do not strip it.**

### 1.6 Size budget

- `.vercel/output/static/assets`: 158 files, **2.2 MB on disk, 0.54 MB gzipped**.
- Everything else in `static/`: fonts 146 KB, `rpi-campus-3d.jpg`, 6 icons, `og-image.png`,
  `sounds/notify.mp3` — 3.0 MB total including assets.

Precaching all of it is well under 1 MB over the wire, which is acceptable for Bangladesh mobile
data. Nothing needs to be lazy.

### 1.7 Two pre-existing bugs found, out of scope

- **`/settings` is blank online too.** It is a layout route with no index child. Not
  offline-related; no redesign was requested, so it is reported and left alone. It cannot be an
  offline acceptance route.
- **`/cr` throws React #418 once.** `CrPage` renders `<>{user ? <CrPanel/> : <Navigate to="/auth"/>}</>`;
  the SSR pass renders the `<Navigate>` and the client resolves a different tree on the first
  commit. Pre-existing hydration mismatch, reported, not fixed here.

### 1.8 There is no `/routine` route

`grep -c routine src/routeTree.gen.ts` → `0`; `/routine` returns 404 online. The Routine screen is
a sheet inside Home (`RoutineSheetBody`). The real routes are `/`, `/auth`, `/setup`, `/student`,
`/teachers`, `/cr`, `/updates`, `/settings`, `/settings/about`, `/right-now`, `/shop`,
`/shop/new`, `/shop/my`, `/shop/wishlist`, `/shop/requests`, `/shop/inbox`, `/privacy`,
`/terms`, `/reset-password`, `/api/notices`.

---

## 2. Design

### 2.1 App shell and assets

**Precache manifest (build-generated).** A build step walks `.vercel/output/static` and writes
`static/precache-manifest.json`: every `/assets/*` file, both fonts, the icons, the brand SVGs,
`rpi-campus-3d.jpg`, `og-image.png`, `sounds/notify.mp3`, `manifest.webmanifest`, and the shell
entry `/`. The service worker reads it at install. No runtime dependency is added — the generator
is a plain Node script, and the service worker stays hand-written.

**Versioned per build.** The cache name embeds a build id (`campus-path-v<N>-<buildId>`). Install
writes into the *new* cache only; the previous cache is untouched until the new one is complete,
so there is never a half-updated state. Activate deletes every cache that is not the current one.

**Navigation.** network-first with a **3 s timeout**, then the cached HTML for that exact URL,
then the generic shell. Never cache a redirect, an error, or any non-200 response.

**The shell.** The verbatim SSR HTML of `/`, fetched once at install and stored under a reserved
key (`/__shell`). It contains the build manifest and the splash body and nothing personal.

**Never-loaded-on-this-device case.** If a navigation arrives and there is no shell and no cached
HTML — the app was never opened with internet here — the service worker returns a small
self-contained page that says, bilingually, *"Open Campus Path once with internet to use it
offline."* This replaces the meaningless "Campus Path" splash.

**Static assets** are cache-first. **Runtime fonts and images** are stale-while-revalidate with a
size cap.

**Update flow.** A new worker installs in the background and waits. The page shows a
non-blocking toast — *"Update available / আপডেট এসেছে, রিফ্রেশ করুন"* — and activates on tap or
on next launch. A failed dynamic import (a chunk the new build renamed) triggers **one** reload
into the new version, guarded by a session flag so it can never loop.

### 2.2 Session and routing offline

Boot reads the cached session from storage and **never** signs out because the network is
unavailable. A token refresh that fails while offline keeps the session; the refresh is retried
when connectivity returns. Route guards treat "offline with a cached session" as signed in. No
redirect loops. Signed out **and** offline shows the sign-in screen with an honest
*"Internet needed to sign in the first time"* message.

The current `navigator.onLine` gate is replaced by a real reachability probe: `navigator.onLine`
is consulted for the cheap fast path, but the authoritative signal is a lightweight same-origin
request with a short timeout, because `navigator.onLine` reports `true` on a captive portal or a
Wi-Fi network with no backhaul.

Route loaders and data hooks are cache-first and update in the background. A network failure
never throws into the error boundary when cached data exists.

### 2.3 Data

After sign-in and on every online foreground, prefetch everything a student needs into an offline
store:

- own class profile
- **all** routines in the app
- rooms, buildings, floor plans, checkpoints, QR data
- teachers directory
- class updates for the own class, respecting expiry
- notices
- institute data
- shop first page of products **with thumbnails** (and My Shop data for sellers)
- account, profile, settings
- CR assigned class data for CRs
- admin lists for admins (read-only)

**Storage.** IndexedDB via a small hand-written wrapper (no new dependency) when a payload is
larger than about 2 MB or growing; localStorage only for tiny values. `navigator.storage.persist()`
is requested when available. `QuotaExceededError` is caught and degrades to memory-only without
breaking the app.

**Status.** An unobtrusive "Offline ready ✓ / Last synced 12:10 PM" status reuses the existing
sync dot, with a clear offline indicator when disconnected and a manual "Sync now" while online.
Data age is shown where it matters.

**Expiry stays correct offline.** Class updates, countdowns and "now"/"next" use the device clock
converted to Asia/Dhaka (UTC+6) through an injectable `now`, so nothing time-dependent is
rendered during SSR (React #418).

### 2.4 Features offline

**Must work fully offline:** Home (status card, tiles, countdown), Routine (all days, other
semesters), Journey and walking route steps, Places From/To route result, QR scan (camera, image,
typed code) with building details, Campus map using the **offline** plans (2D plan and 3D image),
Teachers search and detail, Class updates and Notices, Account and settings (view), Shop browse of
cached listings with cached images, Live-on-campus, and the local reminder scheduling that already
exists.

**Needs the network**, with a clear bilingual message and no crash: Google Maps tab (show the
offline plan instead), Campus AI chat (input disabled, "AI needs internet"), sign in / sign up,
uploading photos, Shop write actions (listing, status change, delete, requests), CR posting and
editing, admin edits, profile edit and avatar upload, account deletion.

**Outbox (small and safe).** Only low-risk writes are queued, in IndexedDB: feedback, settings
changes, mark-updates-as-seen. They are sent when connectivity returns, with retry and backoff and
no duplicates. Everything else stays online-only to avoid conflicts. Queued state is visible in
the UI.

**Transitions.** `online`/`offline` events are listened to *and* verified with a lightweight
request. When the connection returns, sync runs in the background, screens update without a
reload, and the outbox flushes.

### 2.5 Privacy

Nothing personal is cached in a way another user of the same phone could see. Sign-out clears
**all** personal caches: the auth cache, every data cache, the outbox, the SW data caches, and the
Supabase session storage. The precached shell and assets contain no personal data and survive.

### 2.6 Honesty in the product

Every place that claims offline support — landing page, FAQ, README, abstract copy, About — is
checked against what actually works and corrected. The changes are listed in the final report.

---

## 3. Implementation order

Small commits, in this order:

1. **Shell and caching** — precache-manifest generator, rewritten service worker, update toast,
   chunk-error recovery. Bump the service-worker version.
2. **Session** — cached-session boot that never signs out offline; reachability probe; guards.
3. **Data prefetch** — IndexedDB wrapper, prefetch on sign-in and online foreground, offline-ready
   status, data age.
4. **Outbox** — queue, retry, dedupe, flush, queued state in the UI.
5. **UI states** — offline indicators, bilingual network-needed messages, AI and Maps offline
   states, copy corrections.

The existing `createResource` API is kept; only its storage backend gains an IndexedDB tier.

---

## 4. Test plan

**Unit:** precache manifest generation; SW fetch-strategy decisions (navigation, asset, API,
redirects and errors never cached, timeout fallback); cache cleanup on activate; session boot
offline (cached session kept, refresh failure tolerated, guards); outbox (queue, retry, dedupe,
flush order); storage wrapper and quota handling; sign-out clears personal caches.

**E2E (Playwright, real service worker):**

1. First visit offline → the honest "open once with internet" message.
2. Online warm-up as a `zz-test-` student (CST 4th semester), wait for "Offline ready", go offline,
   **hard reload** at `/`, `/updates`, `/teachers`, `/shop`, `/student`, and a building QR typed
   code — every one opens the real app: no blank screen, no redirect loop, no error boundary, no
   uncaught console errors.
3. Offline walkthrough: Home status card and countdown tick, Routine day tabs per semester, Places
   route steps, QR building details, Teachers search, Updates list, Shop cached listings, Account
   view.
4. Offline actions that need the network show the friendly message; feedback goes to the outbox and
   syncs after `setOffline(false)`.
5. The AI tab shows its offline state.
6. Deploy-update: install version A, build version B, confirm the update toast and that offline
   still works after the switch, with no chunk errors.
7. Sign-out clears caches, and a different user on the same browser sees nothing of the first.
8. Flaky network (throttled / slow 3G, intermittent offline) never leaves a blank page.
9. Both a browser tab and standalone (installed) mode, with CDP display-mode emulation where
   possible.

**Lighthouse (mobile):** PWA/offline check passes; report Performance, Accessibility, Best
Practices and SEO.

**Gates:** `npx tsc --noEmit`, `npm run lint` (report only new errors), `npm test`, `npm run build`.

**Cleanup:** all test data uses `zz-test-` users on a test institute and is deleted at the end,
with proof.

---

## 5. Limits to state honestly

- Google Maps is a third-party iframe and will never work offline. The offline plan is shown
  instead.
- Campus AI is a server function and needs the network.
- Sign-in, sign-up and every write that is not in the outbox need the network.
- Shop and avatar images are cached only for what has been seen; a listing whose thumbnail was
  never fetched shows a placeholder offline.
- The first visit on a device must be online. There is no way to install the app from nothing.
