#!/usr/bin/env node
/**
 * Screenshot pass for the QR building details and the Places route.
 *
 * Signs in as the throw-away audit account and captures:
 *   - the building details a QR code opens, collapsed and with one room open
 *   - the Places screen with the start and the destination chosen
 *   - the walking route the two produce
 *
 * At 390x844 and 1280x720, in light and dark.
 *
 *   node scripts/qr-places-shots.mjs
 *
 * Output lands in ui-review/qr-places/ (gitignored).
 *
 * The audit password comes from AUDIT_PASSWORD so it never lands in the repo.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const PASSWORD = process.env.AUDIT_PASSWORD ?? "";
const BYPASS = process.env.VERCEL_BYPASS ?? null;
const OUT = process.env.QR_PLACES_OUT ?? join("ui-review/qr-places");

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
  { name: "390x844", width: 390, height: 844 },
  { name: "1280x720", width: 1280, height: 720 },
];

const report = { base: BASE, shots: [], consoleErrors: [], checks: [] };

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

/**
 * Removes the service worker and its caches.
 *
 * A service worker left over from an earlier build serves the old bundle, so
 * the shots would show the previous app rather than this one.
 */
async function clearServiceWorker(page) {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    for (const reg of await navigator.serviceWorker.getRegistrations()) {
      await reg.unregister();
    }
    for (const key of await caches.keys()) {
      await caches.delete(key);
    }
  });
}

/**
 * Completes the class profile when the app sends the account to /setup.
 *
 * A throw-away audit account has no class profile of its own, so the app asks
 * for one. Filling it in is what the account does the first time it opens.
 */
async function completeSetup(page) {
  if (!page.url().includes("/setup")) return;

  await page.waitForSelector("#setup-name", { timeout: 20_000 });
  await typeInto(page, "#setup-name", "Audit Owner");

  // The polytechnic, the department and the semester are selects; the audit
  // account belongs to RPI / CST / 4th semester, shift 1.
  await page.click("#setup-institute");
  await page.waitForTimeout(400);
  await page.getByRole("option").first().click();
  await page.waitForTimeout(400);

  const departmentTrigger = page.locator("#setup-department");
  if ((await departmentTrigger.count()) > 0) {
    await departmentTrigger.click();
    await page.waitForTimeout(400);
    await page.getByRole("option").first().click();
    await page.waitForTimeout(400);
  }

  const save = page.getByRole("button", { name: /Save|সেভ|Continue|পরবর্তী/i }).first();
  if ((await save.count()) > 0) {
    await save.click();
    await page.waitForTimeout(4000);
  }

  // The app only leaves /setup once it reads the saved profile back. When it
  // does not, the shots are taken from the setup form instead of Home, so the
  // journey is completed by hand: the profile is written to storage and the
  // app is sent Home.
  if (page.url().includes("/setup")) {
    await seedStudentProfile(page);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);
  }
}

/**
 * Clears a controlled React input.
 *
 * `fill()` and select-all/delete do not raise the change event a controlled
 * React input reads, so the field keeps its old value. The native value
 * setter is used instead, with an `input` event, which is what React listens
 * to.
 */
async function clearField(page, selector) {
  await page.focus(selector);
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;
    setter?.call(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, selector);
  await page.keyboard.press("End");
}

/**
 * Types into a controlled React input.
 *
 * React re-renders the field on every keystroke and puts the caret back at
 * the start, so a fast keystroke can land before the re-render and land in
 * the wrong place — the first character of the email was being dropped, which
 * turned "zz-test-..." into "z-test-...".
 *
 * The caret is pushed to the end before and after every character. The whole
 * value is then checked, and a field that did not come out right is cleared
 * and typed again, so a character that lands in the wrong place cannot
 * silently corrupt the field.
 *
 * The caret is moved with the `End` key rather than `setSelectionRange` or
 * `selectionStart`: both of those throw on an `email` input, because the HTML
 * spec forbids the selection APIs on that input type.
 */
async function typeInto(page, selector, value) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await clearField(page, selector);
    for (const ch of value) {
      await page.keyboard.press("End");
      await page.keyboard.type(ch);
      await page.keyboard.press("End");
    }
    const typed = await page.inputValue(selector);
    if (typed === value) return;
  }
  const typed = await page.inputValue(selector);
  throw new Error(
    `${selector} holds ${JSON.stringify(typed)}, expected ${JSON.stringify(value)}`,
  );
}

/**
 * Signs in and waits until the app is actually usable.
 *
 * The app answers a successful sign-in by navigating to /setup (the audit
 * account has no class profile yet) or straight to Home. The navigation is
 * client-side and can take a while, so the flow is polled rather than assumed.
 */
async function signIn(page, theme) {
  // `networkidle` never settles here — the app holds a realtime connection
  // open — so the form is waited for directly.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(`${BASE}/auth`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#auth-email", { timeout: 30_000 });
    await typeInto(page, "#auth-email", EMAIL);
    await typeInto(page, "#auth-password", PASSWORD);
    await page.keyboard.press("Enter");

    // Wait for the app to leave the auth page.
    await page
      .waitForFunction(
        () => !/\/auth(\?|$)/.test(window.location.pathname + window.location.search),
        null,
        { timeout: 20_000 },
      )
      .catch(() => {});

    await completeSetup(page);

    if (!/\/auth(\?|$)/.test(page.url())) return;
  }

  throw new Error(`sign-in did not leave the auth page (still at ${page.url()})`);
}

async function seedStudentProfile(page) {
  await page.evaluate(() => {
    window.localStorage.setItem(
      "sohoj-rasta-student-v1",
      JSON.stringify({
        email: "zz-test-account-owner@example.test",
        name: "Audit Owner",
        instituteId: "rpi",
        department: "cst",
        semester: 4,
        group: "A",
        shift: "1",
      }),
    );
    window.localStorage.setItem("sohoj-rasta-onboarded-v1", "1");
  });
}

async function setTheme(page, theme) {
  await page.evaluate((t) => window.localStorage.setItem("sohoj-rasta-theme-v1", t), theme);
}

async function clearOverlays(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(
      '[role="tooltip"], [data-radix-popper-content-wrapper]',
    )) {
      el.remove();
    }
  });
}

function check(label, ok, detail) {
  report.checks.push({ label, ok, detail });
  console.log(`${ok ? "ok      " : "FAIL    "}  ${label}${detail ? ` — ${detail}` : ""}`);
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
    return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, offenders };
  });
  const overflow = result.scrollWidth > result.clientWidth;
  check(`${label} — no horizontal overflow`, !overflow, `scrollWidth=${result.scrollWidth}`);
  if (overflow) console.log(`          offenders: ${JSON.stringify(result.offenders)}`);
}

for (const vp of VIEWPORTS) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: theme,
      deviceScaleFactor: 1,
      // Vercel Deployment Protection puts an SSO gate in front of preview
      // deployments. The bypass secret lets the journey reach the real app
      // instead of the Vercel login page. It is read from the environment and
      // is never printed.
      extraHTTPHeaders: BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {},
    });
    // The theme is written before the first page loads, so the app boots in
    // the right theme and no reload is needed afterwards — a reload would drop
    // the session the sign-in has just created.
    await context.addInitScript((t) => {
      try {
        window.localStorage.setItem("sohoj-rasta-theme-v1", t);
      } catch {
        /* storage blocked */
      }
    }, theme);
    const page = await context.newPage();
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`${vp.name}/${theme}: ${m.text()}`);
    });
    page.on("pageerror", (e) => errors.push(`${vp.name}/${theme}: ${String(e)}`));

    await clearServiceWorker(page);
    await signIn(page, theme);
    await seedStudentProfile(page);
    check(
      `${vp.name}/${theme} — the sign-in reaches the app`,
      !page.url().endsWith("/auth") && !page.url().endsWith("/auth?"),
      page.url(),
    );

    /* ---- the building a QR code opens ---- */
    await page.goto(`${BASE}/?panel=building&building=computer`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    await clearOverlays(page);

    const buildingName = await page
      .locator("h2", { hasText: "Computer Department Building" })
      .count();
    check(`${vp.name}/${theme} — the building sheet opens from the URL`, buildingName > 0);

    const file = join(OUT, `building-details-collapsed-${vp.name}-${theme}.png`);
    await page.screenshot({ path: file });
    report.shots.push({ file, viewport: vp.name, theme, screen: "building-collapsed" });
    console.log(`shot  ${file}`);
    await checkOverflow(page, `building-collapsed-${vp.name}-${theme}`);

    /* ---- one room open ---- */
    const roomButton = page.locator('button[aria-expanded]').filter({ hasText: "Room 1302" }).first();
    if ((await roomButton.count()) > 0) {
      await roomButton.click();
      await page.waitForTimeout(900);
      await clearOverlays(page);
      const roomFile = join(OUT, `building-details-room-open-${vp.name}-${theme}.png`);
      await page.screenshot({ path: roomFile });
      report.shots.push({ file: roomFile, viewport: vp.name, theme, screen: "building-room-open" });
      console.log(`shot  ${roomFile}`);
      const expanded = await roomButton.getAttribute("aria-expanded");
      check(`${vp.name}/${theme} — the room opens`, expanded === "true");
    } else {
      check(`${vp.name}/${theme} — room 1302 is on the sheet`, false);
    }

    /* ---- the Places screen, with the start and the destination chosen ---- */
    await page.goto(`${BASE}/?panel=places`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2200);
    await clearOverlays(page);

    const placesFile = join(OUT, `places-selection-${vp.name}-${theme}.png`);
    await page.screenshot({ path: placesFile });
    report.shots.push({ file: placesFile, viewport: vp.name, theme, screen: "places-selection" });
    console.log(`shot  ${placesFile}`);
    await checkOverflow(page, `places-selection-${vp.name}-${theme}`);

    // Pick the start by hand.
    const pickPlace = page.getByRole("button", { name: /Pick a place/ }).first();
    if ((await pickPlace.count()) > 0) {
      await pickPlace.click();
      await page.waitForTimeout(500);
      const mainGate = page.getByRole("button", { name: /^Main Gate/ }).first();
      if ((await mainGate.count()) > 0) {
        await mainGate.click();
        await page.waitForTimeout(400);
        check(`${vp.name}/${theme} — the start is set by hand`, true, "Main Gate");
      } else {
        check(`${vp.name}/${theme} — the start is set by hand`, false, "Main Gate not listed");
      }
    }

    // Pick the destination by room number.
    const chooseDest = page.getByRole("button", { name: /Choose a destination/ }).first();
    if ((await chooseDest.count()) > 0) {
      await chooseDest.click();
      await page.waitForTimeout(500);
      const search = page.getByLabel("Search for a place").first();
      await search.click();
      for (const ch of "1302") {
        await page.keyboard.type(ch);
        await page.keyboard.press("End");
      }
      await page.waitForTimeout(500);
      const room = page.locator('[data-testid="place-picker"]').getByText("Room 1302").first();
      if ((await room.count()) > 0) {
        await room.click();
        await page.waitForTimeout(400);
        check(`${vp.name}/${theme} — the destination is set`, true, "Room 1302");
      } else {
        check(`${vp.name}/${theme} — the destination is set`, false, "Room 1302 not found");
      }
    }

    const chosenFile = join(OUT, `places-both-chosen-${vp.name}-${theme}.png`);
    await page.screenshot({ path: chosenFile });
    report.shots.push({ file: chosenFile, viewport: vp.name, theme, screen: "places-both-chosen" });
    console.log(`shot  ${chosenFile}`);

    /* ---- the walking route ---- */
    const showRoute = page.getByRole("button", { name: /Show route/ }).first();
    const enabled = await showRoute.isEnabled();
    check(`${vp.name}/${theme} — "Show route" is live once both ends are set`, enabled);
    if (enabled) {
      await showRoute.click();
      await page.waitForTimeout(900);
      await clearOverlays(page);

      const routeFile = join(OUT, `places-route-result-${vp.name}-${theme}.png`);
      await page.screenshot({ path: routeFile });
      report.shots.push({ file: routeFile, viewport: vp.name, theme, screen: "places-route-result" });
      console.log(`shot  ${routeFile}`);

      const steps = await page.getByText("Walk", { exact: true }).count();
      check(`${vp.name}/${theme} — the route lists the steps`, steps > 0);
      await checkOverflow(page, `places-route-result-${vp.name}-${theme}`);
    }

    report.consoleErrors.push(...errors);
    await context.close();
  }
}

writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));

const failed = report.checks.filter((c) => !c.ok);
console.log(`\n=== checks ===`);
console.log(`${report.checks.length - failed.length}/${report.checks.length} passed`);

console.log("\n=== console errors ===");
if (report.consoleErrors.length === 0) console.log("none");
else report.consoleErrors.forEach((e) => console.log(e));

await browser.close();
process.exit(failed.length === 0 ? 0 : 1);
