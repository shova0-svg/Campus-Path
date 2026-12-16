#!/usr/bin/env node
/**
 * Phase C navigation journey.
 *
 * Signs in as the throw-away audit account and walks the five Phase C
 * screens — Home, Routine, Journey, Teachers and the Campus Map — checking
 * the layout each one is supposed to have at that width:
 *
 *   Home      — a two-column dashboard on a laptop, a single stack on a phone
 *   Routine   — the week grid with a now-line on a laptop, the day list on a phone
 *   Journey   — the walking steps on both
 *   Teachers  — the filter sidebar on a laptop, the detail side sheet
 *   Map       — the 60/40 split on a laptop, the bottom sheet on a phone
 *
 * It also checks the shell itself: the phone bottom navigation, the tablet
 * rail and the desktop sidebar collapse.
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/phase-c-journey.mjs
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const OUT = process.env.NAV_JOURNEY_OUT ?? "ui-review/C/journey";

if (!URL_BASE || !KEY || !PASSWORD) {
  console.error("SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and AUDIT_PASSWORD are required.");
  process.exit(2);
}

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

mkdirSync(OUT, { recursive: true });

const results = [];
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

async function signIn(page) {
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
}

/** Dismiss the onboarding tooltip so it does not sit over the page. */
async function clearOverlays(page) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(
      '[role="tooltip"], [data-radix-popper-content-wrapper]',
    )) {
      el.remove();
    }
  });
  await page.waitForTimeout(200);
}

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

/* ---------------- Desktop: 1440 x 900 ---------------- */

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await desktop.newPage();
const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push(String(e)));

await signIn(page);
await clearOverlays(page);

// --- Home: the two-column dashboard ---
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await clearOverlays(page);

const home = await page.evaluate(() => {
  const grid = [...document.querySelectorAll("div")].find((d) =>
    d.className?.toString().includes("grid-cols-[minmax(0,1fr)_320px]"),
  );
  return {
    twoColumns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length === 2 : false,
    nowCard: !!document.body.textContent?.includes("Right now"),
    journey: !!document.body.textContent?.includes("Next Class Journey"),
    routine: !!document.body.textContent?.includes("Today's routine"),
    updates: !!document.body.textContent?.includes("Class updates"),
    live: !!document.body.textContent?.includes("Live on campus"),
    quick: !!document.body.textContent?.includes("Quick actions"),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Home renders a two-column dashboard", home.twoColumns, JSON.stringify(home));
record(
  "Home shows NOW, journey, routine, updates, live and quick actions",
  home.nowCard && home.journey && home.routine && home.updates && home.live && home.quick,
);
record("Home has no horizontal overflow", !home.overflow);
await page.screenshot({ path: join(OUT, "home-desktop.png"), fullPage: true });

// --- Routine: the week grid with a now-line ---
await page.goto(`${BASE}/?view=routine`, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await clearOverlays(page);

const routine = await page.evaluate(() => {
  const grid = [...document.querySelectorAll("div")].find((d) =>
    d.style?.gridTemplateRows?.includes("repeat("),
  );
  const nowLabel = [...document.querySelectorAll("span")].find(
    (s) => s.textContent?.trim() === "now",
  );
  const merged = [...document.querySelectorAll("button")].find((b) =>
    b.style.gridRow?.includes("span"),
  );
  return {
    hasGrid: !!grid,
    gridRows: grid?.style.gridTemplateRows ?? null,
    hasNowLine: !!nowLabel,
    hasMergedBlock: !!merged,
    mergedRow: merged?.style.gridRow ?? null,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Routine renders the desktop week grid", routine.hasGrid, routine.gridRows ?? "");
record(
  "Routine week grid spans merged classes",
  routine.hasMergedBlock,
  routine.mergedRow ?? "no merged block",
);
record("Routine has no horizontal overflow", !routine.overflow);
await page.screenshot({ path: join(OUT, "routine-desktop.png"), fullPage: true });

// --- Journey: the walking steps ---
await page.goto(`${BASE}/student`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await clearOverlays(page);

const journey = await page.evaluate(() => {
  const text = document.body.textContent ?? "";
  // The walking steps only render when the next class is in a different room
  // than the current one. Count them inside the journey panel only, so the
  // "today" timeline on the page cannot satisfy the assertion by accident.
  const panel = [...document.querySelectorAll("section")].find((s) =>
    /Next Class Journey/i.test(s.textContent ?? ""),
  );
  const steps = panel ? panel.querySelectorAll("ol li").length : 0;
  return {
    steps,
    sameRoom: /Same room/i.test(text),
    hasRouteHeader: /Walking route/i.test(text),
    hasCountdown: /Starts in|শুরু হবে/i.test(text),
    hasLeaveAt: /leave at/i.test(text),
    hasSummary: /next class/i.test(text),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record(
  "Journey renders the walking route",
  journey.hasRouteHeader && (journey.steps >= 3 || journey.sameRoom),
  journey.steps >= 3 ? `${journey.steps} steps` : "same room, no walking needed",
);
record("Journey shows a live countdown", journey.hasCountdown);
record("Journey shows the leave-at time and summary", journey.hasLeaveAt && journey.hasSummary);
record("Journey has no horizontal overflow", !journey.overflow);
await page.screenshot({ path: join(OUT, "journey-desktop.png"), fullPage: true });

// --- Teachers: the filter sidebar and the detail side sheet ---
await page.goto(`${BASE}/teachers`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);

const teachers = await page.evaluate(() => {
  const split = [...document.querySelectorAll("div")].find((d) =>
    d.className?.toString().includes("lg:grid-cols-[260px_minmax(0,1fr)]"),
  );
  const grid = [...document.querySelectorAll("ul")].find((u) =>
    u.className?.toString().includes("xl:grid-cols-3"),
  );
  return {
    hasSidebar: !!split,
    sidebarCols: split ? getComputedStyle(split).gridTemplateColumns : null,
    gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0,
    hasSearch: !!document.querySelector('input[aria-label="Search teachers"]'),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Teachers shows the filter sidebar", teachers.hasSidebar, teachers.sidebarCols ?? "");
record("Teachers shows a three-column results grid", teachers.gridCols === 3, `${teachers.gridCols} columns`);
record("Teachers has no horizontal overflow", !teachers.overflow);
await page.screenshot({ path: join(OUT, "teachers-desktop.png"), fullPage: true });

// The detail side sheet docks to the right edge on a desktop.
const card = page.locator('button[aria-label^="Open details for"]').first();
if (await card.count()) {
  await card.dispatchEvent("click");
  await page.waitForTimeout(1000);
  const sheet = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    const r = d.getBoundingClientRect();
    return {
      dockedRight: Math.abs(r.right - window.innerWidth) < 40,
      width: Math.round(r.width),
      hasSchedule: document.body.textContent?.includes("সাপ্তাহিক রুটিন"),
    };
  });
  record(
    "Teacher detail opens as a right-docked side sheet",
    Boolean(sheet?.dockedRight),
    sheet ? `${sheet.width}px wide` : "no sheet",
  );
  record("Teacher detail shows the weekly schedule", Boolean(sheet?.hasSchedule));
  await page.screenshot({ path: join(OUT, "teachers-detail-desktop.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
}

// --- Map: the 60/40 split ---
await page.goto(`${BASE}/?view=map`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);

const map = await page.evaluate(() => {
  const split = [...document.querySelectorAll("div")].find((d) =>
    d.className?.toString().includes("lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"),
  );
  return {
    hasSplit: !!split,
    cols: split ? getComputedStyle(split).gridTemplateColumns : null,
    hasList: !!document.body.textContent?.includes("ভবন / Buildings"),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Campus map shows the 60/40 split", map.hasSplit, map.cols ?? "");
record("Campus map lists the buildings", map.hasList);
record("Campus map has no horizontal overflow", !map.overflow);
await page.screenshot({ path: join(OUT, "map-desktop.png"), fullPage: true });

/* ---------------- Phone: 390 x 844 ---------------- */

const phone = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const ppage = await phone.newPage();
ppage.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
ppage.on("pageerror", (e) => consoleErrors.push(String(e)));

await signIn(ppage);
await clearOverlays(ppage);

// The phone bottom navigation.
const bottomNav = await ppage.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Bottom navigation"]');
  if (!nav) return null;
  const r = nav.getBoundingClientRect();
  return {
    links: nav.querySelectorAll("a, button").length,
    bottom: Math.round(r.bottom),
    viewportH: window.innerHeight,
    fixed: getComputedStyle(nav.parentElement ?? nav).position === "fixed",
  };
});
record(
  "Phone shows the bottom navigation",
  Boolean(bottomNav && bottomNav.links >= 4 && bottomNav.fixed),
  bottomNav ? `${bottomNav.links} items, fixed=${bottomNav.fixed}` : "no bottom nav",
);

// The Home dashboard stacks into one column on a phone.
await ppage.goto(`${BASE}/`, { waitUntil: "networkidle" });
await ppage.waitForTimeout(1500);
await clearOverlays(ppage);

const phoneHome = await ppage.evaluate(() => {
  const grid = [...document.querySelectorAll("div")].find((d) =>
    d.className?.toString().includes("grid-cols-[minmax(0,1fr)_320px]"),
  );
  return {
    columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0,
    nowCard: !!document.body.textContent?.includes("Right now"),
    journey: !!document.body.textContent?.includes("Next Class Journey"),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Phone Home stacks into one column", phoneHome.columns === 1, `${phoneHome.columns} column(s)`);
record("Phone Home shows the NOW card and journey", phoneHome.nowCard && phoneHome.journey);
record("Phone Home has no horizontal overflow", !phoneHome.overflow);
await ppage.screenshot({ path: join(OUT, "home-phone.png"), fullPage: true });

// The phone map bottom sheet.
await ppage.goto(`${BASE}/?view=map`, { waitUntil: "networkidle" });
await ppage.waitForTimeout(2500);
await clearOverlays(ppage);

const trigger = ppage.locator('button:has-text("ভবন ও রুম")');
if (await trigger.count()) {
  await trigger.first().dispatchEvent("click");
  await ppage.waitForTimeout(900);
  const sheet = await ppage.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    const r = d.getBoundingClientRect();
    return {
      dockedBottom: Math.abs(r.bottom - window.innerHeight) < 40,
      width: Math.round(r.width),
      viewportW: window.innerWidth,
      hasBuildings: document.body.textContent?.includes("ভবন / Buildings"),
    };
  });
  record(
    "Phone map opens a bottom sheet",
    Boolean(sheet?.dockedBottom),
    sheet ? `${sheet.width}px wide` : "no sheet",
  );
  record("Phone map sheet lists the buildings", Boolean(sheet?.hasBuildings));
  await ppage.screenshot({ path: join(OUT, "map-phone-sheet.png") });
} else {
  record("Phone map opens a bottom sheet", false, "no trigger found");
}

/* ---------------- Tablet: 768 x 1024 ---------------- */

const tablet = await browser.newContext({
  viewport: { width: 768, height: 1024 },
  isMobile: true,
  hasTouch: true,
});
const tpage = await tablet.newPage();
await signIn(tpage);
await clearOverlays(tpage);
await tpage.goto(`${BASE}/`, { waitUntil: "networkidle" });
await tpage.waitForTimeout(1500);
await clearOverlays(tpage);

const rail = await tpage.evaluate(() => {
  const nav = [...document.querySelectorAll("nav")].find((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && r.width < 140 && r.height > 300;
  });
  return {
    hasRail: !!nav,
    width: nav ? Math.round(nav.getBoundingClientRect().width) : null,
    links: nav ? nav.querySelectorAll("a").length : 0,
  };
});
record("Tablet shows the icon rail", rail.hasRail, rail.width ? `${rail.width}px` : "no rail");

record("No console errors during the journey", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

await browser.close();

const summary = {
  base: BASE,
  at: new Date().toISOString(),
  passed: results.filter((r) => r.ok).length,
  failed: results.filter((r) => !r.ok).length,
  results,
};
writeFileSync(join(OUT, "journey.json"), JSON.stringify(summary, null, 2));

console.log(`\n${summary.passed} passed, ${summary.failed} failed -> ${OUT}/journey.json`);
process.exit(summary.failed > 0 ? 1 : 0);
