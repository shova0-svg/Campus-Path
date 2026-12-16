#!/usr/bin/env node
/**
 * Home tile routing journey.
 *
 * Guards the regression where a Home tile sent the user to the wrong
 * destination. Each tile must open its own target: the Routine tile opens the
 * routine sheet, the Campus map tile opens the map sheet, and the bottom-nav
 * Profile item still opens /student.
 *
 *   node scripts/home-routine-journey.mjs
 *
 * Output lands in ui-review/F/tiles.json (gitignored).
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const PASSWORD = process.env.AUDIT_PASSWORD;
const OUT = process.env.TILE_JOURNEY_OUT ?? join("ui-review/F", "tiles.json");

if (!PASSWORD) {
  console.error("AUDIT_PASSWORD is required.");
  process.exit(2);
}

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

mkdirSync(dirname(resolve(ROOT, OUT)), { recursive: true });

const results = [];
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function signedInPage(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4500);
  await page.evaluate(
    ([email, instituteId, department, semester, group, shift]) => {
      localStorage.setItem("sohoj-rasta-onboarded-v1", "1");
      localStorage.setItem(
        "sohoj-rasta-student-v1",
        JSON.stringify({ email, name: "Audit Owner", instituteId, department, semester, group, shift }),
      );
    },
    [EMAIL, "rpi", "cst", 4, "A", "1"],
  );
  return page;
}

/** Click a Home tile by its accessible name and describe what opened. */
async function openTile(page, namePattern) {
  const before = page.url();
  await page.click(`[aria-label*="${namePattern}"]`);
  await page.waitForTimeout(3000);
  return page.evaluate(
    ([before]) => {
      const dialog = document.querySelector('[role="dialog"]');
      return {
        before,
        url: location.pathname + location.search,
        panelOpen: Boolean(dialog),
        panelTitle: dialog?.querySelector("h2")?.textContent?.trim().slice(0, 60) ?? null,
        dialogText: (dialog?.textContent ?? "").slice(0, 400),
      };
    },
    [before],
  );
}

// --- Phone: every tile opens its own target ---
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await signedInPage(context);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);

  const routine = await openTile(page, "Routine");
  check(
    "Home Routine tile opens the routine sheet",
    routine.panelOpen && /রুটিন|Routine/i.test(routine.dialogText),
    `url=${routine.url} panel=${routine.panelOpen} title=${routine.panelTitle}`,
  );
  check(
    "Home Routine tile does not navigate to the profile page",
    !routine.url.startsWith("/student"),
    `url=${routine.url}`,
  );
  check(
    "Home Routine tile does not navigate away from Home",
    routine.url.startsWith("/?panel=routine"),
    `url=${routine.url}`,
  );

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const map = await openTile(page, "Campus map");
  check(
    "Home Campus map tile opens the map sheet",
    map.panelOpen && /map|মানচিত্র|স্থানপট/i.test(map.dialogText),
    `url=${map.url} panel=${map.panelOpen} title=${map.panelTitle}`,
  );
  check(
    "Home Campus map tile does not navigate to /right-now",
    !map.url.includes("/right-now"),
    `url=${map.url}`,
  );

  await context.close();
}

// --- Phone: the bottom-nav Profile still opens the account page ---
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await signedInPage(context);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);

  // The bottom bar renders buttons that navigate on click, so assert the
  // resulting route rather than an href attribute.
  await page.click('nav button:has-text("Profile")');
  await page.waitForTimeout(3000);
  const profileUrl = await page.evaluate(() => location.pathname);
  check(
    "Bottom navigation Profile still opens the account page",
    profileUrl === "/student",
    `pathname=${profileUrl}`,
  );

  await context.close();
}

// --- Desktop: the routine sheet opens as a side panel ---
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await signedInPage(context);
  await page.goto(`${BASE}/?panel=routine`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);

  const desktop = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const box = dialog?.getBoundingClientRect();
    return {
      panelOpen: Boolean(dialog),
      panelWidth: box ? Math.round(box.width) : 0,
      hasGrid: Boolean(dialog?.querySelector("table, [role='grid']")),
      docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  check("Desktop routine panel opens from the URL", desktop.panelOpen, `panelWidth=${desktop.panelWidth}`);
  check("Desktop routine panel renders the weekly grid", desktop.hasGrid);
  check("Desktop routine panel does not overflow horizontally", !desktop.docOverflow);

  await context.close();
}

await browser.close();

const failed = results.filter((r) => !r.pass);
writeFileSync(resolve(ROOT, OUT), JSON.stringify({ base: BASE, results }, null, 2));
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed -> ${OUT}`);
process.exit(failed.length === 0 ? 0 : 1);
