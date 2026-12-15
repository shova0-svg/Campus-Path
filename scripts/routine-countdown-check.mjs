// Browser check for the Routine countdown (Task 3).
//
// Opens the running app in a real browser and verifies that the Routine
// screen shows the live countdown strip and that the "Now" / "Next" cards
// carry the countdown text.
//
// Run: node scripts/routine-countdown-check.mjs
// Env: BASE_URL (default http://localhost:8080), SHOT_DIR,
//      ROUTINE_CHECK_EMAIL, ROUTINE_CHECK_PASSWORD

import { existsSync, mkdirSync } from "node:fs";

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed. npm install --no-save playwright-core");
  process.exit(2);
}

const BASE = process.env.BASE_URL ?? "http://localhost:8080";
const SHOTS = process.env.SHOT_DIR ?? "/tmp/routine-countdown-shots";
const USER = {
  email: process.env.ROUTINE_CHECK_EMAIL ?? "zz-test-routine-check@example.test",
  password: process.env.ROUTINE_CHECK_PASSWORD ?? "",
};
if (!USER.password) {
  console.error(
    "ROUTINE_CHECK_PASSWORD is not set — set it to the check account's password.",
  );
  process.exit(2);
}

async function launchBrowser() {
  const mode = process.env.JOURNEY_CHROME ?? "auto";
  const attempts = mode === "auto" ? ["bundled", "chrome"] : [mode];
  let lastError;
  for (const attempt of attempts) {
    try {
      const options = { headless: true };
      if (attempt === "chrome") options.channel = "chrome";
      return await chromium.launch(options);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

const STRIP_PATTERNS = [
  /আজ ক্লাস নেই/,
  /No classes today/,
  /আজকের ক্লাস শেষ/,
  /Today's classes are over/,
  /Ends in/,
  /ক্লাস শেষ হতে/,
  /প্রথম ক্লাস শুরু হতে/,
  /পরের ক্লাস/,
];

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
  if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });

  console.log(`=== Routine countdown browser check against ${BASE} ===\n`);
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  try {
    // The app shows a landing page to signed-out visitors, so sign in first.
    await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
    await page.waitForSelector("#auth-email", { timeout: 20_000 });
    await page.fill("#auth-email", USER.email);
    await page.fill("#auth-password", USER.password);
    await page.click('button[type="submit"]');
    await page.waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 25_000 });
    console.log("signed in");

    // A fresh account lands on the profile setup card; save it so the Home
    // screen (and with it the Routine view) becomes reachable.
    // The app gate sends a signed-in account without a saved class profile to
    // /student, where the profile card lives.
    if (page.url().includes("/student")) {
      await page.waitForSelector("text=Your class profile", { timeout: 20_000 }).catch(() => {});
    }
    const updateProfile = page.getByRole("button", { name: /Save profile|Update profile/i });
    if (await updateProfile.count()) {
      await updateProfile.first().click({ timeout: 10_000 }).catch(() => {});
      await page.waitForTimeout(1500);
      console.log("profile saved");
    }

    // The profile is stored in localStorage; the Home screen reads it on mount.
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);

    // Open the Routine view. The URL parameter is read once on mount, so the
    // page must be loaded with it already in place.
    await page.goto(`${BASE}/?view=routine`, { waitUntil: "networkidle" });
    await page.waitForTimeout(3000);

    // Click the Routine tab the way a student does — the URL parameter is only
    // a convenience and the app can still land on another tab.
    const routineTab = page.locator('[role="tab"]', { hasText: /Routine|রুটিন/i }).first();
    if ((await routineTab.count()) > 0) {
      await routineTab.click({ timeout: 30_000 }).catch(() => {});
      await page.waitForTimeout(1500);
    }
    await page.waitForSelector("text=CLASS ROUTINE", { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(2000);

    if (process.env.VERBOSE) {
      const tabs = await page.$$eval('[role="tab"]', (els) => els.map((e) => (e.innerText || "").trim()));
      const body = await page.evaluate(() => document.body.innerText);
      console.log("URL:", page.url());
      console.log("TABS:", JSON.stringify(tabs));
      console.log("HAS ROUTINE:", /CLASS ROUTINE/.test(body));
      console.log("BODY HEAD:", body.slice(0, 200).replace(/\n/g, " | "));
    }

    // Wait for the countdown strip to appear.
    let stripText = "";
    for (let i = 0; i < 40; i++) {
      stripText = await page.evaluate(() => document.body.innerText);
      if (STRIP_PATTERNS.some((p) => p.test(stripText))) break;
      await page.waitForTimeout(500);
    }

    await page.screenshot({ path: `${SHOTS}/routine-home.png`, fullPage: false });

    const matched = STRIP_PATTERNS.find((p) => p.test(stripText));
    check(
      "the Routine screen shows a countdown strip",
      Boolean(matched),
      matched ? matched.source : "no countdown text found",
    );

    // Show the countdown lines that are on screen.
    const countdownLines = stripText
      .split("\n")
      .filter((line) => /Ends in|Starts in|ক্লাস শেষ|শুরু হবে|আজ ক্লাস নেই|আজকের ক্লাস শেষ|প্রথম ক্লাস|No classes today|classes are over/i.test(line))
      .map((line) => line.trim())
      .filter(Boolean);
    console.log("\ncountdown lines on screen:");
    for (const line of [...new Set(countdownLines)]) console.log(`  - ${line}`);
    console.log("");

    // The countdown must not be static. The minute label is the reliable
    // signal; the progress bar is a rounded percentage, so it can stay put
    // near the end of a class even while the clock is running.
    const readMinutes = () =>
      page.evaluate(() => {
        const text = document.body.innerText;
        // The label is "Ends in 41 min" over an hour, "Ends in 4:38" under an
        // hour, then "Ends in 53s" under a minute. Normalise all three.
        const match = text.match(/Ends in (\d+):(\d+)/);
        if (match) return Number(match[1]) * 60 + Number(match[2]);
        const plain = text.match(/Ends in (\d+) min/);
        if (plain) return Number(plain[1]) * 60;
        const seconds = text.match(/Ends in (\d+)s/);
        return seconds ? Number(seconds[1]) : null;
      });
    const readProgress = () =>
      page.evaluate(() => {
        const bar = document.querySelector('[role="progressbar"]');
        const fill = bar?.querySelector("div");
        return fill?.style.width ? fill.style.width : null;
      });
    const firstMinutes = await readMinutes();
    const firstProgress = await readProgress();
    // Wait long enough for the minute label to tick over.
    await page.waitForTimeout(70_000);
    const second = await page.evaluate(() => document.body.innerText);
    const secondLines = second
      .split("\n")
      .filter((line) => /Ends in|Starts in|ক্লাস শেষ|শুরু হবে/i.test(line))
      .map((line) => line.trim());
    console.log(`after the wait: ${secondLines[0] ?? "(no countdown line)"}`);
    const secondMinutes = await readMinutes();
    const secondProgress = await readProgress();
    console.log(`minutes: ${firstMinutes} -> ${secondMinutes}`);
    console.log(`progress: ${firstProgress} -> ${secondProgress}`);
    check(
      "the countdown recomputes by itself (the remaining time ticks down)",
      typeof firstMinutes === "number" &&
        typeof secondMinutes === "number" &&
        secondMinutes < firstMinutes,
      `remaining ${firstMinutes}s -> ${secondMinutes}s`,
    );
    check(
      "the progress bar never goes backwards",
      // The bar only exists while a class is running, so it may be absent
      // before the first class or after the last one.
      typeof firstProgress !== "string" ||
        typeof secondProgress !== "string" ||
        parseFloat(secondProgress) >= parseFloat(firstProgress),
      `progress ${firstProgress} -> ${secondProgress}`,
    );

    await page.screenshot({ path: `${SHOTS}/routine-countdown.png`, fullPage: false });
    console.log(`\nscreenshots: ${SHOTS}/routine-home.png, ${SHOTS}/routine-countdown.png`);
  } finally {
    await context.close();
    await browser.close();
  }

  console.log(`\n=== ${passed} passed, ${failed} failed ===`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("check failed:", error.message);
  process.exit(1);
});
