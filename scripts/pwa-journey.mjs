#!/usr/bin/env node
/**
 * Installed-app launch journey.
 *
 * Guards the two failures reported from the installed PWA:
 *
 *  1. The app opened on a blank, flickering landing page with nothing in the
 *     console. The standalone redirect used a full-page navigation that raced
 *     hydration, the landing page flashed before the redirect, and the
 *     service worker swallowed its errors.
 *
 *  2. A new Google user was signed into an account with default class
 *     details instead of being asked for their own.
 *
 * Output lands in ui-review/F/pwa.json (gitignored).
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const PASSWORD = process.env.AUDIT_PASSWORD;
const OUT = process.env.PWA_JOURNEY_OUT ?? join("ui-review/F", "pwa.json");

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
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

/**
 * Makes `(display-mode: standalone)` match, the way it does inside an
 * installed app window. The CDP media override does not cover display-mode,
 * so the media query itself is replaced before any page script runs.
 */
async function emulateInstalledApp(context) {
  await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      if (typeof query === "string" && query.includes("display-mode: standalone")) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addEventListener() {},
          removeEventListener() {},
          addListener() {},
          removeListener() {},
          dispatchEvent: () => false,
        };
      }
      return original(query);
    };
  });
}

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

// --- The installed app opens on the sign-in screen, not the landing page ---
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await emulateInstalledApp(context);
  const page = await context.newPage();

  const consoleLines = [];
  page.on("console", (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  const navigations = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigations.push(f.url());
  });

  await page.goto(BASE, { waitUntil: "domcontentloaded" });

  // The first painted screen must not be the marketing page.
  const early = await page.evaluate(() => ({
    text: (document.body?.innerText ?? "").trim().slice(0, 80).replace(/\s+/g, " "),
    url: location.pathname,
  }));
  const sawMarketing = /Find your way on campus|FOR POLYTECHNIC/i.test(early.text);
  check(
    "The installed app does not show the landing page",
    !sawMarketing,
    `first paint: ${JSON.stringify(early.text.slice(0, 50))}`,
  );

  // Then it must land on the sign-in screen.
  await page.waitForURL(/\/auth/, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const finalUrl = await page.evaluate(() => location.pathname);
  check(
    "The installed app lands on the sign-in screen",
    finalUrl === "/auth",
    `pathname=${finalUrl}`,
  );

  // The landing page must never be painted, at any point. The app may start
  // at "/" — that is the installed app's start_url — but it must leave for
  // the sign-in screen and never come back.
  const backOnLanding = navigations.filter(
    (u) => new URL(u).pathname === "/" && u !== navigations[0],
  );
  check(
    "The installed app does not fall back to the landing page",
    backOnLanding.length === 0,
    `navigations=${navigations.length}`,
  );

  check(
    "The launch is logged for diagnosis",
    consoleLines.some((l) => l.includes("[campus-path]")),
    `${consoleLines.filter((l) => l.includes("[campus-path]")).length} log line(s)`,
  );
  check("The launch produces no page errors", pageErrors.length === 0, pageErrors.join("; "));

  // The page must still be alive and interactive at the end.
  const alive = await page.evaluate(() => ({
    height: document.body?.scrollHeight ?? 0,
    hasInput: !!document.querySelector("input"),
  }));
  check(
    "The sign-in screen is rendered, not blank",
    alive.height > 200 && alive.hasInput,
    `height=${alive.height} input=${alive.hasInput}`,
  );

  await page.screenshot({ path: "ui-review/_dbg/pwa-installed-launch.png" });
  await context.close();
}

// --- A new account is asked for its class details before the dashboard ---
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);

  // Look like a brand-new account: no cached profile and no server row.
  await page.route("**/student_profiles**", (route) => route.abort());
  await page.evaluate(() => localStorage.removeItem("sohoj-rasta-student-v1"));

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(4000);

  const state = await page.evaluate(() => {
    const save = [...document.querySelectorAll("button")].find((b) =>
      /save profile|সেভ/i.test(b.textContent ?? ""),
    );
    return {
      url: location.pathname,
      saveDisabled: save?.disabled ?? null,
      hasName: !!document.querySelector("#setup-name"),
      hasDepartment: !!document.querySelector("#setup-department"),
      hasSemester: !!document.querySelector("#setup-semester"),
      hasShift: !!document.querySelector("#setup-shift"),
      docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });

  check(
    "A new account is sent to the setup screen",
    state.url === "/setup",
    `pathname=${state.url}`,
  );
  check(
    "The setup screen asks for the class details",
    state.hasName && state.hasDepartment && state.hasSemester && state.hasShift,
    `name=${state.hasName} dept=${state.hasDepartment} sem=${state.hasSemester} shift=${state.hasShift}`,
  );
  check(
    "Saving is blocked until a department is chosen",
    state.saveDisabled === true,
    `saveDisabled=${state.saveDisabled}`,
  );
  check("The setup screen does not overflow horizontally", !state.docOverflow);

  await page.screenshot({ path: "ui-review/_dbg/pwa-new-account-setup.png", fullPage: true });
  await context.close();
}

// --- A browser tab still shows the landing page ---
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const text = await page.evaluate(() => (document.body?.innerText ?? "").slice(0, 400));
  check("A browser tab still shows the landing page", /Find your way on campus/i.test(text), "");
  await context.close();
}

await browser.close();

const failed = results.filter((r) => !r.pass);
writeFileSync(resolve(ROOT, OUT), JSON.stringify({ base: BASE, results }, null, 2));
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed -> ${OUT}`);
process.exit(failed.length === 0 ? 0 : 1);
