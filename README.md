# Campus Path (ক্যাম্পাস পাথ)

![Campus Path](public/brand/campus-path-logo-light.svg)

**Find your way on campus** / ক্যাম্পাসে নিজের পথ খুঁজে নিন

An offline-first campus navigator for polytechnic students in Bangladesh. It answers the three
questions a student actually has between classes — _where am I now_, _where is my next room_, and
_when do I have to leave_ — and it keeps answering them when the network does not.

**Live app** — <https://campus-path-chi.vercel.app>
**Pilot** — Rajshahi Govt. Polytechnic Institute, 20–30 students
**License** — [Apache-2.0](LICENSE), © 2026 Campus Path contributors

---

## Table of contents

- [Objectives](#objectives)
- [Core workflow](#core-workflow)
- [Feature reference](#feature-reference)
- [Design principles](#design-principles)
- [Architecture](#architecture)
- [Data model and scale](#data-model-and-scale)
- [Roles and permissions](#roles-and-permissions)
- [Offline behaviour](#offline-behaviour)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Edge Functions](#edge-functions)
- [Deployment](#deployment)
- [Verification and quality gates](#verification-and-quality-gates)
- [Repository layout](#repository-layout)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)

---

## Objectives

Campus Path exists to remove a specific, repeated kind of friction: a polytechnic student standing
somewhere on campus, phone in hand, not knowing which building a room number is in or how long the
walk will take.

The product is built around five commitments.

1. **The next class is the product.** Not a map, not a directory — the next class. Everything else
   is reference material that supports it.
2. **Work without a network, and without GPS.** A campus is small enough to model as distances
   between known points. Indoor positioning is not required, and a dead connection is not a dead
   screen.
3. **Be honest about state.** Empty, loading, offline and error states are first-class and
   bilingual. A blank rectangle is a defect.
4. **Be bilingual by construction.** Every user-facing string exists in English and Bangla from the
   start. The document declares `lang="bn"`, and a first-time visitor whose browser is not Bangla
   gets English — neither language is a translation pass over the other.
5. **Never be the reason a student misses class.** A reminder that arrives too late is worse than no
   reminder, so leave-by times are computed from real walking distances, not guessed.

Non-goals, deliberately: turn-by-turn outdoor navigation, real-time location tracking, and social
features. Campus Path does not ask for a student's location and does not store it.

---

## Core workflow

This is the spine of the product. Everything in the codebase either feeds it or is reference
material beside it.

```mermaid
flowchart TD
  A["Sign in<br/>/auth · email or Google"] --> B["Class profile<br/>institute · department · semester · shift"]
  B --> C["Routine match<br/>matchRoutine()"]
  C --> D["Next Class Journey<br/>nextClassJourney()"]
  D --> E["Current block · next block<br/>walking time · leave-at · countdown"]
  E --> F["Walking route<br/>buildRoute() step list"]
  E --> G["Push reminders<br/>leave_now · class_ends_soon · class_starting_soon"]
  B --> H["Class updates<br/>CR posts for your class"]
  B --> I["Rooms &amp; QR<br/>search · building · floor plan"]
  B --> J["Campus AI<br/>8 tools over your own scope"]
  H --> D
  I --> D
  J --> D
```

### 1. Sign in — `/auth`

Email + password (sign up, sign in, forgot password) or Google OAuth via
`@lovable.dev/cloud-auth-js`. The session is cached locally so the app still opens offline; a
cached session whose JWT has expired is detected with `getUser()` and signed out rather than
looping on an RLS-hidden profile (`src/hooks/use-auth.tsx`).

### 2. Class profile — `/student` → Class info

Four fields: **institute**, **department**, **semester**, **shift**. That is the entire
configuration surface — there is no group field, because the eight seeded routines do not use one.

The profile is written to `localStorage` immediately and to `student_profiles` in the background.

### 3. Routine match

`matchRoutine()` (`src/lib/student.ts:65`) resolves a profile to exactly one routine:

```ts
if (profile.instituteId !== "rpi" || !isCst(profile.department)) return null;
return (
  routines.find((r) => r.semester === profile.semester && r.shift === parseShift(profile.shift)) ??
  null
);
```

A profile outside Rajshahi CST gets `null` — no journey, and the UI says so rather than inventing
one.

### 4. Next Class Journey

`nextClassJourney(profile, now, buildings)` (`src/lib/student.ts:115`) is the core computation.
It is a pure function over an injected clock:

| Output           | How it is derived                                                               |
| ---------------- | ------------------------------------------------------------------------------- |
| `current`        | the block where `startMinute ≤ now ≤ endMinute` today                           |
| `next`           | the next block today; otherwise the first block of the next class day           |
| `walkingMinutes` | `max(2, round(metres / 12))`, metres = the destination building's gate distance |
| `leaveAt`        | `next.startMinute − walkingMinutes`, formatted `HH:MM`                          |
| `sameRoom`       | current and next block share a room → walking time is 0, leave-at is start time |

Three details that matter:

- **Time is always Asia/Dhaka (UTC+6).** `dhakaNow()` formats through
  `Intl.DateTimeFormat({ timeZone: "Asia/Dhaka" })`, so a device in another timezone still sees
  the campus clock. Every date decision in the app routes through `src/lib/dhaka-clock.ts`.
- **The class week is Sunday–Thursday.** Friday and Saturday are skipped when rolling forward to
  the next class day.
- **A merged block is one class.** A P1–P3 block starts at period 1's start and ends at period 3's
  end; it is never split into three.

`JourneyPanel` (`src/components/shell/JourneyPanel.tsx`) renders the result: a numbered walking
route on the left, a sticky summary with subject, teacher, room, leave-at and a live countdown on
the right. The countdown ticks every second and is only rendered after mount, so server and first
client render match.

### 5. Walking route

`buildRoute(start, location, buildings)` (`src/lib/campus-data.ts:1214`) turns a start point and a
destination into a `NavRoute` of typed steps — `walk`, `enter`, `stairs`, `turn`, `arrive` — each
with English and Bangla titles.

Step count and duration come from:

```ts
estimateSteps(meters, floor, door) = max(
  10,
  round(((meters + 6 + door * 7) * 1.35 + floor * 18) / 5) * 5,
);
estimateMinutes(steps) = max(1, ceil(steps / 90));
```

Note the two models are intentionally different: the step list uses the detailed estimate above,
while **leave-at** uses the simpler gate-distance model (`metres / 12`). The leave-at figure is the
conservative one and is what reminders are scheduled from.

### 6. Class updates — `/updates`, `/cr`

A class representative posts an update for one class key (`institute:department:semester:shift`).
Seven types: class off, class test, exam, assignment, teacher notice, room change, general.

- **Expiry is computed in the database**, and the client mirrors it exactly in `expiryFor()`:
  with an event date, the update disappears at 23:59:59 Dhaka on that date; without one, 7 days
  after creation.
- **Expired rows are pruned on read and on write** by the cache resource, so an expired update can
  never reappear on an offline device.
- **A banner** appears on Home when something is scheduled today or tomorrow.
- **Saving never depends on notifying.** `saveThenNotify()` persists first; a push failure is
  logged and does not undo the post.

### 7. Push reminders

Three reminder kinds, computed in pure `supabase/functions/send-class-reminders/reminders.ts` and
shared with the unit tests:

| Kind                  | Fires when                            |
| --------------------- | ------------------------------------- |
| `class_ends_soon`     | `end − 5 min ≤ now ≤ end`             |
| `class_starting_soon` | `start − 5 min ≤ now ≤ start`         |
| `leave_now`           | `leaveAt − 1 min ≤ now ≤ leaveAt + 1` |

A pg_cron job (`campus-path-class-reminders`, `* * * * *`) calls the Edge Function every minute.
The function dedupes through `notification_log` and deletes subscriptions that return 404/410.

Without a VAPID key, reminders fall back to in-app timers (`scheduleJourneyReminders`) that only
fire while the app is open. On iOS, Web Push requires the PWA to be added to the Home Screen first —
the UI says so rather than failing silently.

### 8. Campus AI

An assistant dialog over the student's own scope, served by the `campus-ai` Edge Function.

- **8 tools**: live classes, my routine, class updates, find teacher, find room/location, notices,
  shop search, my notifications.
- **Campus facts come only from tools.** If a tool returns nothing relevant, the reply is an exact
  constant string — never a guess. General-knowledge questions are answered normally and labelled
  as such via a trailing `MODE:campus|general|mixed`.
- **The model never computes a date.** `date-intent.ts` resolves Bangla/Banglish date words
  server-side, and the prompt is given a resolved `CURRENT TIME` block. Bangla cues are matched
  with Unicode-aware boundaries so `আজান` is not read as `আজ`.
- **Identity is enforced server-side, not just in the prompt.** A reply claiming a third-party
  identity is replaced with the app's own introduction.
- **Provider failover** with per-status cooldowns (429 → 8 s, 5xx → 30 s, other → 300 s) persisted
  in `ai_provider_state`.
- **Budgets**: 30 questions/day per student, 1000 input characters, 700 output tokens for campus
  answers, 1000 for general. Client timeout 35 s against a server budget of 18 s per provider.
- **Feedback**: thumbs up/down and report write to a dedicated `ai_feedback` table, keyed
  `unique (user_id, answer_id)` so tapping a thumb five times is one vote.

---

## Feature reference

| Area               | What it does                                                                                               | Where                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Home**           | NOW card, journey, today's timeline, class updates, live campus list, quick actions                        | `src/components/shell/HomeDashboard.tsx`      |
| **Right now**      | Every class running on campus at this minute, plus the next four                                           | `/right-now`                                  |
| **Routine**        | Full week grid with live "ends in" countdown and progress bar                                              | `src/components/sohoj/RoutineView.tsx`        |
| **Teachers**       | 130-entry faculty directory, department-grouped, searchable, with per-teacher schedule                     | `/teachers`                                   |
| **Rooms**          | Search by name, Bangla name, department, building or keyword; building view; floor plan                    | `src/lib/campus-data.ts`, `FloorPlan.tsx`     |
| **QR**             | Scan or type a `SOHOJ1\|…` payload; also accepts a shared `?qr=` link. Admin QR generator                  | `src/lib/qr.ts`, `QrScannerDialog.tsx`        |
| **Campus map**     | Drawn map, live Google Map and satellite view; 5 roads, 9 features, 13 site-plan hotspots                  | `CampusMap.tsx`, `RealCampusMap.tsx`          |
| **Class updates**  | CR posting with validation, expiry, urgent flag and banner                                                 | `/cr`, `/updates`                             |
| **Notices**        | Scraped from the institute site through an SSRF-guarded server proxy, plus manual entries                  | `server/api/notices.get.ts`                   |
| **Campus Shop**    | Listings, wishlist, purchase requests, seller inbox, reports, moderation                                   | `/shop/*`                                     |
| **Campus AI**      | Tool-backed assistant with votes, reports and deep links                                                   | `AskCampusAi.tsx`                             |
| **Account Center** | Bilingual profile, class, notification, appearance and about screens                                       | `/student`, `/settings/*`                     |
| **Admin panel**    | 12 tabs: rooms, buildings, teachers, teacher accounts, CRs, QR, notices, feedback, AI, stats, admins, shop | `AdminPanel.tsx`                              |
| **Feedback**       | One global dialog, prefillable from any card or error boundary                                             | `FeedbackDialog.tsx`                          |
| **PWA**            | Installable, full precache manifest, generic offline app shell, self-hosted fonts, no third-party requests on load | `public/sw.js`, `public/manifest.webmanifest`, `scripts/generate-precache-manifest.mjs` |

---

## Design principles

From `docs/design/DESIGN.md` §1. These are the contract the UI is held to.

1. **Calm, not busy.** One primary idea per screen. Chrome recedes; content leads.
2. **The next class is the protagonist.** It gets the largest type and the strongest hierarchy.
3. **Honest about state.** Empty, loading, offline and error states are first-class, in both
   languages, and never a blank rectangle.
4. **Bilingual by construction.** Bangla gets its own line height and size scale. English is the
   support line, not a lesser translation.
5. **Dense but calm.** Density comes from layout and alignment, not from more colour or borders.
6. **Familiar, not novel.** Standard controls with standard behaviour. Innovation is allowed in
   layout, not in interaction cost.
7. **One system, everywhere.** Same tokens, radius, type scale and focus ring on every screen.
8. **Fast on a mid-range phone.** No heavy animation library, no layout shift, images sized,
   below-the-fold content lazy.

The token set is verified: **0 WCAG AA contrast failures** in both light and dark themes
(`node scripts/design-contrast.mjs`).

---

## Architecture

```
Browser (React 19 · TanStack Router · Tailwind 4)
  │
  ├─ Pure logic        src/lib/*.ts          no UI, no network — fully unit-tested
  ├─ Repos             src/lib/repo/*.ts     row ↔ model mapping over one Supabase client
  ├─ SWR cache         src/lib/cache.ts      memory → localStorage → code seed
  ├─ Resources         src/lib/resources.ts  six cache resources, refreshed on mount
  │
  ▼
Supabase
  ├─ Postgres + RLS    31 tables, RLS on every one
  ├─ pg_cron           class reminders every minute · notice sync every 10 min
  └─ Edge Functions    campus-ai · send-class-reminders · sync-notices · create-teacher-account
```

### Layers

| Layer           | Where                                                                                                                                 | Why                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Pure logic      | `src/lib/campus-data.ts`, `routine.ts`, `student.ts`, `teachers.ts`, `class-updates.ts`, `shop.ts`, `notices.ts`, `stats.ts`, `qr.ts` | No UI and no network, so every rule is unit-testable.                                                                                    |
| Supabase repos  | `src/lib/repo/*` (17 modules over a loose `SupabaseClient` from `client.ts`)                                                          | Generated types only know `profiles`; repos own row↔model mapping.                                                                       |
| Offline cache   | `src/lib/cache.ts`, `src/lib/resources.ts`                                                                                            | Last-known data renders instantly; Supabase revalidates in the background; offline stays usable.                                         |
| Auth and roles  | `src/hooks/use-auth.tsx`, `use-admin-role.ts`, `use-cr-role.ts`, `src/lib/admin.ts`                                                   | Admin membership lives in `institute_admins`. **RLS is the real enforcement** — these hooks only drive the UI.                           |
| UI              | `src/components/sohoj/*`, `src/components/shell/*`, `src/components/ui/*`, `src/routes/*`                                             | shadcn primitives plus the app shell.                                                                                                    |
| Server routes   | `server/api/notices.get.ts`                                                                                                           | The institute site sends no CORS headers and an incomplete certificate chain, so notices are fetched server-side behind a URL allowlist. |
| Global feedback | `FeedbackHost` in `__root.tsx` + `openFeedback()`                                                                                     | Any card or error boundary can prefill and open one dialog.                                                                              |
| Push            | `src/lib/notify.ts`, `src/lib/repo/push.ts`, `public/sw.js`                                                                           | Web Push when VAPID is configured, local timers otherwise.                                                                               |

### Routing

TanStack Start with **file-based routing**. 23 route files — 22 routes plus the root layout
`src/routes/__root.tsx` — produce **21 distinct URL paths**, because `shop.tsx` is the layout and
`shop.index.tsx` its index, both serving `/shop`. `src/routeTree.gen.ts` is generated — never edit
it by hand. See `src/routes/README.md` for the conventions.

One navigation model serves every breakpoint (`src/lib/navigation.ts`): a 4-item bottom bar on a
phone, a rail on a tablet, a sidebar on desktop. A destination is in the same place at every size.

### Writes are optimistic

Local cache and resource update first, then the Supabase call. A failure is swallowed so an offline
device never shows a blank screen. A React error boundary plus the TanStack root error component
guarantee a friendly bilingual message with a **Report this** button — and `src/server.ts` catches
the h3-swallowed SSR 500 that a plain try/catch would miss.

---

## Data model and scale

### Database

46 migrations, applied in order. Live project state:

| Object                  | Count |
| ----------------------- | ----- |
| Public tables           | 31    |
| Tables with RLS enabled | 31    |
| RLS policies            | 69    |
| Public functions        | 51    |
| Triggers                | 30    |
| Active cron jobs        | 2     |

Tables: `admin_audit_log`, `ai_feedback`, `ai_global_usage`, `ai_provider_state`, `ai_request_log`,
`ai_usage`, `buildings`, `class_representatives`, `class_updates`, `feedback`, `institute_admins`,
`institutes`, `notice_sources`, `notices`, `notification_log`, `notifications`, `profiles`,
`purchase_requests`, `push_subscriptions`, `rooms`, `routines`, `shop_bans`, `shop_products`,
`shop_profiles`, `shop_reports`, `shop_wishlist`, `student_profiles`, `teacher_profiles`,
`teachers`, `usage_events`, `user_settings`.

### Campus data

| Dataset                                | Size                | Notes                                                              |
| -------------------------------------- | ------------------- | ------------------------------------------------------------------ |
| Institutes in the picker               | 64                  | 49 government + 12 private seeds, plus the 3 detailed entries      |
| Institutes with real location data     | **3**               | RPI 13 buildings / 8 locations / drawn map · DPI 2 / 4 · BPI 2 / 3 |
| Catalog institutes with zero locations | **61**              | Generic academic + admin building placeholders only                |
| Routines                               | 8                   | Semesters 1, 3, 4, 6 × shifts 1 and 2 — RPI CST, 2026              |
| Teachers                               | 130                 | RPI faculty, scraped from the official directory                   |
| RPI rooms derivable from room codes    | 76                  | `allCampusRooms("rpi")` — full ranges, not only routine rooms      |
| RPI map                                | 5 roads, 9 features | Plus a 13-hotspot site plan in `RealCampusMap`                     |
| Translation keys                       | 141 per language    | English and Bangla, complete                                       |
| Start points                           | 4                   | Main Gate, Shaheed Minar, Academic Ground, Academic Entrance (QR)  |

### Periods

| Shift | Periods    | Span          |
| ----- | ---------- | ------------- |
| 1st   | 7 × 45 min | 08:00 – 13:15 |
| 2nd   | 7 × 45 min | 13:30 – 18:45 |

Class week: **Sunday – Thursday**. Friday and Saturday have no classes.

### Room codes

A 4-digit room code encodes its own location: `1305` → building 1, floor 3, room 05.
`buildingIdForRoom()` maps the prefix to a building — `4*` civil, `5*` electrical, `13*` computer,
the 2101–2107 / 2201–2206 / 2301–2306 ranges non-departmental, everything else academic.

---

## Roles and permissions

| Role                     | Scope                                                                | How it is enforced                                                                               |
| ------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Student**              | Own profile, own class updates, own shop listings                    | RLS on `user_id`                                                                                 |
| **Class representative** | Post and edit updates for one class key                              | `class_representatives`, max 2 per class, RLS                                                    |
| **Institute admin**      | Manage one institute's rooms, buildings, teachers, notices, feedback | `institute_admins`, max 2 per institute, `enforce_sub_admin_limit` under `pg_advisory_xact_lock` |
| **Super admin**          | Everything, plus CRs, admin accounts and shop moderation             | Single account, `role = 'super_admin'`                                                           |

**Client route guards are UI-only.** Only `/cr`, `/shop/my`, `/shop/new` and `/student` redirect an
unauthenticated visitor to `/auth`. Every other screen renders for a guest — RLS is what actually
prevents the data from being read or written. Do not treat a missing redirect as a missing
permission check, and do not treat a present redirect as a security control.

Three admin tabs are super-admin only: **CRs**, **Admins**, **Shop**.

---

## Offline behaviour

Campus Path is offline-first: after one online visit the installed app opens and works with the
network off. The full design and the measured root causes are in [`docs/offline.md`](docs/offline.md).

1. **Service worker** (`public/sw.js`) installs from a build-generated
   `precache-manifest.json` — every hashed JS/CSS chunk, both fonts, the icons, the campus
   images and the web manifest — into a cache named after the build version
   (`campus-path-v28-<build>`). The previous version's cache is kept until the new one is
   complete and removed on activate. Bump `STRATEGY_VERSION` when the strategy itself changes.
2. **Navigations** are network-first with a 3 s timeout, then the cached HTML for that URL, then a
   generic app shell stored at `/__shell`. The shell is the SSR HTML of `/`; one copy boots any
   route, because the client router re-resolves the URL when the dehydrated match does not line
   up. A device that has never loaded the app gets a self-contained page saying so, in both
   languages, instead of a splash that can never hydrate.
3. **Stale-while-revalidate resources** (`createResource`): memory → `localStorage` →
   IndexedDB → code seed. Values over 2 MB move to IndexedDB; the `localStorage` format is
   unchanged so existing installs keep their cache. A failed fetch keeps the last-known cache.
4. **Code seeds are the final fallback.** Eight routines and 130 teachers ship in the bundle, so a
   first-run offline device still has a routine and a directory.
5. **Reachability is probed, not assumed.** `navigator.onLine` lies inside WebViews and captive
   portals, so `probeReachable()` issues a real 3.5 s request and retries once before showing the
   offline banner.
6. **The session is never dropped because the network is gone.** Boot reads the cached session
   from storage and verifies it only when the server actually answers; a request that never
   reached the server keeps the session. A server rejection still signs out. Sign-out clears
   every personal key, the IndexedDB store and the service worker's runtime image cache.
7. **Storage never kills a render.** `safeGet` / `safeSet` / `safeRemove` swallow the exceptions that
   embedded and private browsers throw.
8. **Fonts are self-hosted** — Inter (latin, 37 KB) and Noto Sans Bengali (105 KB), both variable
   and preloaded. A page load makes no third-party request. The only external embed in the app is
   the optional Google Map iframe on the campus map screen, and it is lazy and off by default — the
   drawn site plan is the default view. Offline, the Google Map and Satellite tabs are replaced by
   the campus plan and say so.

### What needs a connection

Signing in, Campus AI, the Google Map tab, photo uploads, and every write that is not feedback or a
settings change (shop listings, requests, CR posts, admin edits, profile edits, account deletion).
Offline these show a bilingual message instead of failing silently. Feedback and settings changes
made offline are queued and sent when the connection returns.

---

## Tech stack

| Layer         | Choice                                                             |
| ------------- | ------------------------------------------------------------------ |
| Framework     | TanStack Start 1.168.60 (Nitro, Vercel preset)                     |
| Routing       | TanStack Router 1.170.41, file-based                               |
| UI            | React 19.2.0, Tailwind CSS 4.2.1, shadcn/ui on Radix, lucide-react |
| Data          | TanStack Query 5, Supabase JS 2.119                                |
| Validation    | Zod 3, react-hook-form 7                                           |
| QR            | `qrcode` (generate), `jsqr` (scan)                                 |
| Charts        | Recharts 2                                                         |
| Build         | Vite 8.1.5, TypeScript 5.8.3                                       |
| Test          | Vitest 4.1.10 (jsdom, globals, `@` → `./src`)                      |
| Lint          | ESLint 9 + typescript-eslint + Prettier 3                          |
| Browser tests | playwright-core driving system Chrome                              |
| Hosting       | Vercel (production on `main`, previews on branches)                |
| Backend       | Supabase — Postgres, RLS, pg_cron, pg_net, Edge Functions (Deno)   |

---

## Getting started

```sh
npm i
cp .env.example .env     # then fill in your Supabase values
npm run dev              # local dev server
```

| Command                | What it does                                                          |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run dev`          | Vite dev server                                                       |
| `npm test`             | Vitest, single run                                                    |
| `npm run test:watch`   | Vitest, watch mode                                                    |
| `npx tsc --noEmit`     | Typecheck                                                             |
| `npm run lint`         | ESLint                                                                |
| `npm run format`       | Prettier write                                                        |
| `npm run build`        | Production build to `.vercel/output`                                  |
| `npm run preview`      | Preview the production build                                          |
| `npm run icons`        | Regenerate PWA icons, favicons and `og-image.png` from the brand SVGs |
| `npm run test:journey` | Browser journey test (Shop seller flow) against the live backend      |

Node and npm are assumed. `sharp` (used by `npm run icons`) needs a native build; it is a dev
dependency only.

---

## Environment variables

`.env` is local-only and gitignored. Copy the template and fill it in.

### Client — inlined into the public bundle

Every `VITE_`-prefixed variable ships to the browser. **Never put a service-role key here**: it
bypasses RLS entirely, so anyone who opens DevTools could read and write every table.

| Name                            | Required | Purpose                                                               |
| ------------------------------- | -------- | --------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | yes      | Supabase project URL                                                  |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | yes      | Publishable (anon) key. Safe to ship; RLS is the enforcement layer    |
| `VITE_VAPID_PUBLIC_KEY`         | no       | Web Push subscribe. Without it, reminders use the local-only fallback |
| `VITE_AI_ENABLED`               | no       | Set to `"false"` to hide Campus AI                                    |

### Edge Function secrets — server-side only

| Function                 | Variables                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `campus-ai`              | `AI_ENABLED`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_FALLBACK_MODEL`, `AI_FALLBACK_BASE_URL`, `AI_FALLBACK_API_KEY`, `AI_DAILY_LIMIT` (30), `AI_GLOBAL_DAILY_LIMIT` (0 = off), `AI_MAX_INPUT_CHARS` (1000), `AI_MAX_TOKENS_CAMPUS` (700), `AI_MAX_TOKENS_GENERAL` (1000), `AI_ALLOW_TEST_OVERRIDES`, `AI_ALLOW_FIXED_NOW`, `AI_FIXED_NOW`, `AI_FORCE_PROVIDER`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| `create-teacher-account` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CRON_DB_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)                                                                                                                                                                                                                                                                                                                       |
| `send-class-reminders`   | `SUPABASE_URL`, `CRON_SECRET`, `CRON_DB_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                                                                                                                                                                                                                                   |
| `sync-notices`           | `SUPABASE_URL`, `CRON_SECRET`, `CRON_DB_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                                                                                                                                                                                                                                   |

`campus-ai` is authenticated with the **user's own JWT** and has no `CRON_SECRET`. The two cron
functions authenticate with `CRON_SECRET` and read the database with a service-role key.

Generate VAPID keys with `npx web-push generate-vapid-keys`.

### Scripts only

`SUPABASE_PROJECT_ID` and `VITE_SUPABASE_PROJECT_ID` are read by `scripts/*.sql` and
`scripts/shop-journey.mjs`. Nothing under `src/` reads them.

---

## Database setup

Apply the 46 migrations in `supabase/migrations/` in filename order. They are additive and
idempotent (`create table if not exists`, `create or replace function`).

| Migration group           | What it adds                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `20261122*`               | Core campus schema, push subscriptions, pilot feedback and usage events                   |
| `20261123*`               | Profiles, reminder cron, notices, notice cron, teacher accounts                           |
| `20261124*`               | Class representatives                                                                     |
| `20261125*` – `20261128*` | Campus Shop: products, images, RLS fixes, seller profiles, requests, wishlist, categories |
| `20261126*`               | Admin roles, AI usage and global limits, provider state                                   |
| `20261129*`               | Class-update expiry (same-day, millisecond precision), shop title quality                 |
| `20261130*`               | Account Center and avatar storage                                                         |
| `20261216*`               | AI answer feedback                                                                        |

Seed the campus data once (idempotent upserts on stable ids):

```sh
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-supabase.ts
```

### Cron

Both jobs call their Edge Function with a bearer token read from a Supabase Vault secret named
`campus_path_cron_key`:

```sql
select vault.create_secret('<same value as CRON_SECRET>', 'campus_path_cron_key', 'Campus Path cron');
```

`pg_cron` and `pg_net` must be enabled. If the extensions are unavailable, call the function URL
externally on a schedule with the `Authorization: Bearer <CRON_SECRET>` header instead.

> **Migrations and the remote database must stay in step.** A migration pushed to the database but
> not committed leaves the branch disagreeing with `supabase_migrations.schema_migrations`, and the
> Supabase preview check then fails with _"Remote migration versions not found in local migrations
> directory"_ even though production is healthy. Commit `supabase/migrations/` in the same change
> that applies it. `AGENTS.md` has the diff command that verifies the two agree.

---

## Edge Functions

| Function                 | Auth          | Schedule         | What it does                                                                                                                                                       |
| ------------------------ | ------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `campus-ai`              | User JWT      | on demand        | Tool-calling assistant. Prompt surface in pure `prompt.ts`; dates resolved in `date-intent.ts`; provider failover in `provider.ts`; route allowlist in `shared.ts` |
| `send-class-reminders`   | `CRON_SECRET` | every minute     | Computes due reminders in pure `reminders.ts`, dedupes via `notification_log`, prunes dead subscriptions                                                           |
| `sync-notices`           | `CRON_SECRET` | every 10 min     | Reads active `notice_sources`, fetches through the app's own `/api/notices` proxy, stores and pushes approved notices                                              |
| `create-teacher-account` | Admin JWT     | on demand        | Verifies the caller is an admin for that institute, then creates the auth user with a one-time temporary password                                                  |
| `parse-routine`          | —             | **not deployed** | Routine-image OCR. Present in the repo; nothing in `src/` calls it and `VITE_ROUTINE_OCR_URL` is not read anywhere                                                 |

Deploy with the Supabase CLI or Lovable Cloud, then set the secrets listed above.

`src/lib/reminders.ts` re-exports the Edge Function's pure reminder logic into the client bundle, so
the same rules are covered by the unit tests that run in Node.

---

## Deployment

Vercel is connected to the repository.

- **A push to `main` runs a production build and deploys.** Pushes to other branches build previews
  only.
- There is no `vercel.json` and no `.vercel/project.json` in the repo, so Vercel's own environment
  variables cannot be inspected from the repository. The `Vercel` commit status on GitHub is the
  signal for whether a deploy succeeded.
- The build target is Nitro's `vercel` preset, with `scanDirs: ["server"]` so the `/api/notices`
  route is discovered. Output lands in `.vercel/output`.
- **Never add compression** (`compressPublicAssets`, `vite-plugin-compression`) and never set
  `content-encoding` in a server route: the edge already compresses, and the body would be encoded
  twice.

---

## Verification and quality gates

Current state of `main`:

| Gate       | Command            | Result                                                                                                                                                                                                     |
| ---------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests | `npm test`         | **509 passed / 46 files**, ~13 s                                                                                                                                                                           |
| Typecheck  | `npx tsc --noEmit` | **exit 0**                                                                                                                                                                                                 |
| Lint       | `npx eslint .`     | **12 `prettier/prettier` errors, 0 warnings** — pre-existing, all formatting, in `shop.$productId.tsx`, `shop.index.tsx`, `shop.my.tsx`, `student.tsx`, `updates.tsx`. `npm run lint -- --fix` clears them |
| Build      | `npm run build`    | succeeds                                                                                                                                                                                                   |
| Bundle     | —                  | 121 client JS files, **1488.5 KB raw / 456.6 KB gzip**; CSS 114.3 KB / 19.7 KB gzip                                                                                                                        |

Test coverage is concentrated where correctness is load-bearing: Dhaka time, routine resolution,
journey computation, reminder windows, QR encoding, cache pruning, class-update expiry, the chat
turn state machine, RLS-facing repos, and the AI prompt surface.

Additional checks:

- `node scripts/design-contrast.mjs` — token contrast; exits non-zero on a WCAG AA failure.
- `node scripts/font-metrics.mjs` — confirms the self-hosted fonts actually load and render.
- `npm run test:journey` — drives the real app in Chrome against the live backend through the Shop
  seller flow. Seeds its own `zz-test-` accounts on `example.test`, so they can never be confused
  with a real user.
- `scripts/ui-audit.mjs` — 19 screens × 7 viewports × light/dark, checking overflow, console errors,
  touch targets and content width.

---

## Repository layout

```
campus-path/
├── public/                  brand SVGs, icons, manifest, sw.js, self-hosted fonts
├── server/api/              Nitro server routes (notices proxy)
├── src/
│   ├── components/
│   │   ├── brand/           Logo — the single rendering point
│   │   ├── shell/           app shell: dashboard, journey panel, timeline, nav
│   │   ├── sohoj/           feature components
│   │   └── ui/              shadcn primitives
│   ├── data/                rpi-cst-routines.ts, rpi-teachers.json, teacher aliases
│   ├── hooks/               auth, roles, preferences, connectivity, class updates
│   ├── integrations/        Supabase client, auth attacher, cron auth
│   ├── lib/                 pure logic + repo/ (17 Supabase modules)
│   ├── routes/              file-based routes (23 files)
│   ├── test/                46 test files
│   ├── server.ts            SSR entry with error normalisation
│   └── start.ts             middleware: error page, CSRF, Supabase auth
├── supabase/
│   ├── functions/           5 Edge Functions + _shared/
│   ├── migrations/          46 migrations
│   └── config.toml
├── scripts/                 seed, icons, audits, browser journeys, SQL fixtures
├── docs/
│   ├── design/DESIGN.md     the design system contract
│   └── account-deletion-plan.md
├── AGENTS.md                project rules, Lovable constraints, deploy notes
├── PROJECT_STATUS.md        point-in-time audit (dated — see limitations)
└── LICENSE                  Apache-2.0
```

---

## Known limitations

Stated plainly, because a README that overstates the product is worse than one that does not.

**Data coverage**

- Only **3 of 64 institutes** in the picker carry real location data. The other 61 have generic
  academic and admin building placeholders and **zero** rooms. Selecting one gives a working app
  with nothing to find.
- Routines exist only for **Rajshahi CST** (semesters 1, 3, 4, 6, both shifts). Any other
  department or institute gets no journey — the UI says so rather than inventing one.
- `matchRoutine()` hard-codes `instituteId === "rpi"`.

**Security posture**

- Client route guards are UI-only. RLS is the enforcement layer, and RLS is enabled on all 31
  tables — but only 4 of the 22 routes redirect an unauthenticated visitor.
- Every `VITE_`-prefixed variable is public. A service-role key in a `VITE_` variable is a full
  database compromise, not a leak of one row.

**Not implemented**

- **Account deletion.** No deletion path exists in the app. `docs/account-deletion-plan.md` is the
  written plan, and the `deleteAccount` translation keys exist but are never rendered.
- **Routine import / OCR.** `supabase/functions/parse-routine` is in the repo but is not deployed,
  and nothing in `src/` calls it. `VITE_ROUTINE_OCR_URL` appears only in `.env.example`.
- **CI.** There is no `.github/` directory. Tests, typecheck, lint and build are run manually.

**Known rough edges**

- Lint reports 12 pre-existing Prettier errors (see the gate table).
- `/settings` is a bare layout with no index route; `/shop/inbox` has no inbound link in the UI.
- `src/components/sohoj/JourneyCard.tsx` is superseded by `JourneyPanel` and is no longer
  referenced.
- The Shop's `MAX_ACTIVE_LISTINGS` constant is declared and asserted in a test but is not enforced
  in application code.
- `PROJECT_STATUS.md` is a dated snapshot (audited 2026-11-28 against `main @ 34c6008`) and has
  drifted from current `main`. `docs/design/DESIGN.md` still carries a Phase A status line although
  Phases B and C have shipped. Treat both as history, not as current state.
- `AGENTS.md` says the service worker cache is v16; `public/sw.js` is **v18**.

**Open questions** (from `docs/design/DESIGN.md` §17, still unanswered): pricing, which institutes
to name as "coming", privacy and terms pages, landing theme, Campus AI prominence, the sixth
bottom-bar tab at 390 px, and whether the admin panel should become its own route.

---

## Contributing

1. Branch from `main`. Pushes to `main` deploy to production.
2. Run `npm test`, `npx tsc --noEmit`, `npm run lint` and `npm run build` before opening a PR.
3. Keep `supabase/migrations/` and the remote database in step — commit a migration in the same
   change that applies it.
4. Bump `const CACHE` in `public/sw.js` after any app-shell change.
5. Do not edit `src/routeTree.gen.ts`, `src/integrations/supabase/*`, or anything whose header says
   it is generated.
6. Never commit a service-role key, a `VITE_`-prefixed secret, or a `.env` file.

Project rules, Lovable constraints and deploy notes live in [`AGENTS.md`](AGENTS.md). The design
system contract is [`docs/design/DESIGN.md`](docs/design/DESIGN.md).

---

## License

[Apache License 2.0](LICENSE) — © 2026 Campus Path contributors.
