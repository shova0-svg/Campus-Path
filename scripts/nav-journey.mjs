#!/usr/bin/env node
/**
 * Phase B navigation journey.
 *
 * Signs in as the throw-away audit account, completes the class-profile
 * onboarding once (so `/` is the real home screen rather than the setup
 * gate), then walks the four key routes and reports which sidebar item is
 * marked active. Also exercises the collapse control and both action
 * buttons (Feedback dialog, Admin panel).
 *
 * Usage:
 *   BASE_URL=http://localhost:5180 node scripts/nav-journey.mjs
 *
 * Reads SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / AUDIT_PASSWORD from the
 * environment, exactly like scripts/ui-audit.mjs.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const BASE = process.env.BASE_URL ?? "http://localhost:5180";
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const OUT = process.env.NAV_JOURNEY_OUT ?? "ui-review/B/nav-journey";

if (!URL_BASE || !KEY) {
  console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  process.exit(2);
}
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

async function launch() {
  const options = { headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  try {
    return await chromium.launch(options);
  } catch {
    for (const channel of ["chrome", "msedge"]) {
      try {
        return await chromium.launch({ ...options, channel });
      } catch {
        /* next */
      }
    }
    throw new Error("No browser available.");
  }
}

/** Which sidebar / bottom-bar items are currently marked active. */
async function activeItems(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll(
      'nav a[aria-current="page"], nav button[aria-current="page"]',
    )) {
      out.push((el.textContent ?? "").trim().slice(0, 40));
    }
    return out;
  });
}

/** Names of the visible navigation entries, for the label check. */
async function navLabels(page) {
  return page.evaluate(() => {
    const nav = document.querySelector("nav");
    if (!nav) return [];
    return Array.from(nav.querySelectorAll("a, button"))
      .map((el) => (el.textContent ?? "").trim())
      .filter(Boolean);
  });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));

  // Sign in.
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page
    .waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 30000 })
    .catch(() => console.log("  (sign-in did not navigate — continuing)"));

  // The app's entry gate reads the class profile from localStorage
  // (STUDENT_KEY), and sends signed-in visitors without one to /student.
  // Seed the same profile the onboarding form persists so `/` is the real
  // home screen for the rest of the journey.
  const PROFILE = {
    email: EMAIL,
    name: "Audit Student",
    instituteId: "rpi",
    department: "Computer Science & Technology",
    semester: 6,
    group: "",
    shift: "1",
  };
  await page.evaluate((profile) => {
    window.localStorage.setItem("sohoj-rasta-student-v1", JSON.stringify(profile));
  }, PROFILE);
  console.log("  seeded class profile into localStorage");

  // Reload so the shell picks up the profile before the route walk.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  console.log(`  after profile seed: ${new URL(page.url()).pathname}`);

  const results = { routes: [], labels: [], actions: {}, collapse: null, consoleErrors: [] };

  results.labels = await navLabels(page);

  // Active state per route.
  const ROUTES = [
    { path: "/", expect: "Home" },
    { path: "/teachers", expect: "Teachers" },
    { path: "/student", expect: "Profile" },
    { path: "/settings/profile", expect: "Settings" },
  ];
  for (const r of ROUTES) {
    await page.goto(`${BASE}${r.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);
    const active = await activeItems(page);
    results.routes.push({
      path: r.path,
      expect: r.expect,
      active,
      url: new URL(page.url()).pathname,
    });
    console.log(
      `${r.path.padEnd(18)} -> ${new URL(page.url()).pathname.padEnd(18)} active=[${active.join(", ")}] expect=${r.expect}`,
    );
    await page.screenshot({ path: join(OUT, `route${r.path.replace(/\//g, "_")}.png`) });
  }

  // Collapse control.
  await page.goto(`${BASE}/teachers`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const widthBefore = await page.evaluate(
    () => document.querySelector("nav")?.getBoundingClientRect().width ?? 0,
  );
  const toggled = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      /collapse|expand|সংকুচিত|প্রসারিত/i.test(
        `${b.getAttribute("aria-label") ?? ""} ${b.textContent ?? ""}`,
      ),
    );
    if (!btn) return false;
    btn.click();
    return true;
  });
  await page.waitForTimeout(700);
  const widthAfter = await page.evaluate(
    () => document.querySelector("nav")?.getBoundingClientRect().width ?? 0,
  );
  results.collapse = { toggled, widthBefore, widthAfter };
  console.log(`collapse: toggled=${toggled} width ${widthBefore} -> ${widthAfter}`);
  await page.screenshot({ path: join(OUT, "collapsed.png") });
  // Expand again.
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      /expand|প্রসারিত/i.test(`${b.getAttribute("aria-label") ?? ""} ${b.textContent ?? ""}`),
    );
    btn?.click();
  });
  await page.waitForTimeout(500);

  // Action buttons: Feedback and Admin.
  await page.goto(`${BASE}/teachers`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const feedback = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("nav button")).find((b) =>
      /feedback|মতামত|প্রতিক্রিয়া/i.test(b.textContent ?? ""),
    );
    if (!btn) return { clicked: false };
    btn.click();
    return { clicked: true, label: (btn.textContent ?? "").trim() };
  });
  await page.waitForTimeout(1200);
  const feedbackDialog = await page.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"]');
    return dlg ? (dlg.textContent ?? "").trim().slice(0, 80) : null;
  });
  results.actions.feedback = { ...feedback, dialog: feedbackDialog };
  console.log(`feedback: clicked=${feedback.clicked} dialog=${feedbackDialog ? "open" : "none"}`);
  await page.screenshot({ path: join(OUT, "feedback-open.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);

  // Admin opens the panel on the home screen.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  // Make sure no other dialog is open before testing the Admin action.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const admin = await page.evaluate(() => {
    // The shell renders the nav items; match on the button whose label is
    // the Admin entry. Look in any nav, and fall back to a title attribute.
    const buttons = Array.from(document.querySelectorAll("nav button"));
    const btn =
      buttons.find((b) => /^(admin|অ্যাডমিন)$/i.test((b.textContent ?? "").trim())) ??
      buttons.find((b) => /admin|অ্যাডমিন/i.test(b.getAttribute("title") ?? "")) ??
      buttons.find((b) => /admin|অ্যাডমিন/i.test(b.textContent ?? ""));
    if (!btn) {
      return {
        clicked: false,
        reason: "no admin button",
        navButtons: buttons.map((b) => (b.textContent ?? "").trim()),
      };
    }
    btn.click();
    return { clicked: true, label: (btn.textContent ?? "").trim() };
  });
  await page.waitForTimeout(1800);
  const adminState = await page.evaluate(() => {
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
    return {
      url: location.pathname,
      dialogCount: dialogs.length,
      dialogText: dialogs.map((d) => (d.textContent ?? "").trim().slice(0, 120)),
      hasAdminText: /admin|অ্যাডমিন/i.test(document.body.innerText ?? ""),
    };
  });
  results.actions.admin = { ...admin, ...adminState };
  console.log(
    `admin: clicked=${admin.clicked} url=${adminState.url} dialogs=${adminState.dialogCount} adminText=${adminState.hasAdminText}`,
  );
  if (adminState.dialogText.length)
    console.log(`  dialog text: ${adminState.dialogText.join(" | ")}`);
  await page.screenshot({ path: join(OUT, "admin-open.png") });

  const realErrors = consoleErrors.filter(
    (e) => !/favicon|ResizeObserver|Failed to load resource/i.test(e),
  );
  results.consoleErrors = realErrors.slice(0, 5);
  console.log(`console errors: ${realErrors.length}`);

  writeFileSync(join(OUT, "nav-journey.json"), JSON.stringify(results, null, 2));
  await browser.close();
  console.log(`\n-> ${OUT}/nav-journey.json`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
