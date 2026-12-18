# Home — minimal redesign

**Status:** shipped on `home-minimal` (see "Verification" at the end).
**Scope:** the Home screen only. No other screen changes except wiring the
sheets and moving existing components into them.

## Problem

Home renders every feature inline. On a phone the stack is: a hero header with
the institute block and the synced badge, the NOW card, the journey panel with
the full walking route, today's routine strip, the class-updates card, the
live-campus list, the quick actions, "Where are you now?" with the start-point
dropdown and Scan QR, the Places/Routine/Notice/Map tabs, the search field,
the building and room lists, the ambassador CTA and a footer. It is long and
noisy, and the important state (what is running right now) competes with
everything else.

## Goal

One compact status card plus a grid of small tiles. Every feature stays
reachable in **one tap** from Home.

---

## Inventory of the current Home

`src/routes/index.tsx` renders `src/components/shell/HomeRoute.tsx` (lazily,
signed-in only). `HomeRoute` owns the data and renders `HomeDashboard`.

| # | Current section | Component | Hook / data source |
|---|---|---|---|
| 1 | Hero header: logo, greeting, "Campus Path", tagline | inline in `HomeRoute` | `greeting` from `new Date()` → Dhaka hour |
| 2 | "YOUR INSTITUTE" label + institute picker / static name | inline in `HomeRoute` | `INSTITUTES`, `useAdminRole()` |
| 3 | Synced badge ("Synced 12:10 PM" / "Offline · last cache") | inline in `HomeRoute` | `lastSynced` state, `navigator.onLine` |
| 4 | Download map spinner badge | inline in `HomeRoute` | `downloading` state |
| 5 | Class-updates alert banner ("আজ: …") | inline in `HomeRoute` | `useClassUpdates` → `summarizeForBanner` |
| 6 | NOW card (current class, countdown, progress bar, next class) | `src/components/shell/NowCard.tsx` | `useNow(1000)`, `routineCountdown` |
| 7 | Next Class Journey (leave-at, walking route steps, breadcrumb) | `src/components/shell/JourneyPanel.tsx` | `nextClassJourney`, `buildRoute` |
| 8 | Today's routine strip (horizontal scroll of class cards) | `src/components/shell/TodayTimeline.tsx` | `useNow(30_000)`, `blocksForDay` |
| 9 | Class updates card (3 latest + "See all") | inline in `HomeDashboard` | `useClassUpdates` → `updates`, `unreadCount` |
| 10 | Live on campus list | `src/components/shell/LiveCampusList.tsx` | `currentClasses(instituteRoutines, now)` |
| 11 | Quick actions (Scan QR / Campus Map / Shop) | `src/components/shell/QuickActions.tsx` | links |
| 12 | "Where are you now?" start-point dropdown + Scan QR button | inline in `HomeRoute` | `START_POINTS`, `buildings` |
| 13 | Places / Routine / Notice / Map tabs | inline in `HomeRoute` (`viewTabs`) | local `view` state |
| 14 | Places: search field + category filter pills | inline in `HomeRoute` | `query`, `filter`, `searchLocations` |
| 15 | Places: buildings grid → `BuildingView` → `NavigationView` | `BuildingView`, `NavigationView` | `locations`, `buildings` |
| 16 | Routine tab → `RoutineView` | `src/components/sohoj/RoutineView.tsx` | `routines` |
| 17 | Notice tab → `NoticeView` | `src/components/sohoj/NoticeView.tsx` | `useNotices(institute.id)` |
| 18 | Map tab → `CampusMapSplit` + `CampusMap` | `src/components/shell/CampusMapSplit.tsx` | `institute.map` |
| 19 | Install hint | `src/components/sohoj/Onboarding.tsx` | `useInstallPrompt` |
| 20 | Ambassador CTA + admin panel button | inline in `HomeRoute` | `useAdminRole()` |
| 21 | Footer line | inline in `HomeRoute` | — |
| 22 | Floating "Ask AI" button | `src/components/sohoj/AskCampusAi.tsx` | `OPEN_AI_EVENT` |
| 23 | QR scanner dialog | `src/components/sohoj/QrScannerDialog.tsx` (lazy) | `qrOpen` state |

**Bottom nav (must not be duplicated by tiles):** Home, AI, Shop, CR
(role-based), Profile, Admin (role-based).

**Decision on #22:** the floating "Ask AI" button on Home duplicates the AI
bottom-nav tab, so it is removed from Home. The AI tab opens the same drawer
(`OPEN_AI_EVENT`), so the feature stays reachable in one tap.

**Decision on #19, #20, #21:** `InstallHint` and the ambassador CTA are page
furniture, not destinations. `InstallHint` stays (it is a one-off PWA prompt
that hides itself once installed). The ambassador CTA and the footer are
removed — they are paragraphs, and the brief forbids paragraphs on Home.

---

## New Home

### Phone (below 640px)

```
┌────────────────────────────────┐
│ (◈) শুভ সকাল          [RGPIT] ● │ ← slim header
│     Good morning                │
├────────────────────────────────┤
│ ⚠ আজ: ক্লাস বাতিল — কম্পিউটার   │ ← alert strip, only when relevant
├────────────────────────────────┤
│ ╭────────────────────────────╮ │
│ │ এখন চলছে / Now              │ │
│ │ কম্পিউটার নেটওয়ার্ক         │ │
│ │ [Room 2302]  শেষ হতে ৬৪ মিনিট │ │
│ │ ▬▬▬▬▬▬▬▬░░░░░░░░░░░░░░░░░░░░ │ │
│ ╰────────────────────────────╯ │
├────────────────────────────────┤
│ ╭──────────╮ ╭──────────╮       │
│ │(◷) রুটিন │ │(◉) আপডেট │×2     │ │
│ │ ৩টি ক্লাস  │ │ 2 new     │       │
│ ╰──────────╯ ╰──────────╯       │
│ ╭──────────╮ ╭──────────╮       │
│ │(▣) স্ক্যান │ │(⬚) ম্যাপ  │       │
│ │ QR        │ │ ক্যাম্পাস │       │
│ ╰──────────╯ ╰──────────╯       │
│ ╭──────────╮ ╭──────────╮       │
│ │(👤) শিক্ষক│ │(◍) এখন    │ 3 live│
│ │ টিচার      │ │ ক্যাম্পাসে │       │
│ ╰──────────╯ ╰──────────╯       │
│ ╭──────────╮ ╭──────────╮       │
│ │(◈) নোটিশ │ │(⌖) জায়গা  │       │
│ │ 2 new     │ │ খুঁজুন      │       │
│ ╰──────────╯ ╰──────────╯       │
├────────────────────────────────┤
│  ⌂   ✦   ▣   ⊙   ☺             │ ← bottom nav (unchanged)
└────────────────────────────────┘
```

### Laptop and desktop (1024px and up)

```
┌────────┬──────────────────────────────────────────────────────────────┐
│        │ ▓ Top bar (shell)                                          │
│ Side   ├──────────────────────────────────────────────────────────────┤
│ bar    │  শুভ সকাল                                [RGPIT] ●          │
│        │  বুধবার ১৬ ডিসেম্বর                                             │
│        │                                                               │
│        │  ╭──────────────────────────────────────────────────────────╮ │
│        │  │ এখন চলছে / NOW                          8:00 AM – 8:45 AM │ │
│        │  │ Environmental Studies                 ধাপে ধাপে দেখুন ›   │ │
│        │  │ [Room 2302] [শেষ হতে ১৫ মিনিট বাকি]                        │ │
│        │  │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬░░░░░░░░░░                          │ │
│        │  ╰──────────────────────────────────────────────────────────╯ │
│        │                                                               │
│        │  ╭────────╮╭────────╮╭────────╮╭────────╮                   │
│        │  │ রুটিন  ││ আপডেট ││ স্ক্যান ││  ম্যাপ   │                   │
│        │  ╰────────╯╰────────╯╰────────╯╰────────╯                   │
│        │  ╭────────╮╭────────╮╭────────╮╭────────╮                   │
│        │  │ শিক্ষক ││ এখন    ││ নোটিশ ││ জায়গা  │                   │
│        │  ╰────────╯╰────────╯╰────────╯╰────────╯                   │
└────────┴──────────────────────────────────────────────────────────────┘
```

**As built.** The card and the tiles are stacked at every breakpoint — one
column, card above, grid below. The side-by-side arrangement (`0.85fr /
1.4fr`) that preceded it gave the tile grid half the column, which at a
desktop width left each tile about 120px wide: the Bangla labels wrapped one
word per line and the grid read as noise rather than as navigation.

The frame is also gone from a laptop up. Below 1024px Home still sits in its
rounded card on the page background, which is what a tablet has room for;
above it the shell already supplies the background and the sidebar, so a
second card inside only added a border, a shadow and a strip of empty space
below the fold. The content column now uses the shell's own container
(`.home-column` in `styles.css`): it stops growing at 1280px — 1440px on a
wide screen — so Home lines up with every other signed-in screen.

At desktop the tiles drop their shadow, their 24px radius and their tinted
icon squares, and the badge is not repeated when the live line already
carries the number. Eight shadowed cards in four colours competed with the
status card, which is the one thing on the page that should stand out.

The Home content wrapper adds no bottom padding of its own. The shell's
`<main>` already reserves `5.5rem` for the fixed bottom tab bar
(`AppShell.tsx`), and a second reserve in Home pushed the last tile past the
fold on a 390×844 phone.

---

## The tiles

| Tile | Bangla label | English caption | Live line / badge | Opens |
|---|---|---|---|---|
| 1 | আজকের রুটিন | Routine | "৩টি ক্লাস" (class count today) | the existing Routine screen (`/?view=routine` → `/routine` route) |
| 2 | ক্লাস আপডেট | Updates | unread badge | the existing `/updates` screen |
| 3 | স্ক্যান QR | Scan QR | — | the existing lazy `QrScannerDialog`, opened directly |
| 4 | ক্যাম্পাস ম্যাপ | Campus map | — | the existing map (`/?view=map` → `CampusMapSplit`) |
| 5 | শিক্ষক | Teachers | — | the existing `/teachers` screen |
| 6 | এখন ক্যাম্পাসে | Live on campus | "3 live" (count) | the **live** sheet, listing `LiveCampusList` content |
| 7 | নোটিশ | Notices | new count | the **notices** sheet, `NoticeView` content |
| 8 | জায়গা খুঁজুন | Places & directions | — | the **places** sheet: start-point selector + Scan QR + room search |

**Role-based tiles:** none. CR and Admin stay in the bottom nav / sidebar only.

**Not duplicated from the bottom nav:** Shop, Profile, Admin, CR, and AI
(floating button removed).

---

## Sheets

A single reusable `DetailSheet`:

- bottom sheet on phones (drag handle, close button, max 85% height, inner
  scroll), right-side panel on laptop/desktop (480px)
- focus trapped, Esc closes, focus returns to the tile that opened it
- implemented on the existing `src/components/shell/ResponsiveSheet.tsx`, which
  already does phone-sheet → desktop-side-panel with Radix

**URL state:** `?panel=journey|live|notices|places`, validated in
`validateSearch`. Unknown values are ignored. The phone Back button closes the
sheet because the param is history state.

**Lazy content:** each sheet body is a `dynamic import`, so the Home route
bundle shrinks. A skeleton shows while loading. Each sheet has loading, empty
and error states with Retry.

**Sheet contents (existing components, moved unchanged):**

- `journey` — `NowCard` details + `JourneyPanel` (leave-at + walking steps)
- `live` — `LiveCampusList`
- `notices` — `NoticeView`
- `places` — start-point `Select` + Scan QR + `Input` search + the places list

---

## Status card states

One concise state at a time, from `routineCountdown(routine, now)`:

| `kind` | Card shows |
|---|---|
| `running` | "এখন চলছে / Now", subject, room chip, "শেষ হতে ৬৪ মিনিট বাকি", progress bar |
| `between` | "পরের ক্লাস / Next", subject, room, start time, "Leave at 07:53 · 7 min walk" when the data exists |
| `before-first` | same as `between` |
| `after-last` | "আজকের ক্লাস শেষ" |
| `no-classes` | "আজ ক্লাস নেই" + the next class day |
| no profile / no routine | a calm prompt with one button to set up the class profile |

Tapping the card opens the `journey` sheet.

The countdown uses the existing shared `useNow(1000)` hook — one interval for
the whole app, not one per card.

---

## SSR and hydration

The app is server-rendered. Time-dependent text is computed **after mount**:

- the greeting is neutral on the server, real after mount
- the countdown only renders its numbers after mount
- the sync dot shows no time until mounted

`useNow` returns `new Date()` on the server and on the first client render, and
the components gate every time-dependent string behind a `mounted` flag, so
the server markup and the first client render match.

All time logic uses `Asia/Dhaka` via `dhakaNow` / `Intl.DateTimeFormat` with
an explicit `timeZone`, so it never depends on the device timezone.

---

## Content honesty

- a tile subtitle shows a number only when the data is loaded; otherwise a
  skeleton of the same size, never a made-up number
- the "৩টি ক্লাস" count comes from today's real blocks
- the live count comes from `currentClasses`
- the unread count comes from `useClassUpdates`
- the notices count comes from the loaded notices

---

## Accessibility

- every tile is a real `<button>` or `<Link>` with an `aria-label` that
  includes the live info, e.g. `"Routine, 3 classes today"`
- visible focus rings (the design system already has a focus token)
- keyboard reachable, 44px minimum touch target
- 4.5:1 contrast in both themes (the design-contrast script checks the tokens)
- `prefers-reduced-motion` respected; only a subtle press feedback
- the alert strip is a link to `/updates`; it renders nothing when there is no
  relevant update, so it takes no space

---

## Performance

The Home route's initial JS must be smaller than before. The heavy parts
(walking route, live list, notices, places list) move behind dynamic imports
inside the sheets.

The service-worker cache version is bumped so phones fetch the new bundle.

---

## Tests

Vitest, with the clock injected and the device timezone varied (UTC and +14):

- the status card for each state: running, between, before-first,
  after-last, Friday (`no-classes`), no routine, no class profile
- the countdown flips by itself at the class boundary
- the alert strip appears only for an urgent / class-off update, and disappears
  when the update expires
- tile badges: routine count, unread updates, live count
- each tile opens the correct target
- sheet open/close through `?panel`, and the Back button
- role handling: CR and Admin tiles are absent
- no hydration mismatch: server render then hydrate, with no React #418 warning

Playwright screenshots after the change at 390x844, 360x780, 768x1024,
1280x720 and 1440x900 in light and dark, plus one per sheet on phone and
desktop, into `ui-review/home/` (gitignored). axe-core on Home and one sheet.
Horizontal overflow checked at every viewport.

---

## Changes outside Home

- `src/components/shell/ResponsiveSheet.tsx` — reused, not rewritten. It may
  gain an optional `onClose` for focus restoration.
- `src/routes/index.tsx` — gains `validateSearch` for the `panel` param.
- `public/sw.js` — cache version bump.
- new files: `src/components/shell/HomeTiles.tsx`, `HomeStatusCard.tsx`,
  `DetailSheet.tsx` and the lazy sheet bodies.

No change to data fetching, RLS, auth, notifications, the AI edge function, or
any other screen.

---

## Verification

Measured on the branch build, served by `npx nitro preview --port 4180`.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm test` | 53 files, 600 tests passed |
| Home suite under `TZ=UTC`, `TZ=Kiritimati`, `TZ=Asia/Dhaka` | 30 tests passed in each |
| `npm run build` | passed |
| Home route chunk | 66.4 KB → 34.3 KB raw, 17.2 KB → 10.9 KB gzip |
| Total client JS | 525.4 KB → 507.1 KB gzip |
| Public entry chunk | 121.2 KB gzip, unchanged |
| axe-core | 220 screen/viewport/theme combinations, 0 violations |
| Keyboard walkthrough | 0 problems; Home has 27 focus stops |
| Horizontal overflow | none at any viewport |
| Console errors during capture | none |
| Offline checks | 9/9 passed, cache `campus-path-v20` |
| Phase D journey | 42/42 passed |

### Journey corrections

Two of the Phase D journey assertions described a product that no longer
exists, and one was blocked by the onboarding tour:

- **Desktop AI.** The assertion expected a 480px modal sheet. The desktop AI
  is docked beside the page as a complementary `<aside>` — a deliberate
  change, so the student does not lose the routine or the notice they were
  asking about. The assertion now checks the docked panel, its width, the
  composer, and that it is not a modal.
- **Phone AI.** The assertion looked for the top-bar trigger, which does not
  exist on a phone. The phone entry point is the bottom tab bar's "AI" tab,
  which opens a full-width drawer.
- **Account panel width.** The assertion required a nested `<main>`, which
  `AccountShell` does not render: the settings list and the content panel are
  two siblings in one flex row. It now measures the panel directly.
- **Onboarding.** The first-visit tour is a modal dialog and locks the page
  behind it, which swallowed clicks on the AI trigger. The journey now seeds
  the onboarding key, the same way `home-screens.mjs` does.
