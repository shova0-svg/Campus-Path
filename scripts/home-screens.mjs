#!/usr/bin/env node
/**
 * Home redesign screenshot pass.
 *
 * Signs in as the throw-away audit account, seeds the student profile, and
 * captures the Home screen at every viewport the brief lists, in light and
 * dark, plus one shot of each open sheet.
 *
 *   node scripts/home-screens.mjs --tag before
 *   node scripts/home-screens.mjs --tag after
 *
 * Output lands in ui-review/home/<tag>/ (gitignored).
 *
 * The audit password comes from AUDIT_PASSWORD so it never lands in the repo.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const args = process.argv.slice(2);
const TAG = (args.find((a) => a.startsWith("--tag=")) ?? "--tag=before").split("=")[1];
const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const PASSWORD = process.env.AUDIT_PASSWORD;
const OUT = process.env.HOME_SHOTS_OUT ?? join("ui-review/home", TAG);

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

mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-360", width: 360, height: 780 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1280", width: 1280, height: 720 },
  { name: "desktop-1440", width: 1440, height: 900 },
];

const SHEETS = ["journey", "live", "notices", "places", "map", "routine"];

const report = { tag: TAG, base: BASE, shots: [], consoleErrors: [], overflow: [] };

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

async function signIn(page) {
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
}

async function seedStudentProfile(page) {
  await page.evaluate(() => {
    const profile = {
      email: "zz-test-account-owner@example.test",
      name: "Audit Owner",
      instituteId: "rpi",
      department: "cst",
      semester: 4,
      group: "A",
      shift: "1",
    };
    window.localStorage.setItem("sohoj-rasta-student-v1", JSON.stringify(profile));
    // The first-visit tour is a separate concern from Home, and it would sit
    // over the page in every screenshot. The key is the app's own.
    window.localStorage.setItem("sohoj-rasta-onboarded-v1", "1");
  });
}

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    window.localStorage.setItem("sohoj-rasta-theme-v1", t);
  }, theme);
}

/**
 * Wait until the tiles have real values.
 *
 * The tile subtitles come from live data (routine count, unread updates,
 * notices), so the shot must wait for them to arrive — otherwise the
 * screenshot shows skeletons instead of the real screen.
 */
async function waitForTiles(page) {
  try {
    await page.waitForFunction(
      () => {
        const labels = Array.from(
          document.querySelectorAll("a[aria-label], button[aria-label]"),
        ).map((e) => e.getAttribute("aria-label") ?? "");
        // Every tile carries a live value; a skeleton carries none.
        const routine = labels.find((l) => l.includes("Routine"));
        const updates = labels.find((l) => l.includes("Updates"));
        return Boolean(routine && routine.includes("ক্লাস") && updates);
      },
      { timeout: 15_000 },
    );
  } catch {
    console.log("  (warn) tiles did not all settle; capturing anyway");
  }
  // A short settle so the countdown and the layout are stable.
  await page.waitForTimeout(800);
}

/** Dismiss the onboarding tooltip so it does not sit over the page. */
async function clearOverlays(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(
      '[role="tooltip"], [data-radix-popper-content-wrapper]',
    )) {
      el.remove();
    }
  });
}

/** Horizontal overflow check: scrollWidth must not exceed clientWidth. */
async function checkOverflow(page, label) {
  const result = await page.evaluate(() => {
    const de = document.documentElement;
    const offenders = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > de.clientWidth + 1) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.getAttribute("class") ?? "").slice(0, 90),
          right: Math.round(r.right),
        });
      }
      if (offenders.length >= 5) break;
    }
    return {
      scrollWidth: de.scrollWidth,
      clientWidth: de.clientWidth,
      offenders,
    };
  });
  const overflow = result.scrollWidth > result.clientWidth;
  report.overflow.push({ label, ...result, overflow });
  console.log(
    `${overflow ? "OVERFLOW" : "ok      "}  ${label} — scrollWidth=${result.scrollWidth} clientWidth=${result.clientWidth}`,
  );
  if (overflow) console.log(`          offenders: ${JSON.stringify(result.offenders)}`);
}

for (const vp of VIEWPORTS) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: theme,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`${vp.name}/${theme}: ${m.text()}`);
    });
    page.on("pageerror", (e) => errors.push(`${vp.name}/${theme}: ${String(e)}`));

    await signIn(page);
    await seedStudentProfile(page);
    await setTheme(page, theme);

    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await waitForTiles(page);
    await clearOverlays(page);

    const file = join(OUT, `home-${vp.name}-${theme}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`shot  ${file}`);
    report.shots.push({ file, viewport: vp.name, theme });

    await checkOverflow(page, `home-${vp.name}-${theme}`);

    // A screenshot of each sheet, on phone and desktop only.
    if (vp.name === "phone-390" || vp.name === "desktop-1440") {
      for (const panel of SHEETS) {
        await page.goto(`${BASE}/?panel=${panel}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(2200);
        await clearOverlays(page);
        const sheetFile = join(OUT, `sheet-${panel}-${vp.name}-${theme}.png`);
        await page.screenshot({ path: sheetFile });
        console.log(`shot  ${sheetFile}`);
        report.shots.push({ file: sheetFile, viewport: vp.name, theme, panel });
        await checkOverflow(page, `sheet-${panel}-${vp.name}-${theme}`);
      }
    }

    report.consoleErrors.push(...errors);
    await context.close();
  }
}

writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));

console.log("\n=== console errors ===");
if (report.consoleErrors.length === 0) console.log("none");
else report.consoleErrors.forEach((e) => console.log(e));

console.log("\n=== horizontal overflow ===");
const bad = report.overflow.filter((o) => o.overflow);
console.log(bad.length === 0 ? "none" : `${bad.length} viewport(s) overflow`);

await browser.close();
