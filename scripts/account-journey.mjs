#!/usr/bin/env node
/**
 * Browser journey for Task 2 — the Account Center.
 *
 * Signs in as a throw-away test account and walks the Profile tab and the
 * nested settings screens in a real browser, capturing a screenshot of each.
 * Everything it asserts is something a user can see on screen.
 *
 * Requires the test accounts from scripts/account-center-seed.sql.
 *
 * Usage: BASE_URL=http://localhost:5178 node scripts/account-journey.mjs
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const BASE = process.env.BASE_URL ?? "http://localhost:5178";
const PASSWORD = process.env.ACCOUNT_PROOF_PASSWORD ?? "Expiry!23456789";
const EMAIL = "zz-test-account-owner@example.test";
const SHOT_DIR = process.env.SHOT_DIR ?? "screenshots/account-center";

if (!URL_BASE || !KEY) {
  console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  process.exit(2);
}

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.\n  npm install --no-save playwright-core");
  process.exit(2);
}

/** Prefer the bundled Chromium, then a system Chrome. */
async function launch() {
  const options = { headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  try {
    return await chromium.launch(options);
  } catch {
    for (const channel of ["chrome", "msedge"]) {
      try {
        return await chromium.launch({ ...options, channel });
      } catch {
        /* try the next one */
      }
    }
    throw new Error("No browser available.");
  }
}

let passed = 0;
let failed = 0;

function check(label, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`PASS  ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true });
  console.log(`=== Task 2 browser journey: Account Center ===\nBASE: ${BASE}\n`);

  const browser = await launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  // --- sign in ------------------------------------------------------------
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/auth"), { timeout: 30000 });
  console.log("signed in\n");

  // --- the Profile tab opens the Account Center ---------------------------
  await page.goto(`${BASE}/student`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);

  const htmlLang = await page.getAttribute("html", "lang");
  check(
    "html lang is set from the user's preference",
    htmlLang === "en" || htmlLang === "bn",
    String(htmlLang),
  );

  const bodyText = await page.locator("main").innerText();
  check("Account Center shows the account heading", /account/i.test(bodyText));
  check("Account Center lists Edit profile", /edit profile/i.test(bodyText));
  check("Account Center lists Class info", /class info/i.test(bodyText));
  check("Account Center lists Notifications", /notifications/i.test(bodyText));
  check("Account Center lists Appearance", /appearance/i.test(bodyText));
  check("Account Center shows a sign out action", /sign out/i.test(bodyText));
  await page.screenshot({ path: join(SHOT_DIR, "01-account-center-en.png"), fullPage: true });

  // --- the language toggle switches the whole app -------------------------
  const toggle = page.locator('button[aria-label*="anguage"], button[aria-label*="ভাষা"]').first();
  check("a language toggle is present", (await toggle.count()) > 0);

  await toggle.click();
  await page.waitForTimeout(900);
  const banglaText = await page.locator("main").innerText();
  const banglaLang = await page.getAttribute("html", "lang");
  check("html lang switched to bn", banglaLang === "bn", String(banglaLang));
  check("the UI is now in Bangla", /অ্যাকাউন্ট|সেটিংস|প্রোফাইল/.test(banglaText));
  check(
    "no English account strings remain",
    !/edit profile|class info|sign out/i.test(banglaText),
    banglaText
      .split("\n")
      .filter((l) => /edit profile|class info|sign out/i.test(l))
      .join(" | "),
  );
  await page.screenshot({ path: join(SHOT_DIR, "02-account-center-bn.png"), fullPage: true });

  // --- toggle back to English --------------------------------------------
  await toggle.click();
  await page.waitForTimeout(900);
  const backToEnglish = await page.locator("main").innerText();
  check("the UI switches back to English", /edit profile/i.test(backToEnglish));
  check("html lang back to en", (await page.getAttribute("html", "lang")) === "en");

  // --- nested settings routes ---------------------------------------------
  await page.goto(`${BASE}/settings/profile`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const profileText = await page.locator("main").innerText();
  check("/settings/profile renders", /edit profile/i.test(profileText));
  check("the profile screen has a name field", (await page.locator("#profile-name").count()) > 0);
  check("the profile screen shows the email", (await page.locator("#profile-email").count()) > 0);
  check("the profile screen has an avatar control", /photo/i.test(profileText));
  await page.screenshot({ path: join(SHOT_DIR, "03-settings-profile.png"), fullPage: true });

  await page.goto(`${BASE}/settings/class`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const classText = await page.locator("main").innerText();
  check("/settings/class renders", /class info/i.test(classText));
  check(
    "the class screen has a polytechnic picker",
    (await page.locator("#class-institute").count()) > 0,
  );
  check(
    "the class screen has a semester picker",
    (await page.locator("#class-semester").count()) > 0,
  );
  check(
    "the class screen has a shift picker",
    (await page.locator("#class-shift").count()) > 0,
  );
  await page.screenshot({ path: join(SHOT_DIR, "04-settings-class.png"), fullPage: true });

  await page.goto(`${BASE}/settings/notifications`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const notifyText = await page.locator("main").innerText();
  check("/settings/notifications renders", /notifications/i.test(notifyText));
  check("it has a class reminders switch", /class reminders/i.test(notifyText));
  check("it has a notification sound switch", /notification sound/i.test(notifyText));
  await page.screenshot({
    path: join(SHOT_DIR, "05-settings-notifications.png"),
    fullPage: true,
  });

  await page.goto(`${BASE}/settings/appearance`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const appearanceText = await page.locator("main").innerText();
  check("/settings/appearance renders", /appearance/i.test(appearanceText));
  check("it offers the light theme", /light/i.test(appearanceText));
  check("it offers the dark theme", /dark/i.test(appearanceText));
  check(
    "it offers both languages",
    /English/.test(appearanceText) && /বাংলা/.test(appearanceText),
  );
  await page.screenshot({ path: join(SHOT_DIR, "06-settings-appearance.png"), fullPage: true });

  // --- the Profile tab stays highlighted on the nested screens ------------
  const profileTabOnSettings = page.locator(
    'nav[aria-label="Bottom navigation"] button[aria-label="Account"]',
  );
  const settingsCurrent = await profileTabOnSettings.first().getAttribute("aria-current");
  check(
    "the Profile tab is highlighted on a nested settings screen",
    settingsCurrent === "page",
    String(settingsCurrent),
  );

  // --- the dark theme really changes the page -----------------------------
  const darkButton = page.locator('button:has-text("Dark")').first();
  await darkButton.click();
  await page.waitForTimeout(700);
  const isDark = await page.evaluate(() =>
    document.documentElement.classList.contains("dark"),
  );
  check("choosing Dark adds the dark class to <html>", isDark);
  await page.screenshot({ path: join(SHOT_DIR, "07-appearance-dark.png"), fullPage: true });

  // Put the theme back so the account is left as it was found.
  const lightButton = page.locator('button:has-text("Light")').first();
  await lightButton.click();
  await page.waitForTimeout(500);
  const isLight = await page.evaluate(
    () => !document.documentElement.classList.contains("dark"),
  );
  check("choosing Light removes the dark class", isLight);

  // --- the bottom navigation still marks Profile as active ----------------
  await page.goto(`${BASE}/student`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const profileTab = page.locator(
    'nav[aria-label="Bottom navigation"] button[aria-label="Account"]',
  );
  check("the bottom nav has an Account tab", (await profileTab.count()) > 0);
  const current = await profileTab.first().getAttribute("aria-current");
  check("the Account tab is marked as the current page", current === "page", String(current));

  // --- the bottom nav labels follow the language --------------------------
  const navText = await page.locator('nav[aria-label="Bottom navigation"]').innerText();
  check("the nav is in English", /home/i.test(navText) && /shop/i.test(navText));
  await toggle.click();
  await page.waitForTimeout(800);
  const navBangla = await page.locator('nav[aria-label="Bottom navigation"]').innerText();
  check(
    "the nav labels are in Bangla",
    /হোম/.test(navBangla) && /শপ/.test(navBangla),
    navBangla.replace(/\n/g, " | "),
  );
  check(
    "the class profile form is in Bangla",
    /তোমার ক্লাস প্রোফাইল/.test(await page.locator("main").innerText()),
  );
  await toggle.click();
  await page.waitForTimeout(600);

  // --- no runtime errors --------------------------------------------------
  const realErrors = consoleErrors.filter(
    (e) => !/favicon|ResizeObserver|Failed to load resource.*404/i.test(e),
  );
  check("no console errors on the Account Center", realErrors.length === 0, realErrors.join(" | "));

  await browser.close();

  console.log(`\n${passed} passed, ${failed} failed`);
  console.log(`screenshots: ${SHOT_DIR}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
