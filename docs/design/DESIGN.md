# Campus Path — Design System

**Status:** Phase A proposal. No application UI code has changed yet.
**Branch:** `redesign`
**Product:** Campus Path — "Find your way on campus" / "ক্যাম্পাসে নিজের পথ খুঁজে নিন"

This document is the contract for Phases B–F. Every token, breakpoint and pattern here is
derived from the audited repository, not from a generic template. Contrast ratios are
computed by `scripts/design-contrast.mjs`; font metrics by `scripts/font-metrics.mjs`.

---

## 0. What the audit found (evidence)

Audit harness: `scripts/ui-audit.mjs` (dev-only, uses `playwright-core` + Chromium).
Output: `ui-review/A/audit.json` and `ui-review/A/*.png` (gitignored).
266 captures across 20 screens × 7 viewports × light/dark.

### 0.1 The desktop problem, quantified

Main content width (px) measured from the DOM at each viewport:

| Screen | 390 | 768 | 1280 | 1440 | 1920 | 2560 | Widest |
|---|---|---|---|---|---|---|---|
| home | 358 | 672 | 672 | 672 | 672 | 672 | 672 |
| account + all 5 settings | 358 | 672 | 672 | 672 | 672 | 672 | 672 |
| auth-signin | 390 | 512 | 512 | 512 | 512 | 512 | 512 |
| right-now | 358 | 720 | 1024 | 1024 | 1024 | 1024 | 1024 |
| teachers | 358 | 720 | 1024 | 1024 | 1024 | 1024 | 1024 |
| **updates** | 358 | 448 | 448 | 448 | 448 | 448 | **448** |
| **cr** | 358 | 448 | 448 | 448 | 448 | 448 | **448** |
| **shop-browse** | 390 | 448 | 448 | 448 | 448 | 448 | **448** |
| **shop-new / my / wishlist / inbox / requests** | 358–390 | 448 | 448 | 448 | 448 | 448 | **448** |

**Root cause:** width caps are hard-coded per route and stop growing past 1024px.
At 2560×1440 the Shop browse screen occupies **448 of 2560px (17.5%)** — 2112px of empty
space. This is not a styling nit; it is a missing layout system.

The caps live in the routes and components themselves:

- `src/routes/index.tsx:587` — `md:max-w-3xl lg:max-w-5xl`
- `src/routes/teachers.tsx:21`, `src/routes/right-now.tsx:20` — `lg:max-w-5xl`
- `src/routes/updates.tsx:42`, `src/routes/cr.tsx:21` — `max-w-md` only
- `src/routes/shop.index.tsx:242`, `shop.my.tsx:254`, `shop.new.tsx:258`,
  `shop.inbox.tsx:21`, `shop.$productId.tsx:201`, `shop.wishlist.tsx` — `max-w-md` only
- `src/components/sohoj/AccountShell.tsx:33` — `md:max-w-2xl`

`max-w-md` = 448px, `md:max-w-2xl` = 672px, `lg:max-w-5xl` = 1024px. These three caps
explain every number in the table.

### 0.2 Accessibility findings

- **370 undersized touch targets** on `/teachers` alone. Cause: `TeacherDirectory.tsx`
  renders phone/email as `text-[10px]` chips with `py-0.5` (≈20px tall) — roughly 12–20px
  below the 44px minimum.
- Small targets on every other screen too (2–11 each): `Sign out`, `Language: বাংলা`,
  `Back to home`, `Refresh`, `Back to account`, `Reload`.
- **9 icon-only buttons with no accessible name** across `settings-class`,
  `settings-notifications`, `shop-browse`, `shop-my`, `shop-wishlist` — the toggle switches
  (`peer inline-flex h-5 w-9`) and a filter control.
- No horizontal overflow and no console errors on any audited screen — the current layout
  is stable, just too narrow.

### 0.3 Brand and typography findings

- **"Development By Siratun Jannat Shova" appears twice**, both in
  `src/components/sohoj/LandingPage.tsx` (lines 66 and 86). It is the centred header
  block on desktop and a duplicate strip on mobile.
- **"One sohoj path."** in `LandingPage.tsx:101` — leftover brand.
- Remaining `sohoj` occurrences are internal (localStorage keys, the `SOHOJ1|…` QR
  payload format, a CSS attribute selector, directory name `components/sohoj/`). They are
  **not** user-facing and will not be renamed in this redesign — see §14.
- **Fonts are not self-hosted.** `src/routes/__root.tsx:112-117` preconnects to
  `fonts.googleapis.com` and loads `DM Sans`, `Hind Siliguri` and `Sora` from the CDN.
  This contradicts the offline-PWA requirement and adds a third-party connection to every
  page load. There are **zero `.woff2` files in the repo**.
- The landing page has **no sticky header, no navigation links, no FAQ, no "How it works"**
  and no footer links — only a logo, two buttons and a copyright line.
- `Sora` is loaded but only used for `--font-display`; the landing h1 uses it. `DM Sans`
  is the body face.

### 0.4 Route inventory — public vs signed-in

Public (no auth): `/` (landing), `/auth`, `/reset-password`.
Everything else requires a session and redirects to `/auth`.

| Route | Purpose | Public |
|---|---|---|
| `/` | Landing page | ✅ |
| `/auth` | Sign in / sign up / forgot | ✅ |
| `/reset-password` | Password reset | ✅ |
| `/` (signed-in) | Home — timeline, journey, live classes | 🔒 |
| `/right-now` | Right now on campus | 🔒 |
| `/teachers` | Teacher directory | 🔒 |
| `/updates` | Notices / updates | 🔒 |
| `/cr` | Class representative panel | 🔒 |
| `/shop` | Shop browse | 🔒 |
| `/shop/$productId` | Product detail | 🔒 |
| `/shop/new` | New listing (seller) | 🔒 |
| `/shop/my` | My listings | 🔒 |
| `/shop/wishlist` | Wishlist | 🔒 |
| `/shop/inbox` | Seller inbox | 🔒 |
| `/shop/requests` | Purchase requests | 🔒 |
| `/student` | Account Center | 🔒 |
| `/settings` | Settings index | 🔒 |
| `/settings/profile` | Profile | 🔒 |
| `/settings/class` | Class details | 🔒 |
| `/settings/notifications` | Notification preferences | 🔒 |
| `/settings/appearance` | Language + theme | 🔒 |
| `/settings/about` | About | 🔒 |
| Admin panel | Overlay on `/` (`AdminPanel.tsx`) | 🔒 (admin) |
| Campus AI | Dialog on `/` (`AskCampusAi.tsx`) | 🔒 |

---

## 1. Design principles

1. **Calm, not busy.** A student opens this between classes. One primary idea per screen.
   Supporting content is quieter, not louder. Chrome (nav, headers) recedes; content leads.
2. **The next class is the protagonist.** "Where am I now", "where next", "when do I leave"
   get the largest type and the strongest hierarchy. Everything else is reference material.
3. **Honest about state.** Empty, loading, offline and error states are first-class, in both
   languages, and never show a blank rectangle.
4. **Bilingual by construction.** Every user-facing string exists in English and Bangla from
   the start. The language toggle is a global, persistent control. Bangla gets more line
   height and its own size scale — it is not a translated afterthought.
5. **Dense but calm.** Desktop may show more, but never louder. Information density comes
   from layout and alignment, not from more colour or more borders.
6. **Familiar, not novel.** Standard controls with standard behaviour. A student should never
   have to learn the interface. Innovation is allowed in layout, not in interaction cost.
7. **One system, everywhere.** Same tokens, same radius, same type scale, same focus ring
   on all 24 screens. Inconsistency is a defect, not a per-screen choice.
8. **Fast on a mid-range phone.** No new runtime dependency, no heavy animation library, no
   layout shift, images sized, below-the-fold content lazy.

---

## 2. Brand usage

### 2.1 Marks

| Asset | Use |
|---|---|
| `public/brand/campus-path-icon.svg` | App icon, favicon source, 32–72px |
| `public/brand/campus-path-logo-light.svg` | Full lockup on the **dark** landing header (light-coloured wordmark) |

`src/components/brand/Logo.tsx` is the single rendering point (`variant="icon" | "full"`,
`size`, `showTagline`). No screen may inline an SVG copy of the logo.

### 2.2 Palette

Base brand colours, fixed:

| Token | Hex | Role |
|---|---|---|
| `navy` | `#0B1F3A` | Primary ink, dark surfaces, dark-mode background |
| `navy-mid` | `#14365F` | Light-mode primary, headers |
| `navy-deep` | `#081628` | Landing background, text on gold |
| `gold` | `#C9962F` | Accent, primary CTA background |
| `gold-light` | `#F6D98A` | Accent on dark, hover state |
| `ice` | `#9FD8E6` | Dark-mode primary, links on navy, secondary accent |
| `white` | `#FFFFFF` | Light surface |

**Rules**

- Gold is an **accent and CTA colour, never a text colour on white.** `#C9962F` on white is
  2.66:1 — it fails WCAG AA. Gold buttons always carry `#081628` text (6.82:1).
- `#F6D98A` is the only gold allowed on dark backgrounds.
- Navy and gold are the only brand colours. Emerald/amber/red already exist in
  `styles.css` for **semantic** states only (success, warning, danger) — never decorative.
- The landing page keeps its dark navy canvas. The signed-in app uses light/dark themes.

### 2.3 Voice

Short, plain, and in the student's own register. Bengali first where the audience is
Bengali-speaking; English is the support line, not a lesser translation.

Banned: "One sohoj path.", "Development By Siratun Jannat Shova", "seamless",
"revolutionise", "unlock your potential", exclamation marks in system messages.

---

## 3. Colour tokens

Semantic tokens only in components. Raw brand hex is allowed only in the landing page's
own stylesheet, and in the token definitions themselves.

### 3.1 Light

| Token | Hex | Contrast | Verified against |
|---|---|---|---|
| `--background` | `#F6F8FB` | — | — |
| `--surface` | `#FFFFFF` | — | — |
| `--surface-raised` | `#FFFFFF` | — | — |
| `--border` | `#D8E0EA` | 1.25:1 | background (decorative) |
| `--border-strong` | `#7E91A8` | **3.23:1** | surface — passes UI-component 3:1 |
| `--text` | `#0B1F3A` | **15.53:1** | background |
| `--text-muted` | `#4A5A70` | **6.61:1** | background |
| `--primary` | `#14365F` | **11.46:1** | background |
| `--primary-foreground` | `#FFFFFF` | **12.19:1** | primary |
| `--accent` | `#C9962F` | 2.66:1 | surface — decorative only, never text |
| `--accent-foreground` | `#081628` | **6.82:1** | accent |
| `--accent-text` | `#6B4E10` | **7.25:1** | background — gold-toned *text* |
| `--success` | `#0F6B4F` | **6.10:1** | background |
| `--success-soft` | `#E4F5EE` | **5.75:1** | success text on it |
| `--warning` | `#8A5A06` | **5.57:1** | background |
| `--warning-soft` | `#FDF3DF` | **5.38:1** | warning text on it |
| `--danger` | `#A32A22` | **6.78:1** | background |
| `--danger-soft` | `#FBEAE8` | **6.19:1** | danger text on it |
| `--info` | `#14586F` | **7.43:1** | background |
| `--info-soft` | `#E4F2F7` | **6.91:1** | info text on it |

### 3.2 Dark

| Token | Hex | Contrast | Verified against |
|---|---|---|---|
| `--background` | `#0B1F3A` | — | — |
| `--surface` | `#11294A` | — | — |
| `--surface-raised` | `#16325A` | — | — |
| `--border` | `#25456E` | 1.70:1 | background (decorative) |
| `--border-strong` | `#4E77AE` | **3.18:1** | surface — passes 3:1 |
| `--text` | `#F1F5FA` | **15.09:1** | background |
| `--text-muted` | `#B4C4D8` | **9.30:1** | background |
| `--primary` | `#9FD8E6` | **10.57:1** | background |
| `--primary-foreground` | `#081628` | **11.63:1** | primary |
| `--accent` | `#F6D98A` | **10.56:1** | surface |
| `--accent-foreground` | `#081628` | **13.16:1** | accent |
| `--success` | `#6FD3A8` | **9.09:1** | background |
| `--warning` | `#F0C173` | **9.90:1** | background |
| `--danger` | `#F09A90` | **7.65:1** | background |
| `--info` | `#9FD8E6` | **10.57:1** | background |

**Result: 0 WCAG AA failures** in both themes (run `node scripts/design-contrast.mjs`).

### 3.3 Focus ring

`outline: 2px solid var(--focus); outline-offset: 2px` — `#14365F` in light (11.46:1 on
background, 12.19:1 on surface), `#9FD8E6` in dark (10.57:1 / 9.33:1). Never `outline: none`
without a replacement.

---

## 4. Typography

### 4.1 Families

| Role | Family | Weights | Source |
|---|---|---|---|
| Latin | **Inter** | 400, 500, 600, 700 | Self-hosted `.woff2`, variable file |
| Bangla | **Noto Sans Bengali** | 400–700 (variable) | Self-hosted `.woff2` |
| Display (Latin only) | **Inter** 600/700 | — | Replaces `Sora` |

**Decision: Inter + Noto Sans Bengali.**

Measured with `scripts/font-metrics.mjs` against real rendered Bengali:

| Family | Headline em-width | Body em-width | Bengali file |
|---|---|---|---|
| Hind Siliguri (current) | 11.165 | 19.531 | ~40 KB/weight (4 static files) |
| **Noto Sans Bengali** | 12.187 | 20.875 | **108 KB, one variable file** |
| Anek Bangla | 11.883 | 20.654 | 150 KB, one variable file |

Noto Sans Bengali was chosen because its forms are the most neutral and legible at UI
sizes, it has the widest language coverage of the three, and it ships as a single variable
file — 108 KB covers every weight instead of 4 × 40 KB. Anek Bangla was the runner-up and
is a fine display face; its larger file and more geometric forms felt less at home beside
Inter's quiet neutrality. Hind Siliguri is being dropped, not because it is bad but
because Noto is more consistent at small sizes and the variable file is simpler to serve.

Inter replaces `DM Sans` (visually very close, better hinting at small sizes) and `Sora`
(display — Sora's wide geometric caps do not sit well next to Bengali text).

**Font stack**

```css
--font-latin: "Inter", "Noto Sans Bengali", ui-sans-serif, system-ui, sans-serif;
--font-bangla: "Noto Sans Bengali", "Inter", ui-sans-serif, system-ui, sans-serif;
```

The Bangla family must be **first** for Bangla text, because Inter has no Bengali subset
and would otherwise be used for Latin characters inside a Bangla paragraph, producing two
different x-heights in one line.

### 4.2 Self-hosting requirements

- `public/fonts/inter-latin.woff2` (variable, ~38 KB) — Latin subset only.
- `public/fonts/noto-bangla-bengali.woff2` (variable, ~108 KB) — Bengali subset only.
- `font-display: swap`.
- `unicode-range` on each face so a Bangla page does not download the Latin file and vice
  versa.
- **Preload only two files**: `inter-latin.woff2` (400) and `noto-bangla-bengali.woff2`
  (400) — the two critical body weights.
- No `fonts.googleapis.com` / `fonts.gstatic.com` request anywhere. Remove the two
  `<link>` preconnects and the stylesheet link from `src/routes/__root.tsx`.
- Because the Bangla file is a variable font, one `@font-face` per subset covers all
  weights — `font-weight: 100 900`.

### 4.3 Size scale

| Token | Latin px | Bangla px | Line height (Latin / Bangla) | Use |
|---|---|---|---|---|
| `--text-2xs` | 11 | 12 | 1.4 / 1.6 | Legal, timestamps |
| `--text-xs` | 12 | 13 | 1.4 / 1.6 | Metadata, chips, table headers |
| `--text-sm` | 14 | 15 | 1.5 / 1.6 | **Default body**, list rows, secondary buttons |
| `--text-base` | 16 | 17 | 1.6 / 1.75 | Long-form body, page intro |
| `--text-lg` | 18 | 20 | 1.5 / 1.7 | Card titles, section headings |
| `--text-xl` | 20 | 22 | 1.4 / 1.7 | Page headings (mobile) |
| `--text-2xl` | 24 | 26 | 1.35 / 1.7 | Page headings (desktop) |
| `--text-3xl` | 30 | 32 | 1.3 / 1.65 | Section headings, stat numbers |
| `--text-4xl` | 40 | 42 | 1.15 / 1.5 | Hero (mobile) |
| `--text-5xl` | 52 | 54 | 1.1 / 1.45 | Hero (desktop) |
| `--text-6xl` | 68 | 70 | 1.05 / 1.4 | Landing hero (desktop only) |

Bangla needs **~1.6 line height** as specified, and slightly larger sizes because Bengali
glyphs carry more vertical detail at the same nominal size.

### 4.4 Weights

`400` body · `500` labels and buttons · `600` headings and emphasis · `700` reserved for
the hero and key numbers. No weights above 700.

### 4.5 Rules

- Sentence case for headings in both languages. No ALL-CAPS in Bangla (it is illegible);
  small caps are allowed only for Latin eyebrow labels at `--text-2xs`.
- Maximum measure: **65 characters** for Latin, **45 for Bangla** (Bangla runs wider).
  Body text gets `max-width: 65ch`.
- Tabular numbers for times and counts: `font-variant-numeric: tabular-nums`.
- Truncation is a last resort. If a label does not fit, the **label changes**, not the
  font size.

---

## 5. Spacing, radius, elevation, motion

### 5.1 Spacing — 4px base

`--space-1: 4` · `2: 8` · `3: 12` · `4: 16` · `5: 20` · `6: 24` · `8: 32` · `10: 40` ·
`12: 48` · `16: 64` · `20: 80` · `24: 96`

Layout rhythm: page gutter `4` (16px) phone → `6` (24px) tablet → `8` (32px) laptop →
`12` (48px) desktop. Section gaps `10`–`16`.

### 5.2 Radius

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 6px | Chips, tags, small inputs |
| `--radius-md` | 10px | Buttons, inputs, badges |
| `--radius-lg` | 14px | Cards, list rows |
| `--radius-xl` | 20px | Panels, sheets, modals |
| `--radius-2xl` | 28px | Large feature cards |
| `--radius-full` | 9999px | Pills, avatars, icon buttons |

The current app mixes `rounded-xl`, `rounded-2xl`, `rounded-3xl` and `rounded-[1.75rem]`
arbitrarily — that inconsistency is one of the reported problems. The rule: **one radius
per component role**, defined above.

### 5.3 Elevation

| Token | Light | Dark | Use |
|---|---|---|---|
| `--shadow-none` | none | none | Flat surfaces on the page background |
| `--shadow-card` | `0 1px 2px rgb(11 31 58 / .05), 0 10px 28px -14px rgb(11 31 58 / .22)` | same, `rgb(0 0 0 / .40)` | Resting cards |
| `--shadow-raised` | `0 2px 4px rgb(11 31 58 / .06), 0 18px 40px -18px rgb(11 31 58 / .28)` | `rgb(0 0 0 / .50)` | Hover, sticky headers, popovers |
| `--shadow-float` | `0 28px 60px -24px rgb(11 31 58 / .45)` | `rgb(0 0 0 / .60)` | Bottom nav, sheets, modals |

Shadows are for **layers**, not decoration. In dark mode, elevation is also communicated by
a lighter surface colour (`--surface-raised`) because shadows alone are nearly invisible
on navy.

### 5.4 Motion

| Token | Duration | Easing | Use |
|---|---|---|---|
| `--duration-instant` | 80ms | `ease-out` | Hover, focus, press |
| `--duration-fast` | 140ms | `cubic-bezier(.2,.8,.2,1)` | Chips, tabs, tooltips |
| `--duration-base` | 220ms | `cubic-bezier(.2,.8,.2,1)` | Panels, sheets, toasts |
| `--duration-slow` | 320ms | `cubic-bezier(.2,.8,.2,1)` | Page transitions |

Only `transform` and `opacity` are animated. No animation library is added. Every
animation is wrapped in `@media (prefers-reduced-motion: reduce)` and collapses to
`duration: 1ms`. `prefers-reduced-motion` also disables the existing `animate-rise`
entrance and the pulsing QR ring.

---

## 6. Iconography

- **lucide-react only** (already the repo standard). No second icon set.
- Stroke width **1.75** for UI icons, **2** for the small 16px inline icons in dense rows.
- Sizes: `16` (inline with text), `20` (buttons, list rows), `24` (section headers),
  `32` (feature tiles), `40`+ (empty states).
- **Every icon-only button gets `aria-label`.** The 9 currently-unnamed buttons are the
  Phase C/D fix.
- Icons are decorative by default (`aria-hidden="true"`); the accessible name comes from
  the button's `aria-label` or its text content.
- Icons never carry meaning alone — a bell icon beside "Class reminders" is redundant but
  harmless; an icon *instead of* a label is not.
- Filled variants only for the selected navigation state, never for both states at once.

---

## 7. Layout system

### 7.1 Breakpoints

Tailwind's defaults are already in use. The design adds meaning to them:

| Name | Range | Container max | Grid | Navigation |
|---|---|---|---|---|
| Phone | < 640px | full + 16px gutter | 4 col, 8px gap | Bottom tab bar |
| Tablet | 640–1023px | full + 24px gutter | 8 col, 16px gap | Compact left rail (72px) |
| Laptop | 1024–1439px | 1024px | 12 col, 20px gap | Collapsible left sidebar (240px) + top bar |
| Desktop | 1440–1919px | **1280px** | 12 col, 24px gap | Sidebar (256px) + top bar |
| Wide | ≥ 1920px | **1440px** | 12 col, 24px gap | Sidebar (256px) + top bar |

**The container never stretches.** At 2560px the content column is 1440px wide, centred,
with the background filling the rest. The current app's 448px column is the bug this
replaces.

```css
--container-app: 1280px;   /* laptop + desktop */
--container-wide: 1440px;  /* ≥1920px */
--container-text: 720px;   /* long-form only */
```

### 7.2 Grid

12 columns, `gap` 20px (laptop) / 24px (desktop). Common spans:

- Page header: 12
- Primary column: 8 · Secondary column: 4 (gap 24px)
- Card grid: 3 or 4 across (Shop, Teachers), 2 across (tablet)
- Stat tiles: 4 across
- Form content: max 6 columns

### 7.3 Page header pattern

Every signed-in page starts with the same header, in both languages:

```
┌────────────────────────────────────────────────────────────┐
│ ← Back (mobile only)                    [search] [install] [account]
│ Page title — English                             24/26
│ Supporting line — Bangla or context           16/17 muted
└────────────────────────────────────────────────────────────┘
```

- Phone: back link, then title, then subtitle. No top bar.
- Tablet/desktop: top bar (breadcrumb + global search + install + account menu), then the
  title block inside the content column.
- The title block is **not** sticky on desktop — only the top bar is.

### 7.4 The app shell

```
Phone (<640)                    Laptop/desktop (≥1024)
┌──────────────────┐            ┌────────┬─────────────────────────────┐
│                  │            │        │ ▓ Top bar: search · install · account │
│   content        │            │        ├─────────────────────────────┤
│                  │            │ Side   │                             │
│                  │            │ bar    │      content (max 1280px)    │
│                  │            │ (240)  │                             │
├──────────────────┤            │        │                             │
│  ⌂  ✦  ▣  ⊙  ☺  │            │        │                             │
│  bottom nav      │            └────────┴─────────────────────────────┘
└──────────────────┘
```

- Sidebar: app mark, section links, and (for admins) the Admin entry. Collapsible to a
  72px icon rail; the collapsed state is remembered in `localStorage`.
- Top bar: global search, install button, account menu with theme + language.
- **Modals become side sheets on ≥1024px** (`Sheet` component, right-aligned, 420px wide).
  Dialogs stay for confirmations.
- The bottom nav **must not render** at ≥640px. `GlobalTabBar` currently renders at every
  width — Phase B fixes this.

---

## 8. Navigation model per breakpoint

| Breakpoint | Primary nav | Secondary | Account | Search |
|---|---|---|---|---|
| Phone | Bottom tab bar (5–6 items, ≥44px tall targets) | — | Tab item | In-page search field |
| Tablet | Compact left rail (icons + labels, 72px) | — | Rail item | Top bar icon |
| Laptop | Left sidebar, collapsible | — | Top-bar avatar menu | Top bar field |
| Desktop | Left sidebar 256px, fixed | — | Top-bar avatar menu | Top bar field |

Current bottom-tab items: Home · Feedback · Shop · CR · Profile · Admin (admin only).
Desktop sidebar reuses these, grouped: **Main** (Home, Shop, Teachers, Right now),
**Updates** (Updates, CR), **You** (Profile, Settings), **Admin**.

**Modals → side sheets** on desktop. **Toasts** stay bottom-right on desktop, bottom-centre
above the tab bar on phone.

---

## 9. Component inventory

### 9.1 Restyle (exists in `src/components/ui/`, shadcn + Radix)

| Component | Change |
|---|---|
| `button` | New sizes: `sm` 32/h, `md` 40/h, `lg` 48/h. Min touch target 44×44 for any tappable button on phone (padding compensates). Variants: `primary` (navy), `accent` (gold + navy text), `secondary`, `outline`, `ghost`, `danger`, `link`. |
| `input` / `textarea` | 44px min height on phone, 40px desktop. `--border-strong` border, 2px focus ring. |
| `card` | `--surface`, `--border`, `--radius-lg`, `--shadow-card`. Hover lift only on desktop. |
| `badge` / `chip` | Min height 24px for chips, 20px for badges. Never <12px text. |
| `tabs` | Underline on desktop, pill on mobile; 44px tall. |
| `dialog` | Becomes a `Sheet` on ≥1024px. |
| `sheet` | Right side, 420px, `--radius-xl`. Used for product detail, teacher detail, filters. |
| `table` | Dense admin tables, sticky header, zebra off, 44px row height. |
| `skeleton` | No shimmer on low-end devices; use a static pulse. Never a full-screen spinner. |
| `switch` | 44×26 visual, 44px hit area via padding. **Needs `aria-label`** (currently missing). |
| `avatar` | 40px default, ring on focus, initials fallback. |
| `dropdown-menu` / `select` | Same trigger as buttons; keyboard-complete. |
| `toast` (sonner) | Position bottom-right on desktop; bottom-centre above nav on phone. |
| `input-otp`, `calendar`, `carousel`, `chart`, `command` | Present in the repo but **not used**; leave untouched or remove if unused. `command` exists → a command palette is technically possible, but it is **not** in scope for this redesign (avoid scope creep). |

### 9.2 Build (new)

| Component | Purpose |
|---|---|
| `PageHeader` | Title + subtitle + actions, responsive. |
| `AppShell` | Sidebar + top bar + content container; owns the responsive nav switch. |
| `Sidebar` | Nav links, groups, collapse toggle, active state. |
| `TopBar` | Search, install, account menu, breadcrumb. |
| `StatTile` | Number + label + optional delta, used on Home and Admin. |
| `ListRow` | Standard list row: 64px min height, icon, 2 lines, trailing control. |
| `EmptyState` | Inline SVG illustration + title + description + optional action. |
| `ErrorState` | Already exists — restyle, and add a Bangla string. |
| `SkeletonRow` / `SkeletonCard` | Purpose-built shapes, not generic blocks. |
| `SegmentedControl` | Replaces the ad-hoc pill tabs on Shop. |
| `FilterSidebar` | Shop filters, collapses to a sheet on tablet. |
| `FocusRing` | A shared class, not a component. |

### 9.3 Illustrations and empty states (inline SVG only)

| Situation | Illustration | Message (EN) |
|---|---|---|
| No routine set | Calendar with a pencil | "Set your class to see your week" |
| No classes today | Sun / empty timetable | "No classes today — enjoy the break" |
| No location found | Magnifier over a map | "We couldn't find that room" |
| No teachers match | Filter funnel | "No teachers match these filters" |
| Empty shop | Tag on a shelf | "Nothing here yet" |
| Empty wishlist | Heart outline | "Your wishlist is empty" |
| Offline | Cloud with a slash | "You're offline — showing saved data" |
| Shop request sent | Envelope with a check | "Request sent to the seller" |

All illustrations: current colour, `stroke-width 1.75`, 96–160px, `aria-hidden="true"`,
with the message as real text.

---

## 10. Microcopy guidelines

**Rules**

- One idea per sentence. Prefer 4–8 words.
- Address the student directly: "Set your class", not "You should set your class".
- No exclamation marks in system states.
- Always show what happened and what to do next.
- Errors say what failed, then offer an action.
- Never show a raw error code without a human sentence.

**Examples**

| Context | English | বাংলা |
|---|---|---|
| Empty routine | Set your class to see your week | ক্লাস সেট করলে আপনার সপ্তাহ দেখা যাবে |
| Offline banner | You're offline — showing saved data | আপনি অফলাইন — সংরক্ষিত তথ্য দেখানো হচ্ছে |
| Route ready | Leave by 9:24 to reach class on time | সময়মতো পৌঁছাতে ৯:২৪ তারিখে বের হন |
| Shop empty | Nothing here yet | এখানে এখনো কিছু নেই |
| Save failed | Couldn't save. Check your connection and try again. | সংরক্ষণ করা যায়নি। সংযোগ দেখে আবার চেষ্টা করুন। |
| Loading | Loading your week… | আপনার সপ্তাহ লোড হচ্ছে… |

---

## 11. Per-screen wireframes

### 11.1 Home

**Phone**
```
┌──────────────────────────┐
│ সোমবার · ১২ জানুয়ারি    │ ← page header (compact)
│ RGPIT · কম্পিউটার       │
├──────────────────────────┤
│ ╭──────────────────────╮ │
│ │ এখন ক্লাস             │ │ ← NOW card (primary)
│ │ কম্পিউটার নেটওয়ার্ক │ │
│ │ রুম ২৩০২ · বিল্ডিং ২ │ │
│ │ ১০:৩০ – ১১:১৫        │ │
│ ╰──────────────────────╯ │
│ ╭──────────────────────╮ │
│ │ পরবর্তী ক্লাস          │ │ ← Journey card
│ │ হাঁটতে ৬ মিনিট        │ │
│ │ ৯:২৪ তারিখে বের হিন   │ │
│ │ [ ধাপে ধাপে দেখুন ]   │ │
│ ╰──────────────────────╯ │
│ ── আজকের রুটিন ──────── │
│ [ক্লাস কার্ড] [ক্লাস কার্ড]│
│ ── ক্লাস আপডেট ───────── │
│ [আপডেট কার্ড]           │
│ ── এখন ক্যাম্পাসে ─────── │
│ [আইকন] [আইকন] [আইকন]    │
├──────────────────────────┤
│  ⌂   ✦   ▣   ⊙   ☺       │ ← bottom nav
└──────────────────────────┘
```

**Desktop (≥1024)**
```
┌────────┬──────────────────────────────────────────────────────────┐
│        │ ▓ Top bar: search · install · account                    │
│ Side   ├──────────────────────────────────────────────────────────┤
│ bar    │ Home · সোমবার ১২ জানুয়ারি                               │
│        │ ┌────────────────────────────────┬─────────────────────┐ │
│        │ │ এখন ক্লাস (span 8)             │ ক্লাস আপডেট (span 4)│ │
│        │ │  বড় কার্ড, পূর্ণ প্রস্থ       │  ┌───────────────┐  │ │
│        │ ├────────────────────────────────┤  │ update card   │  │ │
│        │ │ পরবর্তী ক্লাস যাত্রা (span 8)  │  └───────────────┘  │ │
│        │ │  leave-at + walking time       │  ┌───────────────┐  │ │
│        │ │  [ধাপে ধাপে]                   │  │ update card   │  │ │
│        │ ├────────────────────────────────┤  └───────────────┘  │ │
│        │ │ আজকের রুটিন টাইমলাইন (span 8)  ├─────────────────────┤ │
│        │ │  09:00 ──── 10:30 ──── 12:00 │ এখন ক্যাম্পাসে       │ │
│        │ │  │ now │                      │  (live list)        │ │
│        │ │  ▼ "now" line                ├─────────────────────┤ │
│        │ ├────────────────────────────────┤ দ্রুত কাজ           │ │
│        │ │ শপ · স্ক্যান · ম্যাপ          │  [quick actions]    │ │
│        │ └────────────────────────────────┴─────────────────────┘ │
└────────┴──────────────────────────────────────────────────────────┘
```

### 11.2 Routine

**Phone** — day timeline, vertical, "now" line between entries.
**Desktop** — week grid, 5–7 columns × time rows, "now" line across the grid, today's
column highlighted; a day list on the right for mobile parity.

### 11.3 Journey (Next Class)

**Phone** — stacked: subject → room → leave-at → walking steps (accordion).
**Desktop** — two columns: left = route steps as a numbered vertical timeline; right =
sticky summary card (subject, teacher, room, leave-at, distance) + action buttons.

### 11.4 Teachers

**Phone** — search field, filter chips, single-column cards, detail in a full-screen sheet.
**Desktop** — search + filter sidebar (left), results in a 3-column card grid or a dense
table (right); clicking a teacher opens a **side sheet** with contact details and that
teacher's schedule.

### 11.5 Campus Map / Rooms / QR

**Phone** — map fills the screen; a draggable bottom sheet lists buildings/rooms.
**Desktop** — **map-first split view**: map on the left (60%), building list and detail
panel on the right (40%). Room search and QR scanner sit in the top bar.

### 11.6 Shop

**Phone** — search, category chips, single-column product cards, filter button opens a
sheet.
**Desktop** — **filter sidebar (240px) + 4–5 column product grid**. Product detail is
**two columns: gallery left, sticky info right** (price, seller, condition, actions).

### 11.7 Account

**Phone** — a settings **list**: avatar + name at top, then grouped rows (Class, Notifications, Appearance, About, Sign out). Tapping a row pushes a nested route.
**Desktop** — **two-pane settings**: left = the settings list (240px), right = the selected
panel (max 720px). The nested routes keep working; the desktop layout renders the same
routes side by side.

### 11.8 CR / Updates

**Phone** — list of notices/updates, compose button for CRs.
**Desktop** — two-pane: list on the left, selected notice in a reading pane on the right.
CR tools in a right rail.

### 11.9 Admin

**Phone** — tab bar (Overview · Teachers · Rooms · Notices · Shop · Feedback · Stats) and a
single-column dense list.
**Desktop** — **dense sortable tables with proper sub-navigation**: a sub-nav row above the
table, sticky table header, sortable columns, filter row, and the row action in a trailing
menu. Overview shows 4 stat tiles.

### 11.10 AI chat

**Phone** — full-screen dialog, messages list, sticky composer.
**Desktop** — right-side sheet, 480px, so the underlying page stays visible.

### 11.11 Auth (sign-in / sign-up / reset)

**Phone** — single column: brand header block, then the form card overlapping upward.
**Desktop** — **split layout**: left 45% = brand panel on the navy background with the
tagline and the product mockup; right 55% = the form, vertically centred, max 400px wide.
A language switch sits in the top-right corner of the form panel.

### 11.12 Landing page

**Phone** — sticky compact header (logo + one CTA) → hero (headline, sub, 2 CTAs) → mockup
card → feature list → how it works → FAQ → final CTA → footer.
**Desktop** — sticky header with anchor links → hero in 2 columns (copy | mockup) → problem
strip → 4-up features → 3-step "how it works" → CR/admin section → FAQ (2 columns) →
final CTA → footer with 4 columns.

---

## 12. Landing page spec

### 12.1 Structure

1. **Sticky header** — logo (icon + wordmark), anchor links (Features, How it works, For
   CRs and admins, FAQ), **Install** button, and the primary
   **"Continue with Google" / "Google দিয়ে শুরু করুন"** button.
2. **Hero** — Bangla headline with an English support line, one primary CTA
   ("Google দিয়ে শুরু করুন") and one secondary ("অ্যাপটি দেখুন"), plus a **realistic
   product mockup built in HTML/CSS/SVG** showing the routine and the Next Class Journey.
3. **Problem strip** — three short statements of the daily friction.
4. **Features** — class routine with Now/Next; Next Class Journey with walking time and
   leave-at; campus map and building QR; teacher directory; CR class updates; Campus Shop;
   works offline and installs like an app; **Campus AI** (it is live — `supabase/functions/campus-ai`).
5. **How it works** — 3 steps: sign in with Google → set your class → get your day.
6. **For CRs and admins** — what a class rep or an admin can do.
7. **Availability** — honest: see §12.4.
8. **FAQ** — offline, installing, privacy, who can see CR updates, cost.
9. **Final CTA** — repeat of the primary action.
10. **Footer** — product links, privacy and terms, "© 2026 Campus Path".

### 12.2 Copy (English)

**Hero**
- Eyebrow: `For polytechnic students in Bangladesh`
- H1: **"Find your way on campus."**
- H1 Bangla: **"ক্যাম্পাসে নিজের পথ খুঁজে নিন"**
- Support line: *"Your class routine, the next room you need, and the time to leave — in one place, in Bangla and English."*
- Primary CTA: **"Continue with Google"**
- Secondary CTA: **"See the app"** → `#how-it-works`
- Trust row: `Works offline` · `Installs like an app` · `Bangla + English` · `Free for students`

**Problem strip**
1. "The room number is on a notice board — but not in your pocket."
2. "You find out your next class changed when you're already late."
3. "Getting to the academic building takes longer than you think."

**Features**
| Feature | Copy |
|---|---|
| Routine with Now/Next | "See what class is running right now and what comes next — with the room for each one." |
| Next Class Journey | "Walking time between buildings and the exact minute to leave, so you arrive on time." |
| Campus map & building QR | "Search a room number or scan the QR checkpoint at a building entrance for step-by-step directions." |
| Teacher directory | "Find a teacher by name or department, with office room and contact details." |
| CR class updates | "Your class representative can post schedule changes and notices. You see them in the app." |
| Campus Shop | "Buy and sell second-hand books and campus gear from students on your campus." |
| Offline & installable | "Your routine and the last known map stay on your device when the network drops. Add it to your home screen to open it like an app." |
| Campus AI | "Ask a question about your campus in Bangla or English and get an answer with sources from the app." |

**How it works**
1. **"Sign in with Google"** — "One tap, no password to remember."
2. **"Set your class"** — "Pick your institute, department, semester and group. Your week fills in automatically."
3. **"Get your day"** — "Open the app and see what's on, where it is, and when to leave."

**For CRs and admins**
- "Class representatives can post routine changes, room swaps and notices — everyone in the class sees them in the app."
- "Admins manage rooms, teachers, notices and the Campus Shop from one panel, with per-institute access."
- "Report wrong information from any room or teacher — the report goes to the campus admin."

**FAQ**
| Q | A |
|---|---|
| Does it work without internet? | "Yes. Your routine and the last map you opened are saved on your device, so they keep working when the network drops. Some things — like a purchase request — need a connection." |
| How do I install it? | "Open the site on your phone and use your browser's 'Add to Home Screen' option, or install it from the Install button in the app. It then opens full-screen like a normal app." |
| Who can see my data? | "Your name and class details are visible to your campus admins so they can manage the app for your institute. Your phone number is only visible to you. We do not sell personal data." |
| Who can see CR updates? | "Class updates are visible to students in that class. Other students in your institute can see that a notice exists, but class-specific updates stay within the class." |
| How much does it cost? | *(see open question OQ-1)* |

### 12.3 Copy (Bangla)

**হিরো**
- ইবো: `বাংলাদেশের পলিটেকনিক শিক্ষার্থীদের জন্য`
- H1: **"ক্যাম্পাসে নিজের পথ খুঁজে নিন"**
- সহায়ক লাইন: *"ক্লাস রুটিন, পরের রুম, আর কখন বের হবেন — সব এক জায়গায়, বাংলা ও ইংরেজিতে।"*
- প্রধান বাটন: **"Google দিয়ে শুরু করুন"**
- দ্বিতীয় বাটন: **"অ্যাপটি দেখুন"**
- বিশ্বাসের লাইন: `অফলাইনে কাজ করে` · `অ্যাপের মতো ইনস্টল হয়` · `বাংলা + ইংরেজি` · `শিক্ষার্থীদের জন্য ফ্রি`

**সমস্যা**
1. "রুম নম্বর নোটিশ বোর্ডে আছে — কিন্তু আপনার পকেটে নেই।"
2. "পরের ক্লাস বদলে গেছে জানতে পারেন তখনই, যখন আপনি দেরি করে ফেলেছেন।"
3. "একাডেমিক ভবনে যেতে সময় বেশি লাগে, যতটা আপনি ভাবেন।"

**ফিচার**
| ফিচার | কপি |
|---|---|
| এখন/পরের ক্লাস | "কোন ক্লাস চলছে আর পরে কোনটা — দুটোই দেখুন, সাথে রুম নম্বর।" |
| পরবর্তী ক্লাসের যাত্রা | "ভবন থেকে ভবনে হাঁটার সময় আর ঠিক কতটায় বের হতে হবে।" |
| ক্যাম্পাস ম্যাপ ও বিল্ডিং QR | "রুম নম্বর খুঁজুন বা ভবনের প্রবেশমুখের QR স্ক্যান করে ধাপে ধাপে পথ নিন।" |
| শিক্ষক তালিকা | "নাম বা বিভাগ দিয়ে শিক্ষক খুঁজুন — অফিস রুম ও যোগাযোগের তথ্য সহ।" |
| সিআর ক্লাস আপডেট | "আপনার ক্লাস রেপ সময়-সূচির পরিবর্তন আর নোটিশ দিতে পারেন। সবাই অ্যাপেই দেখতে পাবেন।" |
| ক্যাম্পাস শপ | "শিক্ষার্থীদের কাছ থেকে পুরনো বই ও ক্যাম্পাসের জিনিস কিনুন-বিক্রি করুন।" |
| অফলাইন ও ইনস্টল | "নেটওয়ার্ক চলে গেলেও আপনার রুটিন আর শেষবার দেখা ম্যাপ ডিভাইসে থাকে। হোম স্ক্রিনে যোগ করলে অ্যাপের মতো খুলবে।" |
| ক্যাম্পাস এআই | "বাংলা বা ইংরেজিতে ক্যাম্পাস সম্পর্কে প্রশ্ন করুন, উত্তর পাবেন অ্যাপের তথ্য থেকে।" |

**কীভাবে কাজ করে**
1. **"Google দিয়ে সাইন ইন করুন"** — "এক ট্যাপ, পাসওয়ার্ড মনে রাখার দরকার নেই।"
2. **"আপনার ক্লাস সেট করুন"** — "ইনস্টিটিউট, বিভাগ, সেমিস্টার আর গ্রুপ বাছুন। আপনার সপ্তাহ নিজে থেকেই সাজে।"
3. **"দিনটা শুরু করুন"** — "অ্যাপ খুলুন — কী আছে, কোথায়, আর কখন বের হবেন।"

**সিআর ও অ্যাডমিনদের জন্য**
- "ক্লাস রেপরা রুটিন পরিবর্তন, রুম স্থানান্তর আর নোটিশ দিতে পারেন — ক্লাসের সবাই অ্যাপেই দেখেন।"
- "অ্যাডমিনরা এক প্যানেল থেকে রুম, শিক্ষক, নোটিশ আর ক্যাম্পাস শপ সামলান, ইনস্টিটিউট অনুযায়ী প্রবেশাধিকার থাকে।"
- "রুম বা শিক্ষকের তথ্য ভুল মনে হলে যেকোনো জায়গা থেকে রিপোর্ট করুন — রিপোর্ট ক্যাম্পাস অ্যাডমিন পাবেন।"

**FAQ**
| প্রশ্ন | উত্তর |
|---|---|
| ইন্টারনেট ছাড়া কি কাজ করে? | "হ্যাঁ। আপনার রুটিন আর শেষবার খোলা ম্যাপ ডিভাইসে সংরক্ষিত থাকে, তাই নেটওয়ার্ক না থাকলেও কাজ করে। কিছু কাজ — যেমন কেনার অনুরোধ পাঠানো — ইন্টারনেট লাগে।" |
| কীভাবে ইনস্টল করব? | "ফোনে সাইট খুলে ব্রাউজারের 'হোম স্ক্রিনে যোগ করুন' অপশন ব্যবহার করুন, অথবা অ্যাপের Install বোতাম থেকে। এরপর এটি অ্যাপের মতো পুরো স্ক্রিনে খুলবে।" |
| আমার তথ্য কারা দেখতে পাবে? | "আপনার নাম ও ক্লাসের তথ্য আপনার ইনস্টিটিউটের অ্যাডমিনরা দেখতে পান, যাতে তারা অ্যাপ সামলাতে পারেন। আপনার ফোন নম্বর শুধু আপনিই দেখতে পাবেন। আমরা ব্যক্তিগত তথ্য বিক্রি করি না।" |
| সিআর আপডেট কারা দেখতে পাবে? | "ক্লাস আপডেট ওই ক্লাসের শিক্ষার্থীরা দেখতে পান। আপনার ইনস্টিটিউটের অন্য শিক্ষার্থীরা দেখতে পায় একটি নোটিশ আছে, কিন্তু ক্লাস-নির্দিষ্ট আপডেট ক্লাসের ভিতরেই থাকে।" |
| খরচ কত? | *(ওপেন প্রশ্ন OQ-1 দেখুন)* |

### 12.4 Availability — honest statement

Verified in `src/lib/campus-data.ts` and `src/data/rpi-teachers.json`:

- **One institute currently has real campus data**: Rajshahi Govt. Polytechnic Institute
  (RPI) — real buildings, a real map, real room records.
- **130 teacher records** across 9 departments.
- **8 real room records** currently seeded at RPI; the map itself contains the full campus
  geometry.
- Other institutes in the picker (`CATALOG_INSTITUTES`) receive **generic placeholder
  buildings** via `genericBuildings()` and an empty `locations` array. They are selectable
  but do **not** yet have real room data.

Therefore the landing page must say:

> **EN:** "Live today at Rajshahi Govt. Polytechnic Institute. More institutes are being added as their campus data is prepared."
>
> **BN:** "আজকাল রাজশাহী সরকারি পলিটেকনিক ইনস্টিটিউটে চালু আছে। ক্যাম্পাসের তথ্য প্রস্তুত হওয়ার সাথে সাথে আরও ইনস্টিটিউট যুক্ত হচ্ছে।"

**No claim about user counts, active students, partner institutions, ratings or
testimonials** — none of those are verifiable in the repo.

### 12.5 SEO

| Item | Value |
|---|---|
| Title | `Campus Path — Find your way on campus` |
| Description | `Your class routine, room navigation and campus notices in one app. Bangla and English, works offline, built for polytechnic students in Bangladesh.` |
| Canonical | `https://<domain>/` |
| OG title / description | as above |
| OG image | **regenerated 1200×630** from the brand (navy canvas, gold rule, wordmark, tagline). Current `/og-image.png` must be checked and replaced if it does not match the brand. |
| OG type | `website` |
| Twitter card | `summary_large_image` + the same 1200×630 image |
| JSON-LD | `SoftwareApplication` with only true facts: name, applicationCategory `EducationalApplication`, operatingSystem, description, url, offers price `0` **only if OQ-1 confirms free** |
| `robots.txt` | allow `/`, disallow app routes, reference the sitemap |
| `sitemap.xml` | include `/` only. **App routes are `noindex`.** |
| App routes | `<meta name="robots" content="noindex, nofollow">` on every signed-in route |

**PWA standalone:** when the app is opened in `display-mode: standalone` and the user is
signed out, skip the landing and redirect to `/auth`. Detect with
`window.matchMedia("(display-mode: standalone)").matches` **after mount** (never during
SSR — see §13).

---

## 13. SSR and hydration rules

The app is server-rendered and has previously hit a React #418 hydration mismatch.

**Hard rules**

1. Never render time-, date-, timezone- or random-dependent text during SSR.
   "Today", "9:24", "৩ মিনিট আগে", the current weekday — all compute **after mount**.
2. The landing page must not branch on `display-mode`, viewport width, or auth state during
   SSR. Render the landing; redirect in `useEffect` after mount.
3. Theme and language are applied in an inline pre-hydration script or after mount; the
   server always renders the default (Bangla, light).
4. `<html lang>` is synchronised after mount by the preferences provider — the server
   renders `lang="bn"`.
5. No `Date.now()`, `Math.random()`, `new Date()` or `Intl.DateTimeFormat` in a render
   path. The codebase already has `useEffect(() => setMounted(true), [])` patterns for
   role data — follow that pattern.
6. Any new client-only behaviour gets a `mounted` guard, not a SSR-time check.

---

## 14. Legacy brand strings — locations, not deletions

Per the brief, these are **listed, not removed**, in this phase.

| String | Location | Type |
|---|---|---|
| `Development By Siratun Jannat Shova` | `src/components/sohoj/LandingPage.tsx:66` | User-facing — **removed in Phase E** |
| `Development By Siratun Jannat Shova` | `src/components/sohoj/LandingPage.tsx:86` | User-facing — **removed in Phase E** |
| `One sohoj path.` | `src/components/sohoj/LandingPage.tsx:101` | User-facing — **removed in Phase E** |
| `sohoj-rasta-routines-v4` | `src/lib/routines.ts` (via test) | localStorage key |
| `sohoj-rasta-onboarded-v1` | `src/components/sohoj/Onboarding.tsx:14` | localStorage key |
| `sohoj-rasta-language-v1` | `src/hooks/use-preferences.tsx:23` | localStorage key |
| `sohoj-rasta-auth-cache` | `src/hooks/use-auth.tsx:20` | localStorage key |
| `sohoj-rasta-teachers-v1` | `src/lib/teachers.ts` | localStorage key |
| `SOHOJ1\|…` QR payload | `src/components/sohoj/QrScannerDialog.tsx:197,202` | Wire format |
| `data-sohoj-hidden-badge` | `src/styles.css:271` | CSS attribute |
| `sohoj:open-admin` | `src/components/sohoj/GlobalTabBar.tsx:10` | Custom event name |
| `sohoj:test-changed` | `src/test/cache.test.ts:44` | Test fixture |
| `components/sohoj/` | directory | Module path |

**Decision:** localStorage keys and the QR payload format are **wire formats**. Renaming
them would invalidate every existing user's saved routine and every printed QR code in the
campus. They are internal, not user-facing, and stay as they are. Only the three
user-facing strings above are removed, in Phase E.

---

## 15. Performance and accessibility budgets

### 15.1 Landing page (mobile, throttled 4G)

| Metric | Target |
|---|---|
| LCP | **< 2.5 s** |
| CLS | **< 0.05** |
| Lighthouse Performance | **≥ 90** |
| Lighthouse Accessibility | **≥ 95** |
| Lighthouse Best Practices | **≥ 95** |
| Lighthouse SEO | **≥ 95** |

How it is achieved:
- The hero mockup is **inline HTML/CSS/SVG**, not an image — no LCP image request.
- Fonts: two preloaded woff2 subsets, `font-display: swap`, no third-party connection.
- Above-the-fold images carry explicit `width`/`height`; below-the-fold images are
  `loading="lazy"` with `decoding="async"`.
- The landing page ships **no** app shell, no bottom nav, no data fetching.
- `prefers-reduced-motion` disables the ambient glow animation.

### 15.2 App

- **Initial JS size must not grow noticeably** in any phase. Report the before/after
  bundle size in every phase report.
- No new runtime dependency without explicit approval.
- Route-level code splitting already exists via TanStack Router — new components must not
  defeat it (the sidebar/top bar should be shared, not duplicated per route).

### 15.3 Accessibility requirements (all screens, both themes)

| Requirement | Value |
|---|---|
| Text contrast | ≥ 4.5:1 (≥ 3:1 for large text ≥ 24px or ≥ 19px bold) |
| UI component contrast | ≥ 3:1 for borders, icons and control edges |
| Focus visibility | 2px ring, 2px offset, always visible, never removed |
| Keyboard navigation | Every interactive element reachable and operable; visible focus order |
| Touch targets | **≥ 44 × 44 px** on phone for every control |
| Icon-only buttons | Must have an `aria-label` |
| Motion | `prefers-reduced-motion` respected |
| Layout shift | Images have intrinsic dimensions; no content injection above existing content |
| Form errors | Linked to the field via `aria-describedby`; `aria-invalid` on the field |
| Live regions | Toasts via `sonner` (already live-region based) |
| Zoom | Usable at 200% zoom without horizontal scroll |
| Language | `<html lang>` reflects the active language |

### 15.4 Known accessibility debt to fix (from the audit)

| Issue | Count | Phase |
|---|---|---|
| Undersized touch targets | 370 on `/teachers`, 2–11 elsewhere | C / D |
| Icon buttons without an accessible name | 9 | C / D |
| `switch` components without `aria-label` | 3 | D |
| Teacher chip text at `text-[10px]` | ~370 instances | C |

---

## 16. Phase plan

| Phase | Scope | Risk |
|---|---|---|
| **B** | Foundation: self-hosted fonts, colour tokens, spacing/radius/motion tokens, `AppShell` with sidebar + top bar + bottom nav switch, `PageHeader`, `Button`/`Input`/`Card` restyle | Medium — the shell touches every route; keep all route components intact and only change their wrapper |
| **C** | Home, Routine, Journey, Teachers, Map | Medium — Teachers has the most layout logic (groups, schedules, dialogs) |
| **D** | Shop, Account, CR, Updates, Admin, Feedback, AI chat | Medium — Shop has a multi-step seller flow; Account has nested routes that must keep working |
| **E** | Landing page, auth split layout, SEO (OG image, JSON-LD, robots, sitemap, noindex), removal of the three legacy strings, PWA standalone redirect | Low — isolated from the app |
| **F** | Full QA: 7 viewports × light/dark × 24 screens, axe-core, overflow, console errors, Lighthouse, bundle-size report, preview deploy | Low |

**Risks and mitigations**

1. **Bundle growth.** The shell adds components. Mitigation: measure bundle size before
   and after each phase; keep the sidebar and top bar shared, not per-route.
2. **Layout regressions on the dashboard.** Mitigation: the 7-viewport audit matrix runs
   after every phase, not just at the end.
3. **Hydration mismatch.** The shell reads viewport, theme and role state. Mitigation: all
   such reads happen after mount (§13).
4. **Font swap changes text metrics.** The current `DM Sans` → `Inter` swap may shift
   wrapping. Mitigation: the audit re-runs at every viewport; check truncation on the
   Teachers grid and Shop product titles.
5. **Touch-target growth changes layout.** 44px targets in the Teachers grid will make it
   taller. Mitigation: use the 3-column desktop grid and accept a taller mobile list.
6. **Print/QR codes.** The QR payload format is unchanged (§14), so existing printed codes
   keep working.

---

## 17. Open questions

| ID | Question | Why it matters |
|---|---|---|
| **OQ-1** | **Is Campus Path free for students, or paid?** The FAQ needs a price answer and the JSON-LD `offers` needs a price. Nothing about price may be written until you answer. | Landing copy + structured data |
| **OQ-2** | Which other institutes should the landing page name as "coming"? | Avoids claiming availability we cannot verify |
| **OQ-3** | Privacy and terms pages — do they exist, or should I propose simple ones? | The footer links must not 404 |
| **OQ-4** | Should the landing page stay dark navy, or move to a light theme? | The current dark landing is striking but differs from the app; a light landing would feel more "one product" |
| **OQ-5** | Should "Campus AI" be a headline feature on the landing page, or a quiet mention? | It is live, but it is also the least certain to stay stable |
| **OQ-6** | Is the "Feedback" item wanted in the phone bottom nav (5 items + admin = 6)? | 6 tabs is tight at 390px |
| **OQ-7** | Should the admin panel become its own route instead of an overlay on `/`? | A real `/admin` route is better for desktop density and for the "noindex" rule |

---

## 18. Verification method (for Phases B–F)

1. `scripts/ui-audit.mjs` — 24 screens × 7 viewports × light/dark → `ui-review/<phase>/`.
   Checks: horizontal overflow (`scrollWidth > clientWidth`), console errors, touch
   targets < 44px, icon buttons without an accessible name, main content width per
   viewport.
2. `scripts/design-contrast.mjs` — token contrast; exits non-zero on a WCAG AA failure.
3. `scripts/font-metrics.mjs` — confirms the self-hosted fonts actually load and render.
4. **axe-core** (dev-only, to be added in Phase F) — automated a11y rules per screen.
5. Bundle size: `npm run build` → compare `dist/assets/*.js` totals before and after.
6. Manual DOM checks where an image cannot be judged — and **explicitly reported** as
   needing a human eye.
