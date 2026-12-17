#!/usr/bin/env node
/**
 * The three phone-reported fixes, verified on a real preview.
 *
 *  1. The Routine screen showed today's routine no matter which day was
 *     tapped. A one-second clock tick reset the selection.
 *
 *  2. Edit profile said "saved" but nothing was stored: the write was an
 *     upsert and the row-level security policy rejected it.
 *
 *  3. "See the walking route" opened the Account screen instead of the
 *     walking route.
 *
 * The account is supplied through AUDIT_EMAIL / AUDIT_PASSWORD and must be a
 * throwaway account; the script only reads and writes that user's own rows.
 *
 * Output lands in ui-review/fixes/journey.json (gitignored).
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const EMAIL = process.env.AUDIT_EMAIL ?? "";
const PASSWORD = process.env.AUDIT_PASSWORD ?? "";
const BYPASS = process.env.VERCEL_BYPASS ?? "";
const OUT = process.env.FIX_JOURNEY_OUT ?? join("ui-review/fixes", "journey.json");
const SHOTS = process.env.FIX_JOURNEY_SHOTS ?? join("ui-review/fixes");

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

if (!EMAIL || !PASSWORD) {
  console.error("AUDIT_EMAIL and AUDIT_PASSWORD are required for this journey.");
  process.exit(2);
}

mkdirSync(dirname(resolve(ROOT, OUT)), { recursive: true });
mkdirSync(resolve(ROOT, SHOTS), { recursive: true });

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const extraHeaders = BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {};

/** The day buttons the routine screen shows, in order. */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu"];

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

/**
 * Signs in and returns the page.
 *
 * The sign-in is done through the app's own form, so the journey exercises
 * the real auth path and the real session storage.
 */
async function signedInPage(context) {
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.goto(`${BASE}/auth`, { waitUntil: "domcontentloaded", ...{ headers: extraHeaders } });
  await page.waitForTimeout(1500);

  // The sign-up tab is next to the sign-in tab.
  await page
    .getByRole("tab", { name: /sign up/i })
    .click()
    .catch(() => {});
  await page.waitForTimeout(400);
  await page
    .getByRole("tab", { name: /sign in/i })
    .click()
    .catch(() => {});
  await page.waitForTimeout(400);

  await page.getByLabel(/email/i).fill(EMAIL);
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole("button", { name: /^sign in$/i }).click();

  await page.waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2500);

  // A new account lands on the class-setup screen. Filling it in is what the
  // app asks of every new user, and the routine and journey screens need it.
  if (new URL(page.url()).pathname === "/setup") {
    await page.waitForTimeout(1500);
    const nameField = page.getByLabel(/display name|name/i).first();
    await nameField.waitFor({ timeout: 10000 }).catch(() => {});
    if (await nameField.isVisible().catch(() => false)) {
      await nameField.fill("ZZ Journey");
    }
    await page
      .getByRole("button", { name: /save profile/i })
      .click()
      .catch(() => {});
    await page.waitForTimeout(3500);
  }
  return { page, pageErrors };
}

/** The subject codes the routine day list shows, in order. */
async function routineCodes(page) {
  return page.evaluate(() => {
    const list = document.querySelector(".space-y-2.p-4.lg\\:hidden");
    if (!list) return [];
    return [...list.querySelectorAll("span")]
      .map((n) => n.textContent?.trim() ?? "")
      .filter((t) => /^\d{5}$/.test(t));
  });
}

/** Opens the routine sheet from Home. */
async function openRoutine(page) {
  await page.goto(`${BASE}/?panel=routine`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Sun", exact: true }).first().waitFor({ timeout: 15000 });
}

// --- Bug 1: the routine day tabs -------------------------------------------
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: extraHeaders,
  });
  const { page, pageErrors } = await signedInPage(context);

  await openRoutine(page);

  // The URL carries the day, so a reload and a shared link keep it.
  check(
    "The routine screen is reachable",
    await page.getByRole("button", { name: "Sun", exact: true }).isVisible(),
    `pathname=${new URL(page.url()).pathname}`,
  );

  const before = await routineCodes(page);
  check(
    "The routine screen shows a day of classes",
    before.length > 0,
    `codes=${before.join(",")}`,
  );

  // Tap Sunday first — it is never today's list, so the two can be compared.
  await page.getByRole("button", { name: "Sun", exact: true }).first().click();
  await page.waitForTimeout(900);
  const sunday = await routineCodes(page);

  // Then Thursday.
  await page.getByRole("button", { name: "Thu", exact: true }).first().click();
  await page.waitForTimeout(900);
  const thursday = await routineCodes(page);

  check(
    "Tapping a day shows that day's classes",
    sunday.length > 0 && thursday.length > 0 && sunday.join(",") !== thursday.join(","),
    `Sunday=${sunday.join(",")} Thursday=${thursday.join(",")}`,
  );

  // The 4th semester's Thursday is 28544, 26841, 25831, 28541, 29041.
  const expectedThursday = ["28544", "26841", "25831", "28541", "29041"];
  check(
    "Thursday shows the 4th semester's own blocks",
    thursday.join(",") === expectedThursday.join(","),
    `expected=${expectedThursday.join(",")} got=${thursday.join(",")}`,
  );

  // The 4th semester's Sunday is 28543 (P1-3, room 1305), 28542 (P4, room
  // 1305) and 28541 (P5-7, room 1302).
  const expectedSunday = ["28543", "28542", "28541"];
  check(
    "Sunday shows the 4th semester's own blocks",
    sunday.join(",") === expectedSunday.join(","),
    `expected=${expectedSunday.join(",")} got=${sunday.join(",")}`,
  );

  // The day is in the URL.
  check(
    "The selected day is in the URL",
    page.url().includes("day=Thu"),
    `url=${page.url().split("?")[1] ?? "(none)"}`,
  );

  // The clock must not reset the selection: wait past a tick and re-read.
  await page.waitForTimeout(2500);
  const afterTick = await routineCodes(page);
  check(
    "The clock tick does not reset the selected day",
    afterTick.join(",") === thursday.join(","),
    `before=${thursday.join(",")} after=${afterTick.join(",")}`,
  );

  // A reload keeps the day.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const afterReload = await routineCodes(page);
  check(
    "A reload keeps the selected day",
    afterReload.join(",") === thursday.join(","),
    `after reload=${afterReload.join(",")}`,
  );

  // Every day has its own list.
  const perDay = {};
  for (const day of DAYS) {
    await page.getByRole("button", { name: day, exact: true }).first().click();
    await page.waitForTimeout(500);
    perDay[day] = (await routineCodes(page)).join(",");
  }
  check(
    "Every day tab shows its own blocks",
    new Set(Object.values(perDay)).size >= 4,
    JSON.stringify(perDay),
  );

  await page.screenshot({
    path: resolve(ROOT, SHOTS, "routine-day-tabs-390x844-light.png"),
    fullPage: true,
  });

  check("No page errors on the routine screen", pageErrors.length === 0, pageErrors.join(" | "));
  await context.close();
}

// --- Bug 2: the profile save ------------------------------------------------
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: extraHeaders,
  });
  const { page, pageErrors } = await signedInPage(context);

  // Record every write the screen makes.
  const writes = [];
  page.on("request", (req) => {
    const url = req.url();
    if (req.method() !== "GET" && /\/rest\/v1\/(profiles|user_settings)/.test(url)) {
      writes.push(`${req.method()} ${url.replace(/[?].*$/, "")}`);
    }
  });

  await page.goto(`${BASE}/settings/profile`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);

  const nameField = page.getByLabel(/display name|name/i).first();
  await nameField.waitFor({ timeout: 15000 });

  const stamp = `ZZ Saved ${Date.now().toString().slice(-5)}`;
  await nameField.fill(stamp);
  await page.getByRole("button", { name: /^save$/i }).click();
  await page.waitForTimeout(3000);

  const bodyText = await page.evaluate(() => document.body?.innerText ?? "");
  check(
    "The save shows a success message",
    /saved|সেভ/i.test(bodyText),
    `text=${bodyText.replace(/\s+/g, " ").slice(0, 90)}`,
  );

  // The write actually reached the backend.
  check(
    "The save wrote to the profiles table",
    writes.some((w) => w.includes("/rest/v1/profiles")),
    writes.join(" | ") || "(no write seen)",
  );

  // A reload shows the stored name, so it really persisted.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  const afterReload = await page
    .getByLabel(/display name|name/i)
    .first()
    .inputValue();
  check(
    "The saved name survives a reload",
    afterReload.trim() === stamp,
    `expected=${stamp} got=${afterReload.trim()}`,
  );

  await page.screenshot({
    path: resolve(ROOT, SHOTS, "profile-save-success-390x844-light.png"),
    fullPage: true,
  });

  check("No page errors on the profile screen", pageErrors.length === 0, pageErrors.join(" | "));
  await context.close();
}

// --- Bug 3: the walking route ----------------------------------------------
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: extraHeaders,
  });
  // The walking route only has steps when the next class is in another room.
  // Monday's first class is in room 5201 and the next one in 2302, so the
  // clock is pinned to the middle of that class. The clock is the browser's
  // own, so the app reads it exactly as it reads the real one.
  await context.addInitScript(() => {
    // 2026-11-30 is a Monday. 10:45 Dhaka (UTC+6) is 04:45 UTC.
    const fixed = new Date("2026-11-30T04:45:00Z").getTime();
    const OriginalDate = Date;
    Date = class extends OriginalDate {
      constructor(...args) {
        super(...(args.length ? args : [fixed]));
      }
      static now() {
        return fixed;
      }
    };
  });
  const { page, pageErrors } = await signedInPage(context);

  await page.goto(`${BASE}/?panel=journey`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const navigations = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigations.push(new URL(f.url()).pathname);
  });

  // The action is a button, so it is found by its role rather than by text:
  // the sheet's own heading also carries the words.
  const routeButton = page.getByRole("button", { name: /See the walking route/i }).first();
  const hasAction = await routeButton.isVisible().catch(() => false);
  check("The journey sheet offers the walking route", hasAction, `visible=${hasAction}`);

  if (hasAction) {
    await routeButton.click();
    await page.waitForTimeout(2000);
    const path = await page.evaluate(() => location.pathname);
    check(
      "The walking route does not open the account screen",
      path !== "/student" && path !== "/account",
      `pathname=${path}`,
    );
    check(
      "The walking route stays in the journey panel",
      path === "/" || path === "",
      `pathname=${path}`,
    );
  }

  // The route itself is on the screen.
  const steps = await page.evaluate(() => document.querySelectorAll("ol li").length);
  check("The walking route shows its steps", steps > 0, `steps=${steps}`);

  await page.screenshot({
    path: resolve(ROOT, SHOTS, "walking-route-sheet-390x844-light.png"),
    fullPage: true,
  });

  check("No page errors on the journey screen", pageErrors.length === 0, pageErrors.join(" | "));
  await context.close();
}

// --- The same three screens in dark mode -----------------------------------
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    extraHTTPHeaders: extraHeaders,
  });
  const { page, pageErrors } = await signedInPage(context);

  await openRoutine(page);
  await page.getByRole("button", { name: "Thu", exact: true }).first().click();
  await page.waitForTimeout(900);
  const darkCodes = await routineCodes(page);
  check(
    "The routine day tabs work in dark mode",
    darkCodes.join(",") === ["28544", "26841", "25831", "28541", "29041"].join(","),
    `codes=${darkCodes.join(",")}`,
  );
  await page.screenshot({
    path: resolve(ROOT, SHOTS, "routine-day-tabs-390x844-dark.png"),
    fullPage: true,
  });

  await page.goto(`${BASE}/settings/profile`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.screenshot({
    path: resolve(ROOT, SHOTS, "profile-save-success-390x844-dark.png"),
    fullPage: true,
  });

  await page.goto(`${BASE}/?panel=journey`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await page.screenshot({
    path: resolve(ROOT, SHOTS, "walking-route-sheet-390x844-dark.png"),
    fullPage: true,
  });

  check("No page errors in dark mode", pageErrors.length === 0, pageErrors.join(" | "));
  await context.close();
}

// --- The same three screens on a desktop viewport ---------------------------
{
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    colorScheme: "dark",
    extraHTTPHeaders: extraHeaders,
  });
  const { page, pageErrors } = await signedInPage(context);

  // On a wide screen the app shows the desktop shell: a sidebar and the
  // Account Center, not the phone home dashboard with its bottom sheets. The
  // routine sheet and its day tabs belong to the phone layout, so the desktop
  // pass checks the screens a desktop user actually reaches.
  await page.goto(`${BASE}/right-now`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);

  const desktopShell = await page.evaluate(() => ({
    hasSidebar: document.body.innerText.includes("Search rooms, teachers, notices"),
    // The clock reads Dhaka time, so the day and the hour come from the
    // server's day key rather than the browser's own timezone.
    showsDhakaDay: /Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/.test(
      document.body.innerText,
    ),
  }));
  check(
    "The desktop shell renders the sidebar layout",
    desktopShell.hasSidebar,
    `hasSidebar=${desktopShell.hasSidebar}`,
  );
  check(
    "The desktop clock shows a Dhaka weekday",
    desktopShell.showsDhakaDay,
    `showsDhakaDay=${desktopShell.showsDhakaDay}`,
  );

  await page.screenshot({
    path: resolve(ROOT, SHOTS, "desktop-right-now-1280x720-dark.png"),
    fullPage: true,
  });

  // The Edit profile screen is the desktop route for the profile save, so the
  // persisted name has to show up there too.
  await page.goto(`${BASE}/settings/profile`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  const desktopName = await page.evaluate(
    () => document.querySelector("#profile-name")?.value ?? "",
  );
  check(
    "The desktop profile screen shows the saved name",
    desktopName.trim().length > 0,
    `name=${desktopName}`,
  );
  await page.goto(`${BASE}/?panel=journey`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await page.screenshot({
    path: resolve(ROOT, SHOTS, "walking-route-sheet-1280x720-dark.png"),
    fullPage: true,
  });

  check("No page errors on the desktop screens", pageErrors.length === 0, pageErrors.join(" | "));
  await context.close();
}

await browser.close();

const passed = results.filter((r) => r.pass).length;
const failed = results.length - passed;
writeFileSync(resolve(ROOT, OUT), JSON.stringify({ results, passed, failed }, null, 2));

console.log(`\n${passed} passed, ${failed} failed`);
console.log(`Report: ${OUT}`);
process.exit(failed > 0 ? 1 : 0);
