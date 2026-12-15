<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **Lint.** `npm run lint` must exit 0. `src/integrations/supabase/**` is excluded from the
  `prettier/prettier` rule only (it is CLI-vendor code); all other lint rules still apply there.
  Run `npm run lint -- --fix` before committing, and keep the two rule relaxations
  (`react-refresh/only-export-components`, `react-hooks/exhaustive-deps`) scoped to the specific
  files listed in the lint section — never turn them off globally.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

<!-- AGENT-MEMORY:BEGIN -->

- Campus data, search and route generation live in `src/lib/campus-data.ts` as pure functions; UI pieces in `src/components/sohoj/`. Why: keeps the demo data testable (`src/test/campus-data.test.ts`).
- Accounts use Lovable Cloud auth (email/password, Google, Lovable) via the single `AuthProvider` in `src/hooks/use-auth.tsx`; display names live in `public.profiles` (filled by a signup trigger). Admin mode = signed-in email checked against the admin list in `src/lib/admin.ts`. Rooms, routines and admin lists still live in localStorage. Why: real sign-in first; moving campus data to Cloud is a separate step.

<!-- AGENT-MEMORY:END -->

<!-- PHASE1:BEGIN -->

## Supabase data sync (Phase 1)

- Schema: `supabase/migrations/20261122000001_campus_data.sql` (apply in Lovable Cloud / Supabase).
- One-time idempotent seed: `npx tsx scripts/seed-supabase.ts` (needs `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in the environment; publishable key works only where RLS allows writes).
- Repos: `src/lib/repo/*` (Supabase CRUD). Cache: `src/lib/cache.ts` (stale-while-revalidate, offline-safe). Resources: `src/lib/resources.ts`.
- Assumptions: code seeds use stable `text` ids so upserts are idempotent; public read tables allow anon SELECT (app is login-gated anyway, and offline cache still works).
- Image OCR Edge Function: `supabase/functions/parse-routine` — deploy in Lovable Cloud, set secrets `LOVABLE_API_KEY` (never in client), optionally `AI_MODEL`; max 4MB upload, JWT + `institute_admins` check, 10 req/min per admin. Without the key it returns a friendly error.

<!-- PHASE1:END -->

<!-- PHASE3:BEGIN -->

## Web push class reminders (Phase 3)

- Schema: `supabase/migrations/20261122000003_push_notifications.sql` — `push_subscriptions` (RLS: own rows only), `notification_log` (unique `(user_id, kind, class_key)` dedupe), and a pg_cron job calling `send-class-reminders` every 5 minutes.
- VAPID keys generate: `npx web-push generate-vapid-keys` (or `openssl ecparam -name prime256v1 -genkey ...` + base64url). Put **public** key in client env `VITE_VAPID_PUBLIC_KEY`; put **private** key in Edge Function secret `VAPID_PRIVATE_KEY` (also set `VAPID_PUBLIC_KEY`, optional `VAPID_SUBJECT`). Never commit the private key.
- Edge Function: `supabase/functions/send-class-reminders` — deploy in Lovable Cloud. Secrets needed: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT`. Pure logic in `reminders.ts` (tested in `src/test/reminders.test.ts`). `src/lib/reminders.ts` re-exports it for the client; local `notify.ts` scheduling stays as fallback when push is unsupported.
- Cron note: pg_cron + pg_net must be enabled in Lovable Cloud. The migration reads `app.settings.functions_url` and `app.settings.service_role_key` — set these via Lovable (or harden the cron command there) since secrets must not live in SQL. If extensions are unavailable, schedule the function externally (e.g. cron-hit the URL with the service-role header).
- iOS: Web Push needs the PWA added to Home Screen; the Student page shows a hint. Without `VITE_VAPID_PUBLIC_KEY`, reminders use the local-only fallback (works only while the tab is open).
- Manual test: (1) apply migration + deploy function + set secrets, (2) sign in as a test student, set routine (CST, sem 3, group A, Morning), (3) Student page → "Enable class reminders" → allow notifications, (4) close the app / kill the tab, (5) at a scheduled time (e.g. ~5 min before class ends, or ~8 min before the next class in another building) a push arrives; (6) tapping it opens `/student`. Dedupe: a second cron run same day must not repeat the same reminder.

<!-- PHASE3:END -->

<!-- PHASE4:BEGIN -->

## Pilot readiness (Phase 4)

- Schema: `supabase/migrations/20261122000004_pilot.sql` — `feedback` (own insert, institute-admin read) + `usage_events` (own insert, institute-admin read). Only 5 events allowed: app_open, qr_scan, search, journey_view, reminder_enabled.
- Pure helpers: `src/lib/feedback.ts` (validation, `openFeedback()` event), `src/lib/stats.ts` (`aggregateUsage` with Asia/Dhaka day keys), `src/lib/analytics.ts` (`logEvent()` fire-and-forget, never throws). Tests in `src/test/pilot.test.ts`.
- One global `FeedbackHost` lives in `__root.tsx`; cards/pages/error boundary call `openFeedback({ category, message, page })` to prefill it. "Report wrong info" flags live on room cards (home), teacher cards, routine cards and the student journey.
- Admin Panel has **Feedback** (filter by category) and **Stats** (7/30-day active users, QR scans, top searched rooms, reminder opt-ins) tabs, loaded from Supabase on tab open; empty/error degrades to empty lists.
- First-visit 3-step intro (`Onboarding`, localStorage `sohoj-rasta-onboarded-v1`) + `InstallHint` (Android `beforeinstallprompt`, manual iOS hint). Global error boundary + enhanced TanStack root error component with **Report this**.
- Full architecture, env vars, migration/seed/Edge Function steps and the pilot checklist are in `README.md`.

<!-- PHASE4:END -->

## Branding (Campus Path)

- App name: **Campus Path** / **ক্যাম্পাস পাথ**; tagline "Find your way on campus" / "ক্যাম্পাসে নিজের পথ খুঁজে নিন". Colors: navy `#0B1F3A`, `#14365F`, `#081628`, gold `#C9962F` (light `#F6D98A`), ice blue `#9FD8E6`, white.
- Logos: `public/brand/campus-path-icon.svg` + `public/brand/campus-path-logo-light.svg` are user-supplied — never redraw or edit. In-app wordmark is live text in `src/components/brand/Logo.tsx`; the light horizontal SVG is only for README / og:image / print.
- Regenerate icons with `npm run icons` (`scripts/generate-icons.mjs`, `sharp` devDependency) → `public/icons/*`, `public/og-image.png`, `public/favicon.svg`.
- IMPORTANT: do not rename `sohoj-*` localStorage keys, `SOHOJ1|` QR prefix, `sohoj:*` events, Supabase identifiers or `src/components/sohoj/*` paths — those are data/QR compat identifiers, not brand text.

## Teacher admin saves

- Admin Panel → Teachers creates/updates teachers in the **panel's selected institute** (not the home page's), generates a stable `id` for new teachers (DB `teachers.id` is a required text PK), awaits the upsert, and only toasts success after the DB write. Failed writes show a bilingual error toast and keep the editor open; the local cache is never restamped across institutes.
- `/teachers` no longer crashes on a cached/DB row with a missing `facultyKey`: `groupTeachers()` falls back to department/`other`, and `fromRow()` fills required fields when `data` is empty. `teachersResource` merges code-seeded teachers with remote rows, so signed-in users still see the directory when the remote table is empty. `public/sw.js` cache bumped to v8.

## Teacher identity

- 1st-shift routine notices use English names; `src/data/teacher-aliases.ts` holds manually verified English→Bangla directory aliases. 2nd-shift teachers match by printed phone (`normalizePhone`).
- 6 names remain unmatched/ambiguous (`MD. MOHOSIN`, `SAMROZ NAHAR`, `ANJUMAN ARA`, `MD. SORIAT ULLAH`, `SYEDA SADIKA AKHTER JAHAN`, `MD. MOHON ALI`) — see `UNCONFIRMED_ALIASES`; never auto-match, never use acronyms as identity.

## Campus AI (Phase 1 — read-only)

- Edge Function `campus-ai/` verifies the caller JWT, builds a **user-JWT** Supabase client (never service role), checks bans, increments `ai_usage` (atomic RPC, 20/day via `AI_DAILY_LIMIT`) and **refunds** it on provider-side failures (`ai_usage_refund`). Kill switch `AI_ENABLED=false`. Provider wrapper `campus-ai/provider.ts` calls **OpenRouter chat-completions** (`OPENROUTER_API_KEY`, `AI_MODEL` — both required, no default model; e.g. `google/gemini-2.5-flash`); provider 429 returns a bilingual busy answer and refunds the question. Key is sent as a Bearer header, never logged or stored in the repo.
- Fixed tools only: `get_my_routine`, `get_class_updates`, `find_teacher`, `find_room_or_location`, `get_notices`, `search_shop`, `get_my_notifications`. Institute/class scope comes from `student_profiles` in the function; tools with `using(true)` RLS are filtered server-side. Max 4 tool calls, 700 max_tokens, 18s timeout, last 6 messages, deep-link whitelist in `campus-ai/shared.ts`. No phone numbers / personal data; shop returns product links only.
- Required secrets (names only): `OPENROUTER_API_KEY` and `AI_MODEL` (both set in Supabase; missing either returns the existing 503 without counting usage). Optional: `AI_DAILY_LIMIT`, `AI_ENABLED`. Response: `{answer, sources[], deepLink?}`. Verified: missing key increments nothing (usage 0); increment→refund restores 1→0.
- Live checks (6/6): cross-institute scope, injection-as-data, unauth 401, banned 403, rate limit 429 on 21st question. Secrets `OPENROUTER_API_KEY` + `AI_MODEL` set in Supabase. Final 15-question audit at 4.2s spacing: model `google/gemini-2.5-flash`, avg latency 1774ms, **0 provider 429s**, **14/15 strict pass** (Q6 "sports update" mentioned an unrelated general update instead of the exact couldn't-find phrase — reported honestly; a prior run scored 15/15, so this path is non-deterministic). Tool results redact phone-like numbers and instruction-like phrases; routine tool orders by `updated_at desc` and reads 20 routines. `?debug=1` returns model/toolCalls/latency for audits.

## Campus AI date handling

- `supabase/functions/_shared/dhaka-time.ts` is the single pure Dhaka (UTC+6, no DST) date module with injectable `now`: `nowDhaka`, `resolveWhen`, `nextClassDayAfter`, Bangla/English labels, Sunday–Thursday class week (Friday/Saturday = no class). Unit tests: `src/test/dhaka-time.test.ts` (12 cases incl. boundaries).
- The model never computes dates. Every date-aware tool takes structured `when`; missing `when` triggers a repair round. `get_my_routine` also has `mode:"now_and_next"` (current block / next block / next class day's first block). Every date-aware result includes resolved iso, weekday names, labels, relative, isClassDay, nextClassDay. A fresh CURRENT TIME block is injected into the system prompt per request.
- Fixed clock for local tests only: `AI_FIXED_NOW` (ISO with +06:00 offset) is honored ONLY when `AI_ALLOW_FIXED_NOW=true`; production ignores both unless that flag is explicitly set. `AI_MAX_TOKENS_CAMPUS` (700) / `AI_MAX_TOKENS_GENERAL` (1000) are env caps; OpenRouter credits must cover the prompt+max_tokens or provider returns 402.

## Campus AI hybrid + ops (latest)

- Env-only provider config (names only): `AI_BASE_URL` (`https://openrouter.ai/api/v1`), `AI_API_KEY`, `AI_MODEL` (no hardcoded default), optional `AI_FALLBACK_MODEL`, `AI_ENABLED`, `AI_DAILY_LIMIT` (30), `AI_GLOBAL_DAILY_LIMIT`, `AI_MAX_INPUT_CHARS` (1000), `AI_MAX_TOKENS_GENERAL` (1000). To switch models: `supabase secrets set AI_MODEL=<provider/model-id>` — no code change.
- Response adds `mode: campus|general|mixed`; campus facts come only from the 7 read-only tools, general questions use model knowledge. `sources[]` only for campus parts. Deep-link whitelist, user-JWT client, ban check, RLS and kill switch unchanged.
- New migration `20261126000017_ai_global_limit.sql`: atomic global daily counter + `ai_request_log` (hashed user id, mode, model, tokens, latency, status — no message text/key).
- Chat UI: mode badges, bilingual disclaimer, safe bold/list/code rendering (no raw HTML), Clear chat, Copy answer, 1000-char counter.
- Real-model audit (30 questions): 29/30 pass, 0 leaks, 0 campus-fact-from-own-knowledge, avg 1793ms, avg 912 in / 65 out tokens, provider cost field none, est $0.0437/100 messages → **RELEASE**. Limits/global/kill-switch/provider-failure/cross-institute checks 5/5 pass.

## Campus AI chat UI (Phase 2)

- `src/components/sohoj/AskCampusAi.tsx` renders a floating **Ask AI** button on Home only, above the bottom tab bar + safe area. `src/routes/index.tsx` mounts it. No new tab, no edge-function security changes.
- Chat sheet: suggested chips, last-6-message history, abort/cancel, source chips, whitelisted deep links via `campus-ai/shared.ts`, thumbs up/down + "report wrong answer" into `public.feedback` (existing RLS), disclaimer, offline disabled, `VITE_AI_ENABLED=false` kill switch, theme tokens + bilingual labels. Live at 390px: button above tab bar (738 < 769), absent on other screens, answer + sources visible, feedback row inserted.

## Campus AI answer-quality review (Phase 3)

- 30-question audit (Bangla/English/Banglish, 8 tricky) against a temporary `qa-*` test institute with incomplete routine + outdated CR update; all test data deleted afterwards. Final run: `google/gemini-2.5-flash`, avg latency 2337ms, 0 provider 429, 31,267 tokens (in 29,282 / out 1,985; ~$0.0137 at assumed $0.30/$2.50 per M), **24/30 strict pass, 1 fact failure → RELEASE** (rule: >2 fact failures blocks release).
- Fixes applied after earlier failing runs: strict day mapping (kal vs porshu), tool routing rules, follow-up room routing, Bangla room synonyms (ল্যাব/অফিস), routine ordering/limit, phone+instruction redaction, debug-only usage/token trace. Known residual non-fact issues: some strict checker variants (Bangla department names) and tool-selection on a few follow-ups.

## Campus AI chat reliability (Phase 4)

- Server: every failure returns `{error:{code,message_bn,message_en,request_id}}`; `?debug=1` adds `attempts`/`detail` (never keys). History is normalized server-side (`_shared/chat-history.ts`) and the client sends only completed user+assistant pairs. Client timeout 35s, one close X, Retry + Ref ID on failed turns, updated bilingual disclaimer, plain-text-safe math rendering. `public/sw.js` cache bumped to v6.
- New read-only tool `get_live_classes` resolves "what is running now" from server Dhaka time + institute routines (`_shared/seed-routines.ts` covers code-seeded RPI data); DB `data.periods` is an array of `{id,time}`, normalized in the tool. `campus-ai/date-intent.ts` converts the user's own day words to structured `when` on the server — the model is told never to pass date arguments. Date tools no longer expose a `when` parameter to the model.
- Provider failover: `AI_BASE_URL`/`AI_API_KEY`/`AI_MODEL` plus optional `AI_FALLBACK_*`; health/cooldown in `public.ai_provider_state` via `ai_provider_state_get`/`ai_provider_state_set` (authenticated RPCs only). 429 cooldown 8s, 5xx 30s, other 4xx 300s; tool messages now carry `name` so OpenAI-harmony models (gpt-oss) work. Provider-state writes never store message text or keys.
- Live config uses a user-supplied Groq free key: primary `openai/gpt-oss-20b`, fallback `qwen/qwen3.8-27b`. Groq's free tier allows 200k tokens/model/day — repeated audits exhausted both models on 26 Nov 2026, so live calls returned the structured busy error until the quota reset; switch `AI_MODEL` in Supabase Secrets to any available tool-capable model to resume. Do not paste keys into the repo or docs.
- Verified live before quota exhaustion: exact 4-turn sequence 4/4 (math + general + campus mode, alternating roles, no failed turns in history), fixed-clock live classes at Thu 11:07 returned Engineering Drawing/21011/2305, Python/28531/2306, Business Communication/25831, Sensor & IoT/28563/1305; Friday/Saturday no-class + next class day, midnight rollover and cross-institute isolation. Local suite: 206/206 tests pass.

## Campus AI assistant quality (Phase 5)

- `supabase/functions/campus-ai/prompt.ts` now owns `NOT_FOUND`, `TOOLS` and `SYSTEM_RULES` as pure exports (no Deno at module scope) so the tool schemas and the model's instructions are unit-testable. `index.ts` imports them back. Dead `BUSY` / `DAILY_LIMIT` constants were removed — the live paths use `AI_BUSY_MESSAGE` and inline `errResponse` strings.
- `get_my_routine` now declares `mode: "day" | "now_and_next"` in its JSON schema. The `now_and_next` branch in `runTool()` was previously **unreachable** — `properties:{}` with `additionalProperties:false` meant the model could never send the argument. "next class kobe" now resolves to the current block, the next block and the next class day's first block.
- `date-intent.ts` matching was narrowed after verifying real false positives: `kalo` (dark), `kalam` (pen), `kalondo`, `kaler` and `todayish` all matched `/kal/`/`/today/` and were read as a date, and `আজান` (call to prayer), `আজিম`, `আজগর`, `আজব` all matched `/আজ/`. Latin cues are now `\b`-bounded; Bangla cues are rejected when glued to a following Bengali letter (`U+0980–U+09FF`), with `আজকের` given its own earlier rule so "today's routine" still resolves.
- `NOT_FOUND` is no longer a dead end: it names room number / teacher name / notice as things it can still search and gives a copy-pasteable example. The request loop matches it by identity plus a **length-bounded** miss check, so a legitimate answer containing "couldn't find" is no longer silently replaced.
- `SYSTEM_RULES` gained a warm persona, a one-sentence self-introduction on greeting, supportive framing for stressed students, and an offer of one natural follow-up — with the grounding, safety, scope and route-whitelisting rules unchanged. `followUps(tools, mode)` returns ≤3 answerable chips derived from the tools that actually ran; the response gained an optional `suggestions: string[]`.
- **Identity is enforced twice.** The deployed prompt had no identity rule at all, so "tell me about yourself" was answered from the provider model's own training identity — a student reported *"I'm ChatGPT, a large language model created by OpenAI"*. An `IDENTITY` block now forbids naming any product or vendor (including when a student claims to be the developer), and `claimsForeignIdentity(answer)` is a server-side backstop that swaps a leaked answer for `SELF_INTRO` — the prompt alone was not enough, because the model ignores it. The guard requires a **first-person** claim (`I'm ChatGPT`, `I am Claude`, `I was trained by OpenAI`, `আমি ChatGPT`), so legitimate answers *about* these products ("ChatGPT was created by OpenAI") are never replaced. 12 negative cases lock that in.
- `_shared/chat-turns.ts` is a pure reducer owning the chat turn lifecycle; `AskCampusAi.tsx` is now a `useReducer` wrapper. Turns are addressed by `id` (not index) and every async continuation carries an `epoch` that `clear` bumps, so a cleared chat cannot resurrect an in-flight answer. This fixed three real bugs: retry deleted a following **user** turn and orphaned its answer (the old index filter removed slots `[i, i+1]` unconditionally), `cancel()` left the turn `pending` forever with no Retry button, and Clear mid-request re-inserted a ghost answer.
- A11y: the transcript is `role="log"` + `aria-live="polite"` with an accessible name, the input takes focus on open, every control has a name, the offline FAB is `aria-disabled` but still opens the dialog (it used to be `disabled`, so the `title` tooltip was the only explanation and touch users saw a dead button), and Escape/Close are gated on `busy`. Source chips render a `bn-BD` date instead of a raw ISO slice.
- `codeFromHttp` checks the body `error.code` **before** the HTTP status. The server reuses statuses — `busy` and `limit` are both 429, `disabled` and `busy` are both 503 — so the old status-first mapping told a student "Daily limit reached" when the AI was merely busy. Status is now only the fallback for a response with no usable body. `isWorthRetrying` hides Retry for `limit` / `disabled` / `unauthenticated`, where retrying cannot succeed.
- The failure text renders **outside** the user bubble: inside it, destructive-red on the primary navy was ~2.1:1. The dialog is a centred card at ≥`sm` (it was a full-width bottom sheet at every width), the input stays draftable while a request is in flight, and the launcher is hidden while the dialog is open so it cannot read as a second control behind the overlay.
- A synchronous `flyingRef` guards `ask()`. `busy` comes from the reducer, so it is still `false` for every caller that runs before React re-renders — a same-tick double-tap on Send sent **two** requests and charged two questions. The catch path also no longer restores the failed question into the input: the field is draftable during the wait, so that overwrote whatever the student had typed. Both have regression tests verified to fail without the fix.
- Tests: `src/test/campus-ai-turns.test.ts` (31), `src/test/campus-ai-prompt.test.ts` (46), `src/test/campus-ai-ui.test.tsx` (44, `fireEvent` — `@testing-library/user-event` is not a dependency), `src/test/chat-fixes.test.ts` (42). The UI tests were verified to fail against the pre-fix component, and the retry regression test was verified to fail against the old index logic. Suite is 500 passing (was 344).
- Visual check: a Playwright harness drove system Chrome at 390×844@2x and 1280×800 with the endpoint stubbed — 24/24 checks (one loading indicator, slow-message at 8s, error shown once, server reason over status, no doomed Retry, localized date, no overflow, centred desktop card). Screenshots were inspected by eye, which is how the launcher-behind-overlay and the draft-clobbering bugs were found; the automated checks could not see either.

## Campus AI answer feedback (like / dislike / report)

- **Own table, on purpose.** `supabase/migrations/20261216000001_ai_feedback.sql` (applied to `trdefthkfdnchbgshgvk`) adds `public.ai_feedback` instead of reusing `feedback`. `feedback` models a student writing app feedback — `rating` is 1–5 stars and `category` is one of four app buckets — so a thumbs-up written there became "★★★★★ Idea" and a thumbs-down became a genuine "Bug", indistinguishable from a real 5-star suggestion. A vote is not a rating. Additive only; nothing existing is touched.
- Columns: `vote` (`up`/`down`, null when the student only reported), `reported` + `reason`, and the context that makes a report actionable — `question`, `answer`, `request_id`. `answer_id` is the client-side turn id (per-session, which is all dedupe needs: the transcript is not persisted).
- `unique (user_id, answer_id)` + `upsert(..., { onConflict: "user_id,answer_id" })` so tapping a thumb five times is one vote, not five — a plain insert inflated every count. `vote` and `reported` are separate columns so reporting neither erases a vote nor implies one. `submitAiFeedback` writes **only** the columns for that call: `vote: null` leaves an existing vote alone, so a report never clears the thumb the student already gave. The upsert's `ON CONFLICT DO UPDATE` needs the **update** policy, not just insert — both exist, plus own-read and `is_institute_admin(institute_id)` admin-read.
- `Turn` carries `question`, `requestId`, `reported`, `reportReason`; the `succeed` action stamps the question the answer replied to (without it a report said only "Wrong answer") and the first 8 chars of the server `request_id`. A new `report` action is separate from `vote` for the same reason the columns are.
- **The thumb lights only after the write succeeds.** Dispatching first painted a confirmed vote that did not exist whenever the insert failed. The report box has Cancel, keeps the student's own words on a failed send (no retyping to retry), and stores an empty reason as empty — it used to substitute `"Wrong answer"` for a student who typed nothing.
- Admin Panel → **AI answers** tab lists votes, reports, the reason, the Q/A text and `ref: {request_id}`. `FeedbackDialog` still uses `submitFeedback`/`listFeedback` on the old `feedback` table; the two are independent.
- Historical AI votes written into `feedback` before this change were **not** migrated — they are still mixed into the app-feedback list.
- Tests: 11 new UI tests + 7 new reducer tests. Each was verified to fail against the pre-fix component (reverted the optimistic vote, the close-and-wipe on failure, the missing Cancel and the fake reason → exactly the matching tests failed).

## Shop images

- `src/lib/shop-image.ts` is the single URL helper: accepts storage paths, `/shop-images/...` prefixes and legacy full URLs without double-prefixing. `imageUrl()` in repo delegates to it. `ShopImage` reserves aspect ratio, shows skeleton while loading and an icon placeholder on error; used on cards, detail carousel, My Shop and seller page.
- Upload validates blob size/MIME and uploads with the real type (webp/png/jpg) instead of always labeling webp; a failed upload aborts the product save with a bilingual error and keeps form data. Migration `20261126000014_shop_image_paths_repair.sql` normalizes legacy full-URL values (dry run: 0 rows). Storage RLS unchanged.

## Campus Shop storefront (Phase 4 — superseded, see Basic shop below)

- Migrations `20261126000012_shop_wishlist.sql` + `...13_shop_wishlist_default.sql`: per-user wishlist with `user_id DEFAULT auth.uid()`, RLS owner-only. No other RLS/request rules changed in this phase.
- `/shop` redesigned: sticky search + segments (Home/Wishlist/Requests/My Shop), category icon row, New arrivals / Under ৳500 / Old Books / Recently viewed rails, main grid, filter bottom sheet, floating +Sell button. Product detail: zoomable carousel, clickable seller card → `/shop/seller/$sellerId`, similar products, share, sticky Wishlist/Contact/Request bar. `/shop/wishlist` and public seller page added. Wishlist RLS check (2 users + anon): 6/6 passed.
- The `/shop/seller/$sellerId` route and the seller **profile** model were removed in `b179ac1` and stay removed. The **My Shop segment** is back (see "Seller management dashboard"); the current `/shop` segments are Home / Wishlist / Requests / My Shop.

## Campus Shop purchase requests (Phase 3)

- Migrations `20261126000008_shop_requests.sql` (`purchase_requests`, `notifications` inbox, RLS, status guard/effects, 5-pending rate limit, one active request/product), `...09_shop_request_defaults.sql` (`buyer_id default auth.uid()`), `...10_shop_request_notify_buyer.sql` (buyer notification on submit). No payments.
- Product page has **Request to Buy**; `/shop/requests` is the buyer view (cancel pending); `/shop/my` **had** an **Orders / Requests** tab (accept, reject, complete + safety note)
- **The seller-side Orders tab was removed together with `/shop/my`.** `listIncomingRequests()` and `updateRequest()` still exist in `src/lib/repo/shopRequests.ts` but are now dead code — a seller can no longer accept/reject/complete a request from the UI. See `PROJECT_STATUS.md`.; `/shop/inbox` is the notification inbox. Live RLS check (seller/buyer/other/banned): 10/10 passed.

## Campus Shop home access (superseded — see Basic shop below)

- `/shop` is browsable by every signed-in user even without a `shop_profiles` row; the seller gate lived only on `/shop/new` and `/shop/my`. When no profile is found, the home feed shows a small "Sell something? Set up your shop first" link instead of replacing the marketplace. Verified live with a profile-less user: feed + `Basic Electronics Book` visible, no gate.
- The "Create shop" loop was a stale JWT: the cached identity made the UI look signed in while RLS saw an anon user, so the seller profile was invisible. `useAuth` now validates the session with `getUser()` on boot and clears stale caches; `useShopProfile` cached the last profile per user so a transient lookup failure could not reopen the gate. My Shop edit validates title/price/quantity, and delete failures now show a toast instead of failing silently.
- Any signed-in student can become a seller: `/shop/my` and `/shop/new` rendered `ShopAccessGate` inline when no profile existed, so creating the shop leads straight to the dashboard/product form (no dead-end "Go to Shop"). Verified live: setup → dashboard → Add product form. `public/sw.js` cache bumped to v12.
- **SUPERSEDED by "Basic shop (current)": `useShopProfile`, `ShopAccessGate` and the `/shop/my` route were all deleted.** The "Create shop" / "Could not load shop profile" error can no longer occur because the profile lookup is no longer on any page.

## My Shop seller flow (REMOVED — see Basic shop below)

- `useShopProfile` separates "still loading", "query error" (friendly message + short Ref + Retry) and "confirmed no row" (setup form only then). `getMyShopProfile()` now throws instead of swallowing errors. Setup validates BD mobile (`01XXXXXXXXX`/`+8801XXXXXXXXX`), tolerates a failed photo upload (profile still created, retry in Edit), and refreshes the dashboard on success.
- **Historical (the deleted profile-based dashboard).** The current `/shop/my` is simpler: no shop profile, no avatar, no bio — just listings + requests. Header + Edit profile (name/phone/WhatsApp/photo/show_phone), prominent Add product, stats (active/sold/hidden), status tabs, product rows with thumbnail/title/price/qty/category/date/status chip, quick status dropdown, full Edit via `/shop/new?edit=<id>`, Delete with confirm, skeleton/empty/error+Retry states. Product form supports title, integer BDT price, negotiable, category, condition, quantity, description, pickup location, status, 5 images with cover/remove. Delete removes product + storage images.
- Migrations `20261127000001_shop_my_shop.sql` (`show_phone`, `pickup_location`, hidden status, contact RPC phone gate, 2 MB bucket + update policy) and `20261127000002_shop_sold_visibility.sql` (sold visible with badge; hidden owner-only).
- Full-usability migrations `20261127000003_shop_full_usability.sql` (`price_bdt`, `sold_at`, status active/reserved/sold/hidden, condition new/like_new/used, 1–5 images, title 1–100, BD phone checks, 30 active + 10/day guard, revoke anon grants, PGRST reload) and `20261127000004_shop_categories.sql` (10 categories, default active). `supabase migration list --remote`: local = remote for all; `supabase db lint`: no schema errors. Schema backup kept at gitignored `supabase/backup-2026-11-27.sql` (SQL extraction; `db dump` needs Docker here).
- Profile errors now log `{refId, status, code, message, hint}` via `console.error("shop profile load failed")`; debug details render only in DEV or `?debug=1`. Live backend proof with two temp users: 29/29 PASS (profile, 2-image upload, add/edit/status Active→Reserved→Sold→Hidden, visibility, phone gate, RLS write denial, bucket denial, anon denial, daily limit, delete + storage cleanup); headless browser smoke: setup form → dashboard, no console errors. Cleanup removed both users and their objects.

## Shop request / status fixes (live-verified 2026-12-14)

- **Root cause.** Migration `20261127000003_shop_full_usability.sql` renamed the `shop_products.status`
  set from `('available','reserved','sold','removed')` to `('active','reserved','sold','hidden')` and
  rewrote the counter triggers — but it **did not rewrite** the purchase-request trigger functions,
  the view-counter function, or the report RLS policy. Those kept filtering on the legacy
  `'available'` value, so every live listing fell through the filter.
- **Bug B10 (High) — "Request to Buy" was broken on every normally-listed product.**
  `purchase_request_guard()` rejected with _"Product is not available"_ because it only allowed
  `status in ('available','reserved')`. Fixed by
  `supabase/migrations/20261128000001_shop_request_active_status.sql`, which replaces
  `purchase_request_guard()` and `purchase_request_effects()` with `'active'`-aware versions
  (`active`/`reserved` for the guard; `reserved` on accept, `sold` + stock decrement on complete).
- **Bug B11 (Medium) — view counter and report policy silently did nothing.**
  `shop_increment_views(uuid)` only counted views for `'available'` products, so `views` never
  incremented on live listings; and the RLS policy _"shop reports insert"_ required the reported
  product to be `'available'`, so reporting an active listing was rejected by RLS. Fixed by
  `supabase/migrations/20261128000002_shop_active_status_audit_fixes.sql`.
- **Both migrations are applied** to the linked project `trdefthkfdnchbgshgvk` (production).
  Local = remote = **39** migrations. The old Lovable backend (`fyubfnydikyrlsifuwmr`) is **not**
  the live one; a local `.env` now points at `trdefthkfdnchbgshgvk` and the previous values are kept in
  `.env.bak.lovable-project`. `.env` is **not tracked** — copy `.env.example` to `.env` and fill it in.
- **Live verification (10/10 PASS)** against the real PostgREST API with two signed-in accounts:
  listing create, request create on an `'active'` product, view counter 0 → 1, report insert,
  seller-cannot-report-own (403), seller accept (200), product → `reserved`, seller complete (200),
  product → `sold` with qty 5 → 4, buyer-cannot-accept-own (400). Temp users and rows deleted;
  leftover counts verified `0`.

### Verifying RLS against the live database

- `supabase db query --remote` connects as **`supabase_read_only_user`**, which has
  **`rolbypassrls = true`**. SQL run that way **bypasses RLS completely** — RLS-dependent
  assertions made through the CLI are meaningless (they will wrongly report that a denied write
  succeeded).
- `set local role <role>` is refused (_"permission denied to set role"_), and
  `supabase_read_only_user` cannot be granted to another role (_"reserved role, only superusers can
  modify it"_). There is no way to lower the CLI's privilege.
- **Therefore: verify RLS through the PostgREST API with a real signed-in user.** Create the
  account directly in `auth.users` (see below), then call the REST endpoints with that user's
  bearer token — the API runs as `authenticated`, so RLS applies.
- Creating a user by hand requires `confirmation_token`, `recovery_token`, `email_change_token_new`,
  `email_change_token_current`, `email_change` and `phone_change` to be `''` (not NULL) or GoTrue
  fails with _"Database error querying schema"_. `phone` must stay **NULL** — it has a unique index
  and `''` collides. `confirmed_at` is a generated column and cannot be set directly.
- `supabase db dump --remote` needs Docker, which is **not** available on this machine. Use
  `supabase db query --remote` for introspection instead.

### Browser journey test

`scripts/shop-journey.mjs` drives the real app in Chrome against the live backend and walks the
whole seller journey (create listing → My Shop → status change → edit → buyer request →
Accept/Complete → Relist → Reject → delete). **31/31 checks pass.**

```sh
npm run dev -- --port 5177            # in one terminal
set -a && . ./.env && set +a           # load SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY
npm run test:journey                   # BASE_URL overrides the default http://localhost:5177
```

The journey is **fully self-contained**: it seeds the two test accounts itself, runs the flow, and
deletes everything it created — including the accounts — in a `finally` block that also runs when the
run fails part-way. No manual setup and no service-role key is needed; it talks to the project
through the Supabase CLI. Verified: two consecutive runs both passed 31/31, and the leftover counts
afterwards were `accounts_left=0`, `products_left=0`, `requests_left=0`, `reports_left=0`.

- **Seeding:** `scripts/journey-seed.sql` — idempotent (safe to run repeatedly; fixed UUIDs mean a
  re-run reuses the same rows instead of piling up accounts). Run it on its own with
  `SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/journey-seed.sql`.
- **Cleanup:** `scripts/journey-cleanup.sql` — every delete is scoped to the two journey account
  ids, so it can never touch a real user's rows.
- `SKIP_SEED=1` reuses accounts that already exist; `SKIP_CLEANUP=1` leaves the data in place for
  debugging.
- **`playwright-core` is a dev dependency** (`^1.66.0`). The script picks its browser from
  `JOURNEY_CHROME`: `bundled` uses the Playwright-managed Chromium, `chrome` uses the system Chrome,
  and `auto` (the default) tries bundled first and falls back to system Chrome. `auto` means a
  developer without the Playwright browser cache still gets a run.
- **The buyer needs a separate browser context.** A shared context carries the seller's cookie, so
  the buyer would still be signed in as the seller.
- **Test accounts:** `journey_seller@rptest.com` / `journey_buyer@rptest.com`, password
  `Journey!23456789`. They are created by inserting into `auth.users` directly — the signup endpoint
  is email-rate-limited, and a hand-written `auth.users` row needs `confirmation_token`,
  `recovery_token`, `email_change_token_new`, `email_change_token_current`, `email_change` and
  `phone_change` set to `''` (not NULL), while `phone` must stay NULL. A matching `auth.identities`
  row is required or GoTrue cannot resolve the provider for a password sign-in.
- **Do not verify a seeded password with `crypt()` in the CLI.** `crypt(x, gen_salt('bf'))` is not
  self-consistent across two calls in one session, so an equality check reports a false mismatch.
  Verify through the real auth API instead:
  `POST $SUPABASE_URL/auth/v1/token?grant_type=password` → expect HTTP 200 and the fixed account id.
- **A valid BD phone is required** by the post form — the journey fills `01712345678`.
- Screenshots are written to `/tmp/journey-shots` (override with `SHOT_DIR`).

### CI workflow

`.github/workflows/shop-journey.yml` runs the same journey on GitHub Actions against the live
Supabase project: `npm ci` → install the Supabase CLI → `npx playwright install --with-deps
chromium` → `npm run build` → start the dev server → `npm run test:journey` → cleanup → upload the
screenshots as an artifact.

**Required repository secrets** (Settings → Secrets and variables → Actions):

| Secret                     | Why                                                                                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN`    | Personal access token for the Supabase CLI. Locally the CLI keeps this in the **macOS Keychain** (service `Supabase CLI`, account `supabase`), so a CI runner has no way to authenticate without this env var. |
| `SUPABASE_PROJECT_ID`      | The project ref the journey runs against.                                                                                                                                                                      |
| `SUPABASE_URL`             | Project URL, e.g. `https://<ref>.supabase.co`.                                                                                                                                                                 |
| `SUPABASE_PUBLISHABLE_KEY` | The anon/publishable key.                                                                                                                                                                                      |

`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are not sensitive, but they are kept as secrets so
the workflow file carries no environment-specific values.

- The cleanup step uses `if: always()`, so a crashed or cancelled run still leaves the project clean.
- The screenshot upload also uses `if: always()`, so a failed run still produces visual evidence.
- `concurrency` cancels superseded runs, because two runs cannot safely share the live project.

This journey found three defects the unit tests and the API checks had both missed — see bugs
B12 (editing a listing always failed on photo validation), B13 (edit mode mislabelled as a new
listing) and B14 (dead `EditDialog`) in `PROJECT_STATUS.md`.

## Basic shop (current)

- No seller profile: any signed-in student opens `/shop/new` directly and posts a product. (The My Shop **page** is back — as a plain listings dashboard, not a profile setup step.) Contact phone/WhatsApp are stored on `shop_products` (`contact_phone`, `contact_whatsapp`) and shown publicly on the product detail page. Profile setup and the seller **page** were removed; the seller **dashboard** is restored at `/shop/my` (see "Seller management dashboard").
- Migration `20261127000005_shop_basic.sql` adds product contact columns (BD phone checks) and lets any authenticated non-banned user insert without a `shop_profiles` row; anon still has no write access. Live proof: seller with zero profiles inserted product 201; second signed-in buyer read title/price/qty/category/status/pickup/phone/WhatsApp (200). Browser smoke: `/shop/new` opens the form with no setup gate and no console errors. SW cache v16; shop routes precached including `/shop/my`.
- **The last known bug "Shop → My Shop showed 'Could not load shop profile'" is resolved by deletion, not by a fix** — there is no My Shop page and no seller-profile lookup on any page. `getMyShopProfile()` / `saveShopProfile()` / `getShopPublicProfile()` / `getSellerContact()` / `uploadShopAvatar()` still exist in `src/lib/repo/shop.ts` but are **dead code** (no UI imports them). `src/test/shop-flow.test.tsx` and `src/test/shop-ui.test.ts` assert that the gate and the route stay gone.
- **Seller management is restored** (see "Seller management dashboard" below). `listMyProducts`, `updateProduct`, `setProductStatus`, `deleteProduct` and `relistProduct` are now used by `/shop/my`.

## Seller management dashboard (restored)

- `/shop/my` (`src/routes/shop.my.tsx`) is the seller's own dashboard: a **Listings** tab (own products only, status filter, quick status change, title/price/quantity edit, delete with confirm, relist a sold item) and a **Requests** tab (incoming purchase requests with Accept / Reject / Mark completed).
- **No seller profile and no setup gate.** The seller-profile model stays deleted: `/shop/my` never calls `useShopProfile`, `ShopAccessGate` or `saveShopProfile`. A student posts an item and manages it from the same place.
- Entry point: the **My Shop** segment in the `/shop` segment bar (`src/routes/shop.index.tsx`).
- `/shop/new?edit=<productId>` prefills the post form with the seller's own listing and saves through `updateProduct` instead of `createProduct`. The `edit` param is read via `Route.useSearch()` with a typed `validateSearch`.
- RLS already allowed all of this — `shop products update` (`seller_id = auth.uid()` and not banned, or institute admin), `shop products delete`, and `requests parties update` plus the `purchase_request_guard()` trigger that only permits a seller `pending → accepted|rejected` and `accepted → completed`. **No migration was needed.** The client mirrors the trigger in `allowedTransition()` (`src/lib/shop-requests.ts`), so the UI never offers a transition the DB would reject.
- `updateProduct` now also patches `contact_phone` / `contact_whatsapp`, which the old seller flow did not need.
- `public/sw.js` cache bumped to **v16** and `/shop/my` added to the precache list.
- Tests: `src/test/shop-my-ui.test.tsx` (6 render tests — header/tabs/actions render, own products listed, empty state, retryable error, status change calls the repo, Accept/Reject offered for a pending request), `src/test/shop-seller.test.ts` (6 repo/transition tests). `src/test/shop-ui.test.ts` and `src/test/shop-flow.test.tsx` were updated — they previously asserted that `/shop/my` did **not** exist.

## Campus Shop seller dashboard (Phase 2 — REMOVED, see Basic shop below)

- Migrations `20261126000005_shop_seller_dashboard.sql` (`quantity`, `views`, stock→sold trigger, sold counter, view RPC, banned-seller update policy), `...06_shop_counter_fix.sql` (internal counter update allowed), `...07_shop_ban_check.sql` (ban check via `shop_is_banned()`).
- `/shop/my` dashboard: profile header + stats, status tabs, edit/delete/reserve/out-of-stock/relist, edit-profile dialog. Entry via **My Shop** on `/shop`. Product detail counts a view once via RPC. Live RLS check (seller/other/buyer/banned): 9/9 passed.

## Campus Shop profiles (Phase 1 — REMOVED, see Basic shop below)

- Migration `20261126000003_shop_profiles.sql` (+ `...04_shop_contact_rule.sql`): `shop_profiles` replaces per-product contact fields (backfilled from first product). Public fields via `shop_public_profile()` RPC; phone via `shop_seller_contact()` (authenticated only). Selling requires a profile; bans still block. Google sign-in reused from `src/lib/supabase-auth.ts` — no second auth system.
- `/shop` gates signed-out users with "Continue with Google" and first-time sellers with `ShopAccessGate`; `/shop/new` also requires a profile. Live RLS check (seller/buyer/other/banned): 8/8 passed.

## Admin panel layout

- `src/components/sohoj/AdminPanel.tsx`: full-screen sheet on phones (safe-area insets), centered `sm:max-w-2xl` / `lg:max-w-3xl` dialog on larger screens. Tabs scroll horizontally on phones and become a 5-column, 2-row grid from `sm` up; lists use `min-h-0 flex-1 overflow-y-auto` for proper inner scrolling.

## Error handling

- In-app browsers can block `localStorage` entirely; `src/lib/storage.ts` (`safeGet`/`safeSet`/`safeRemove`) is the only app-level storage access, so a blocked store degrades to defaults instead of throwing during render. This was the confirmed cause of the error screen on the Class Routine tab (reproduced by forcing `Storage.prototype.getItem` to throw). `public/sw.js` cache bumped to v10.

- Shared `src/components/sohoj/ErrorState.tsx` powers the React boundary, TanStack route error and 404 pages — English-only, theme tokens, Try again / Go home / Report. `src/lib/error-page.ts` is the standalone branded server HTML (English).
- Hydration fix: localStorage-backed resources are read in `useEffect` after mount (TeacherDirectory, home index, `useAdminRole`, Student page), not in initial state — this removes React #418 mismatches online and offline.

## PWA notifications (Phase 1)

- Custom in-app sound `public/sounds/notify.mp3` (user-supplied MP3, ~4.4s, copied unchanged). `src/lib/notify-sound.ts` + `PushSoundHost` play it on `PUSH_RECEIVED` from the SW; audio unlocked on first tap/key and failures are silent. Settings route `/settings` has the sound toggle (default on) and shows last push time.
- `public/sw.js` (cache v5) broadcasts every push to open clients, uses unique tags, vibrate, `requireInteraction` for urgent, and `renotify` only when requested. Edge functions `send-class-reminders` / `sync-notices` send `Urgency: high/normal`, `TTL: 86400`, typed payload with `id`/`type`/`urgent`, delete 404/410 subscriptions and log other failures. No `topic` (distinct posts). Inbox/health screen are Phase 2.

## Admin roles (Phase 1 — backend)

- Migrations `20261126000001_admin_roles.sql` + `20261126000002_sub_admin_check_order.sql`: `institute_admins` now uses `super_admin` / `sub_admin` with `assigned_by` / `assigned_at`; legacy global admins stay super admins and at least one super admin is guaranteed. New `admin_audit_log` + triggers for admin changes, product removals, bans and CR changes.
- DB-side rules: `add_sub_admin` / `remove_sub_admin` RPCs check `is_super_admin()` on every call, enforce max 2 sub admins per institute with an advisory xact lock, one institute per user, target institute membership, and a last-super-admin guard. `my_admin_role()` / `list_admin_assignments()` expose role data to the UI. CR RLS now allows institute admins in their own institute.
- Client: `MAX_SUB_ADMINS_PER_INSTITUTE = 2` (mirrors DB), repo helpers in `src/lib/repo/admins.ts`. Live verification with 5 test users: 15/15 checks passed; all test data cleaned.
- Manage Admins UI and sub-admin scoped panel are later phases.

## Campus Shop

- Migrations `20261125000001_shop.sql` (schema/RLS/bucket), `...02_shop_image_cleanup.sql` (delete images with product), `...03_shop_rls_fixes.sql` (banned check via `shop_is_banned()` SECURITY DEFINER, `reporter_id default auth.uid()`, storage delete guard), `...04_shop_seller.sql` (`shop_seller_name()` RPC). RLS enforces institute scoping, seller-only writes, 10 active listings/user, one report/user/product, banned-user block, hides sold/removed from buyers; admin moderates via `is_institute_admin`/`is_super_admin`.
- Live RLS verification (4 test users, all cleaned up): 11/11 checks passed — anon isolation, cross-user writes, immutable fields, 11th listing, ban, duplicate report, sold/removed visibility, storage isolation/type/size, image cleanup, cross-institute admin.
- Pure helpers `src/lib/shop.ts`, repo `src/lib/repo/shop.ts` (pagination, CRUD, reports, bans, canvas image compression + bucket upload), scope helper `src/lib/shop-scope.ts`. No new dependencies.
- Phase 2 screens: `/shop` (feed/search/chips/sort/condition+price filters/pull-to-refresh/pagination), `/shop/$productId` (carousel, contact, report). No home card — Shop is reached only from the bottom bar.
- Bottom bar has a **Campus Shop** tab in the middle (route-aware active state). Any signed-in user can post via `/shop/new` (image picker + canvas compression + validation); reachable from the Sell button on `/shop` and the empty state.
- Assumption: images are in a public bucket (only contact numbers must be logged-in-only; enforced by table RLS). No in-app payments.

- CR posting fix: `my_cr_assignments()` returns snake_case columns, so `src/lib/repo/crs.ts` must map them via `fromRow` before the client uses `instituteId` (otherwise the insert violates RLS with 403 `42501`). Posts use `withNetworkRetry` (network only, once), `saveThenNotify` (push failure never rolls back the save), and specific bilingual errors via `postErrorMessage`. Toasts render above the bottom tab bar with auto-dismiss + close button.
- CR offline banner is an in-flow status element (not a toast), driven by shared `useConnectivity()` (real Supabase reachability probe + online/offline/focus/visibility re-check + one retry). A failed post shows the actual error instead of blaming the network. Message field auto-grows; semester labels use `ordinal()`.

## Class Representatives (CR)

- Migration `20261124000001_cr.sql`: `class_representatives` (super admin + own-institute admin after the role migration) + `class_updates` (CR/student/admin reads by class). RLS + SECURITY DEFINER helpers `current_verified_email`, `is_cr_of`, `is_student_of`, `my_cr_assignments`.
- Super admin assigns CRs by email in Admin Panel → CRs. Only verified emails count. Client keeps an offline cache at `class-updates-v1:*`; posting requires network.
- Student side: home "Class Updates" card, `/updates`, seen marker `class-updates-seen-v1`. CR side: `/cr`.

### Class update expiry (fixed 2026-12-15)

- **The rule:** an update is visible until the END of its `event_date` in Asia/Dhaka
  (`23:59:59.999`), or for 7 days after `created_at` when it has no `event_date`.
  The expiry instant is `public.class_update_expiry(event_date, created_at)`; the
  client mirror is `expiryFor()` in `src/lib/class-updates.ts`. Both must agree —
  change one, change the other.
- **Migrations `20261129000001` / `...002` / `...003`** (all applied to
  `trdefthkfdnchbgshgvk`):
  - `...00001` — `expires_at` becomes `NOT NULL`, the trigger runs on INSERT **and**
    UPDATE, existing `NULL` expiries are backfilled.
  - `...00002` — **corrects a 24-hour off-by-one.** The original trigger used
    `(event_date + 1 day) at 23:59:59`, so an update dated 2026-11-29 expired
    2026-11-30 23:59:59 instead of 2026-11-29 23:59:59. It now uses
    `event_date at 23:59:59`.
  - `...00003` — moves the expiry to `23:59:59.999`, because the read policy uses
    `expires_at > now()` and a plain `23:59:59` would hide the update one second
    early.
- **RLS:** `class updates read` only returns `expires_at > now()` to a **student**
  of that class. The CR of that class, institute admins and super admins still
  read expired rows, which is what the CR page's "Past updates / পুরনো আপডেট"
  section needs.
- **Client:** `useClassUpdates()` filters with `isActive()` — this was the bug.
  The hook used to return every row, so an expired update stayed on Home and on
  `/updates` forever. The banner (`summarizeForBanner()`) was already correct.
- **Re-evaluation without a reload:** `src/hooks/use-now.ts` is one shared clock
  for the whole app — a 60 s tick, an immediate refresh on `focus` /
  `visibilitychange`, and an exact wake-up at the next Dhaka midnight. It always
  re-reads `Date.now()`, never a decremented counter, so it cannot drift.
- **Cache:** `createResource()` takes an optional `prune` that runs on read AND on
  write. `classUpdatesResource()` prunes expired rows, so an expired item can
  never come back from the offline snapshot.
- **Live proof:** `scripts/class-update-seed.sql` + `scripts/class-update-proof.mjs`
  + `scripts/class-update-cleanup.sql`. 11/11 checks passed against the real
  PostgREST API: the student saw only today's and tomorrow's updates, the CR saw
  all three, and a student of another class saw none.

## Teacher accounts

- Admin Panel → Teacher Accounts creates auth users for routine teachers via `create-teacher-account` Edge Function (admin JWT + `institute_admins` check, service key only in Edge secrets). Temporary password is returned once to the admin.
- `teacher_profiles` links `user_id` → routine teacher name; `send-class-reminders` builds a per-teacher pseudo routine from all 8 routines and sends class reminders for their own classes.

## Notices

- `public.notices` (pending/approved/rejected) + `public.notice_sources`: synced by `sync-notices` Edge Function every 10 minutes (`campus-path-notice-sync` cron).
- Approved notices are pushed once (`pushed_at`) to students in that institute; `notices` RLS exposes only approved rows publicly, admins manage all.
- Admin Panel → Notices: add manually, drop a source link, approve/reject/edit/delete. Client keeps an offline copy in `sohoj-notices-v1`.

## Class push reminders

- Edge Function `send-class-reminders` runs every minute via pg_cron (`campus-path-class-reminders`) and sends Web Push to `push_subscriptions`.
- Required Edge Function secrets (names only): `CRON_SECRET` (shared auth), `CRON_DB_KEY` (valid service-role key for PostgREST), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- Vault secret `campus_path_cron_key` must hold the same `CRON_SECRET` value; the cron job reads it from `vault.decrypted_secrets` so no key is stored in `cron.job`.
- Dedupe: `notification_log` unique `(user_id, kind, class_key)` prevents a repeat for the same class/day.
- Debug: call the function with `Authorization: Bearer <CRON_SECRET>` and `?dryRun=1[&now=ISO]` to preview due reminders without sending.

## Verified architecture reference (audited 2026-11-28)

> Everything below was read directly from the code on `main` @ `34c6008`. Where it
> disagrees with an older section above, **this section wins**. Full feature matrix
> in `PROJECT_STATUS.md`.

### Commands and current check status

```sh
npm i && npm run dev        # dev server
npm test                    # Vitest
npx tsc --noEmit            # typecheck
npm run lint                # ESLint + Prettier
npm run build               # production build
npm run icons               # regenerate PWA icons / og-image from public/brand/*.svg
```

| Check              | Result on `34c6008`                                             |
| ------------------ | --------------------------------------------------------------- |
| `npx tsc --noEmit` | **PASS** — exit 0, zero errors                                  |
| `npm test`         | **PASS** — 30 files, 223 tests, all green (~2.6 s)              |
| `npm run lint`     | **PASS** — exit 0, zero problems (after the lint cleanup below) |

Lint breakdown — **now clean**. `npm run lint` exits 0 with no output:

| Rule                                   | Was         | Now | How                                                                                                                                                                                                                                                                                                          |
| -------------------------------------- | ----------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `prettier/prettier`                    | 1280 errors | 0   | `eslint --fix` reformatted 24 hand-written files. `src/integrations/supabase/**` is excluded from this rule **only** — it is CLI-vendor code (`types.ts` is regenerated by `supabase gen types`, so formatting it is churn the next generation would undo). Every other rule still applies to that directory |
| `prefer-const`                         | 1 error     | 0   | The offending `repairNeeded` variable in `supabase/functions/campus-ai/index.ts` was dead code and has since been deleted outright — see "Campus AI assistant quality (Phase 5)"                                                                                                                              |
| `react-refresh/only-export-components` | 7 warnings  | 0   | The shadcn/ui files export a variant helper (`buttonVariants`, `badgeVariants`) or hook (`useFormField`, `useSidebar`) next to the component — the upstream shadcn layout. Scoped off for `src/components/ui/**` and `src/hooks/use-auth.tsx`                                                                |
| `react-hooks/exhaustive-deps`          | 5 warnings  | 0   | Each effect intentionally depends on a narrow stable slice (`profile?.instituteId`, `assignment?.id`, `user?.id`) rather than the whole object, so it does not re-run on unrelated identity changes; `student.tsx` is a mount-only effect by design. Scoped off for those 5 files only                       |

**Both relaxations are scoped by file path, never global.** `react-hooks/exhaustive-deps` and
`react-refresh/only-export-components` still fire everywhere else — verified with a deliberate probe
file, which correctly reported both rules.

**The reformat was proven non-semantic:** for every auto-fixed file, the pre-change version was run
through Prettier with the project config (`.prettierrc`, `printWidth: 100`) and compared against the
post-change file — **byte-identical in every case**. The only intentional semantic change is the
`let` → `const` on `repairNeeded`.

> **Formatting gotcha:** when checking a file's Prettier output outside the repo (e.g. in `/tmp`),
> pass `--config .prettierrc` explicitly — Prettier will not find the project config from outside the
> tree, and the `printWidth: 100` default difference produces false "semantic change" reports.

### Folder map

```
src/
  routes/            TanStack Router file routes (generated tree: src/routeTree.gen.ts)
  components/
    ui/              shadcn/ui primitives
    sohoj/           App screens (AdminPanel, RoutineView, CampusMap, JourneyCard,
                     TeacherDirectory, AskCampusAi, CrAdmin, NoticeAdmin, LiveClasses,
                     QrScannerDialog, QrMaker, Onboarding, ErrorState, ...)
    sohoj/shop/      ProductCard, ShopImage
    brand/           Logo.tsx
  hooks/             use-auth, use-admin-role, use-cr-role, use-class-updates,
                     use-notices, use-connectivity, use-mobile
  lib/               Pure logic + repos
  data/              rpi-cst-routines.ts (single source of truth), rpi-teachers.json,
                     teacher-aliases.ts
  test/              30 Vitest suites
  integrations/
    supabase/        GENERATED - never edit
server/api/          Nitro server routes (notices proxy)
supabase/migrations/ 39 SQL migrations - the real schema
supabase/functions/  5 Edge Functions (Deno)
scripts/             seed-supabase.ts, generate-icons.mjs, teacher scrape helpers
public/              sw.js, manifest.webmanifest, icons/, brand/, sounds/
```

`drizzle/` is a Lovable scaffold only: `drizzle/schema.ts` is intentionally blank and `drizzle/migrations/` holds a single `profiles` migration. **The live schema is `supabase/migrations/`.**

### Routes

`/` (home + lazy AdminPanel dialog + Ask AI) · `/auth` · `/reset-password` · `/student` (journey + reminders) · `/teachers` · `/updates` · `/cr` · `/right-now` (live classes) · `/settings` · `/shop` · `/shop/$productId` · `/shop/new` · `/shop/my` · `/shop/wishlist` · `/shop/requests` · `/shop/inbox`

There is **no `/admin` route** (the admin panel is a dialog inside `/`). `/shop/my` is the seller dashboard — restored, but with **no seller-profile setup step** (that model stays deleted since `b179ac1`).

### Data flow: local cache vs Supabase

`src/lib/cache.ts` implements stale-while-revalidate. `src/lib/resources.ts` declares six resources:

| Resource            | localStorage key           | event                     | seed               |
| ------------------- | -------------------------- | ------------------------- | ------------------ |
| `buildingsResource` | `sohoj-rasta-buildings-v2` | `sohoj:buildings-changed` | code seeds         |
| `roomsResource`     | `sohoj-rasta-locations-v3` | `sohoj:rooms-changed`     | code seeds         |
| `routinesResource`  | `sohoj-rasta-routines-v4`  | `sohoj:routines-changed`  | `DEFAULT_ROUTINES` |
| `teachersResource`  | `sohoj-rasta-teachers-v2`  | `sohoj:teachers-changed`  | `TEACHERS`         |
| `shopFeedResource`  | `sohoj-rasta-shop-feed-v1` | `sohoj:shop-changed`      | `[]`               |
| `adminsResource`    | `sohoj-rasta-admins-v1`    | `sohoj:admins-changed`    | `defaultAdmins()`  |

- Code seeds are **authoritative** for routines and teachers; remote rows can only _add_ admin-created entries (`mergeWithCodeRoutines`, `mergeWithSeedTeachers`).
- `refresh()` no-ops when offline and swallows errors — the last-known cache always survives.
- `set()` writes memory + disk + notifies subscribers at once (optimistic admin edits).
- `startSync()` fires all six refreshes on mount.
- Still local-only: student profile (`sohoj-rasta-student-v1`), auth cache, notify prefs, onboarding flag, notices copy, admin session marker, legacy admin room/building stores.
- `src/lib/storage.ts` (`safeGet`/`safeSet`/`safeRemove`) is the **only** app-level storage access, because in-app browsers can block `localStorage` entirely.

Pure logic lives in `src/lib/*.ts` (no network, no UI); all DB calls live in `src/lib/repo/*.ts`. Repos own row↔model mapping because the generated `types.ts` only knows `profiles`.

### Auth and roles

- Single `AuthProvider` in `src/hooks/use-auth.tsx`; Supabase email/password + Google; display name in `public.profiles` (signup trigger).
- On boot the session is validated with `supabase.auth.getUser()`. A cached session can outlive its JWT; without the check RLS sees an anon user while the UI looks signed in. `TOKEN_REFRESHED` is ignored. Offline falls back to the cached identity (`sohoj-rasta-auth-cache`).
- Roles: **super admin** (`institute_admins.role = 'super_admin'`, seeded with `shovaslks@gmail.com`), **sub admin** (max 2 per institute, enforced by an advisory xact lock in `add_sub_admin`/`remove_sub_admin`), **CR** (`class_representatives`), **teacher** (`teacher_profiles`), **student** (default).
- Client role checks (`use-admin-role.ts`) are **UX only**. RLS and the SECURITY DEFINER helpers (`is_super_admin()`, `is_institute_admin()`, `is_cr_of()`, `is_student_of()`) are the real enforcement.
- **No server-side route guards.** `/cr`, `/student` and `/shop/new` are client-gated with `window.location.replace("/auth?next=...")`; `/updates` is not explicitly gated.

### Environment variables (NAMES ONLY)

Client (local `.env`, must be `VITE_`-prefixed): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_VAPID_PUBLIC_KEY`, `VITE_AI_ENABLED`, `VITE_ROUTINE_OCR_URL`.

`.env` is **local-only and untracked** (`.env*` is gitignored, `.env.example` is committed). Copy the example and fill it in: `cp .env.example .env`. The example holds only: `SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`.

Server / Edge secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; `campus-ai` → `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (all three required, no default model), optional `AI_FALLBACK_BASE_URL`, `AI_FALLBACK_API_KEY`, `AI_FALLBACK_MODEL`, `AI_DAILY_LIMIT` (30), `AI_GLOBAL_DAILY_LIMIT`, `AI_MAX_INPUT_CHARS` (1000), `AI_MAX_TOKENS_CAMPUS` (700), `AI_MAX_TOKENS_GENERAL` (1000), `AI_ENABLED`; local-test only `AI_ALLOW_FIXED_NOW` + `AI_FIXED_NOW`, `AI_ALLOW_TEST_OVERRIDES` + `AI_FORCE_PROVIDER` + `AI_SIMULATE_FAIL_*`; `send-class-reminders` → `CRON_SECRET`, `CRON_DB_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT`; `parse-routine` → `LOVABLE_API_KEY`; Vault secret `campus_path_cron_key` must equal `CRON_SECRET`.

> **A `VITE_`-prefixed service_role key was shipped in the client bundle. The local files are
> fixed; the credential itself still has to be rotated.** Vite inlines every `VITE_`-prefixed var
> into the public JS bundle, so `VITE_SUPABASE_SERVICE_ROLE_KEY` gave anyone who opened DevTools
> full read/write on every table with RLS bypassed. Proof at the time: anon `SELECT` on `feedback`
> returned `200 []`, while the same request with that key returned real rows. The key was never in
> git history and `.env` is gitignored — the exposure is the **deployed bundle**, not the repo.
> The line has been removed from `.env` and `.env.example`, and nothing in source references it.
> **Still outstanding:** (1) reset the key in the Supabase dashboard (Project Settings → API) —
> the JWT has no real expiry, so removing the line does not invalidate it; (2) check that
> `VITE_SUPABASE_SERVICE_ROLE_KEY` is **not** set in Vercel's production environment, or every
> deploy re-introduces the leak; (3) redeploy after rotating so the old bundle stops serving it.
> Then update `CRON_DB_KEY` / `SUPABASE_SERVICE_ROLE_KEY` wherever Edge Functions read them.

### Deploy

**Vercel:** connect the repo; build `npm run build`; set the client env vars above. `vite.config.ts` already sets `nitro: { preset: "vercel", scanDirs: ["server"] }`, so `server/api/notices.get.ts` is picked up automatically.

**Supabase:** `supabase link --project-ref trdefthkfdnchbgshgvk` → `supabase db push --remote --include-all --yes` (migrations in filename order) → `supabase functions deploy` for all five → `supabase secrets set` the names above → enable **pg_cron** + **pg_net** → run the seed script once → add institute admins.

> **Always commit the migration files you push.** `db push` applies them to the database but does
> not commit them to git. A migration that is applied but not committed leaves `main` out of sync
> with the database, and the Supabase Preview check then fails with _"Remote migration versions
> not found in local migrations directory"_ — even though production is healthy and `db push`
> reports "Remote database is up to date". Commit `supabase/migrations/` in the same change that
> pushes it, and check the branch agrees with the database:
>
> ```sh
> diff <(git ls-tree --name-only origin/main supabase/migrations/ \
>         | sed 's|.*/||;s/_.*//' | sort) \
>      <(supabase db query --remote --read-only \
>         "select version from supabase_migrations.schema_migrations order by version;" \
>         --output csv | tail -n +2 | cut -d, -f1 | sort)
> ```
>
> No output means the branch and the database agree.

**After any app-shell change:** bump the cache name in `public/sw.js` (`const CACHE = "campus-path-v16"` → next). Currently **v16**.

<!-- AGENT-SKILLS:BEGIN -->

## Skills to use going forward

These skills are installed in this codebase (`.claude/skills/`) and enabled as
project-scoped plugins in `~/.claude/plugins/installed_plugins.json`. Use them:

- **graphify** — treat any question about this codebase, its architecture, file
  relationships, or project content as a graphify query first. Turn code/docs
  into a persistent knowledge graph, then query/path/explain. Prefer it over
  ad-hoc grepping when the question is broad or cross-file.
- **ponytail** — default mode for coding tasks (write/fix/refactor/review/pick
  dependencies): smallest change that fully solves the task, YAGNI, stdlib
  first, no unrequested abstractions, and a reply a busy human reads once.
  Levels: lite / full / ultra. Also use `ponytail-review` for code review and
  `ponytail-audit` for whole-repo quality/bloat audits.
- **context-optimizer** (skills: `cco`, `token-check`, `doc-digest`,
  `fresh-start`, `sharpen-prompt`, `project-context`) — use when the user asks
  about session cost, context size, token usage, long documents, handoffs to a
  new chat, prompt sharpening, or reusable project context. Prefer digesting
  long inputs instead of pasting them whole into context.

<!-- AGENT-SKILLS:END -->
