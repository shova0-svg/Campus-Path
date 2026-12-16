#!/usr/bin/env node
/**
 * Phase C final screenshots.
 *
 * Captures the five Phase C screens at desktop (1440x900) and phone (390x844)
 * into `ui-review/C/final/`, plus a downscaled copy next to each one so the
 * full-page shot can be reviewed without zooming.
 *
 * Dev-only tool. It needs `playwright-core` and a Chromium build:
 *   npm install --no-save playwright-core
 *   npx playwright install chromium
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/phase-c-final-shots.mjs
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const OUT = process.env.FINAL_SHOTS_OUT ?? "ui-review/C/final";

if (!PASSWORD) {
  console.error("AUDIT_PASSWORD is required.");
  process.exit(2);
}

mkdirSync(OUT, { recursive: true });

/** The Phase C screens, by route. */
const SHOTS = [
  { name: "home", path: "/" },
  { name: "routine", path: "/?view=routine" },
  { name: "journey", path: "/student" },
  { name: "teachers", path: "/teachers" },
  { name: "map", path: "/?view=map" },
];

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

async function signIn(page) {
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
}

/** Remove the onboarding tooltip so it does not sit over the capture. */
async function clearOverlays(page) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(
      '[role="tooltip"], [data-radix-popper-content-wrapper]',
    )) {
      el.remove();
    }
  });
}

const VIEWPORTS = [
  { tag: "1440", width: 1440, height: 900 },
  { tag: "390", width: 390, height: 844 },
];

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  await signIn(page);

  for (const shot of SHOTS) {
    await page.goto(`${BASE}${shot.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await clearOverlays(page);
    await page.screenshot({
      path: join(OUT, `${shot.name}-${vp.tag}.png`),
      fullPage: true,
    });
    console.log(`saved ${shot.name}-${vp.tag}.png`);
  }

  await ctx.close();
}

await browser.close();
console.log(`\nFinal screenshots -> ${OUT}`);
