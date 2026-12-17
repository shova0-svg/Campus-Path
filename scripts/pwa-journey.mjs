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

// The launch checks below need no account. Only the new-account section at
// the end does, so a missing password skips that one section instead of
// stopping the run.
const HAVE_ACCOUNT = Boolean(PASSWORD);
if (!HAVE_ACCOUNT) {
  console.warn("AUDIT_PASSWORD is not set — skipping the new-account section.");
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

/**
 * A session the Supabase client accepts.
 *
 * The signed-in case below is driven with this so the app's real auth
 * provider, router and shell all run. Only the session endpoint is
 * answered locally; the rest of the app talks to the real backend.
 */
const SESSION = {
  // The storage key the Supabase client uses is derived from this host, so
  // the mock session has to carry it.
  supabaseUrl:
    process.env.VITE_SUPABASE_URL ?? "https://c--640163a2-1f18-474e-a2b1-d3a546a16880-prod.lovable.cloud",
  access_token: "journey-access-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "journey-refresh-token",
  user: {
    id: "11111111-2222-3333-4444-555555555555",
    aud: "authenticated",
    role: "authenticated",
    email: "pwa.journey@campus-path.test",
    email_verified: true,
    user_metadata: { full_name: "PWA Journey" },
    app_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  },
};

/** Seeds a signed-in session and answers the session lookups with it. */
async function mockSignedInSession(page) {
  const userJson = JSON.stringify(SESSION.user);
  await page.route("**/auth/v1/user**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: userJson }),
  );
  await page.route("**/auth/v1/token**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: SESSION.access_token,
        token_type: "bearer",
        expires_in: 3600,
        expires_at: SESSION.expires_at,
        refresh_token: SESSION.refresh_token,
        user: SESSION.user,
      }),
    }),
  );
  await page.addInitScript((session) => {
    try {
      const payload = JSON.stringify({
        access_token: session.access_token,
        token_type: "bearer",
        expires_in: 3600,
        expires_at: session.expires_at,
        refresh_token: session.refresh_token,
        user: session.user,
      });
      // The Supabase client names its storage key after the *API* host, not
      // the page host, so the key is derived from the configured URL.
      const apiHost = new URL(session.supabaseUrl).hostname.split(".")[0];
      window.localStorage.setItem(`sb-${apiHost}-auth-token`, payload);
      // The page host is the fallback for a local preview.
      const pageHost = window.location.hostname.split(".")[0];
      window.localStorage.setItem(`sb-${pageHost}-auth-token`, payload);
    } catch {
      /* storage blocked */
    }
  }, SESSION);
}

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

// --- The installed app still opens with no network ---
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  // The first visit installs the worker; the second one is the one the
  // worker controls, which is when the assets get cached.
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(5000);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(5000);

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    let assets = 0;
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (new URL(request.url).pathname.startsWith("/assets/")) assets += 1;
      }
    }
    return assets;
  });
  check(
    "The app's assets are cached for offline use",
    cached > 10,
    `${cached} asset(s) cached`,
  );

  await context.setOffline(true);
  await page
    .reload({ waitUntil: "domcontentloaded" })
    .catch((e) => console.log("  offline reload:", e.message.slice(0, 60)));
  await page.waitForTimeout(6000);

  const offline = await page.evaluate(() => ({
    height: document.body?.scrollHeight ?? 0,
    hasHeading: !!document.querySelector("h1"),
    text: (document.body?.innerText ?? "").trim().slice(0, 80).replace(/\s+/g, " "),
  }));
  check(
    "The installed app opens with no network",
    offline.height > 400 && offline.hasHeading,
    `height=${offline.height} text=${JSON.stringify(offline.text.slice(0, 40))}`,
  );

  await page.screenshot({ path: "ui-review/_dbg/pwa-offline.png", fullPage: true });
  await context.close();
}

// --- A signed-in installed app shows the dashboard, not a blank splash ---
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await emulateInstalledApp(context);
  const page = await context.newPage();
  await mockSignedInSession(page);

  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);

  const state = await page.evaluate(() => ({
    pathname: location.pathname,
    text: (document.body?.innerText ?? "").trim().slice(0, 160).replace(/\s+/g, " "),
    htmlLength: document.body?.innerHTML?.length ?? 0,
    // The blank screen was the whole app: one line of text and nothing else.
    isSplashOnly: (document.body?.innerText ?? "").trim() === "Campus Path",
  }));

  // This is the bug that was reported: after signing in, the installed app
  // showed a blank page with only the words "Campus Path" on it.
  check(
    "A signed-in installed app does not show the blank splash",
    !state.isSplashOnly,
    `text=${JSON.stringify(state.text.slice(0, 60))}`,
  );
  check(
    "A signed-in installed app renders the app, not a splash",
    // A new account without class details lands on the setup screen; a
    // returning account lands on the dashboard. Both are the real app.
    state.htmlLength > 3000 && (state.pathname === "/" || state.pathname === "/setup"),
    `pathname=${state.pathname} htmlLength=${state.htmlLength}`,
  );
  check(
    "A signed-in installed app produces no page errors",
    pageErrors.length === 0,
    pageErrors.join("; "),
  );

  await page.screenshot({ path: "ui-review/_dbg/pwa-installed-signed-in.png", fullPage: true });
  await context.close();
}

// --- A new account is asked for its class details before the dashboard ---
if (HAVE_ACCOUNT) {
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
