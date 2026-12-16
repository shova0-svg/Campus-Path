#!/usr/bin/env node
/**
 * Phase A UI audit — screenshots of every screen at every target viewport,
 * in light and dark, plus DOM-based layout checks.
 *
 * This is a dev-only tool. It needs `playwright-core` (already used by the
 * shop journey) and a Chromium build:
 *
 *   npm install --no-save playwright-core
 *   npx playwright install chromium
 *
 * It signs in as a throw-away `zz-test-` account on the dedicated test
 * institute so no real account is touched, and it writes only into
 * `ui-review/<phase>/` (gitignored).
 *
 * Usage:
 *   BASE_URL=http://localhost:5179 node scripts/ui-audit.mjs
 *   node scripts/ui-audit.mjs --phase=A --viewports=390x844,1280x720
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureAuditAccount } from "./audit-account.mjs";

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const BASE = process.env.BASE_URL ?? "http://localhost:5179";
// Throw-away `zz-test-` account credentials. Read from the environment so no
// password is committed to the repository.
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";

// The audit account is disposable — create it (with its CR assignment for
// one class) if it is not there yet, so a run never depends on leftover
// state from an earlier session.
if (!PASSWORD) {
  console.error("AUDIT_PASSWORD is required to provision the audit account.");
  process.exit(2);
}
ensureAuditAccount(PASSWORD);

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : fallback;
};

const PHASE = arg("phase", "A");
const OUT = `ui-review/${PHASE}`;

const ALL_VIEWPORTS = [
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1280x720", width: 1280, height: 720 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "2560x1440", width: 2560, height: 1440 },
];

const requested = (arg("viewports", "") || "")
  .split(",")
  .filter(Boolean)
  .map((v) => {
    const [w, h] = v.split("x").map(Number);
    return { name: v, width: w, height: h };
  });

const TARGETS = requested.length ? requested : ALL_VIEWPORTS;

/** Every screen in the app, with how to reach it. */
const SCREENS = [
  { id: "landing", path: "/", auth: false, note: "public landing page" },
  { id: "auth-signin", path: "/auth", auth: false, note: "sign-in screen" },
  { id: "home", path: "/", auth: true, note: "home / today" },
  { id: "right-now", path: "/right-now", auth: true, note: "right now on campus" },
  { id: "teachers", path: "/teachers", auth: true, note: "teacher directory" },
  { id: "updates", path: "/updates", auth: true, note: "class updates" },
  { id: "cr", path: "/cr", auth: true, note: "CR section" },
  { id: "account", path: "/student", auth: true, note: "account centre" },
  { id: "settings-profile", path: "/settings/profile", auth: true, note: "edit profile" },
  { id: "settings-class", path: "/settings/class", auth: true, note: "class info" },
  {
    id: "settings-notifications",
    path: "/settings/notifications",
    auth: true,
    note: "notification prefs",
  },
  {
    id: "settings-appearance",
    path: "/settings/appearance",
    auth: true,
    note: "appearance",
  },
  { id: "settings-about", path: "/settings/about", auth: true, note: "about" },
  { id: "shop-browse", path: "/shop", auth: true, note: "shop browse" },
  { id: "shop-new", path: "/shop/new", auth: true, note: "shop sell form" },
  { id: "shop-my", path: "/shop/my", auth: true, note: "my shop" },
  { id: "shop-wishlist", path: "/shop/wishlist", auth: true, note: "wishlist" },
  { id: "shop-inbox", path: "/shop/inbox", auth: true, note: "shop inbox" },
  { id: "shop-requests", path: "/shop/requests", auth: true, note: "my requests" },
];

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.\n  npm install --no-save playwright-core");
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
    throw new Error("No browser available. Run: npx playwright install chromium");
  }
}

/** Layout facts that do not need a screenshot to see. */
async function inspect(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflowing = doc.scrollWidth > doc.clientWidth + 1;

    // Elements whose text is cut off by their own box.
    const clipped = [];
    for (const el of document.querySelectorAll("main *, header *, nav *")) {
      if (!(el instanceof HTMLElement)) continue;
      const style = getComputedStyle(el);
      if (style.overflow === "visible" && style.textOverflow !== "ellipsis") continue;
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
        const text = (el.textContent ?? "").trim().slice(0, 40);
        if (text) clipped.push({ tag: el.tagName, text, cls: el.className?.toString().slice(0, 60) });
      }
    }

    // Touch targets that are too small.
    const smallTargets = [];
    for (const el of document.querySelectorAll("button, a[href], input, select, [role='tab']")) {
      if (!(el instanceof HTMLElement)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.height < 44 || r.width < 44) {
        const text = (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName)
          .trim()
          .slice(0, 30);
        smallTargets.push({ text, w: Math.round(r.width), h: Math.round(r.height) });
      }
    }

    // Icon-only buttons with no accessible name.
    const unnamedIcons = [];
    for (const el of document.querySelectorAll("button, a[href]")) {
      if (!(el instanceof HTMLElement)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const hasText = (el.textContent ?? "").trim().length > 0;
      const name =
        el.getAttribute("aria-label") ??
        el.getAttribute("title") ??
        el.querySelector("img")?.getAttribute("alt");
      // A control can also be named by reference, e.g. `aria-labelledby`
      // pointing at the visible label. That counts as a name.
      const labelledBy = el.getAttribute("aria-labelledby");
      const labelledText = labelledBy
        ? (document.getElementById(labelledBy)?.textContent ?? "").trim()
        : "";
      // A form control can be named by an associated <label for="id">, which
      // is the standard way to label a select or an input.
      const id = el.getAttribute("id");
      const labelText = id
        ? (document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent ?? "").trim()
        : "";
      if (!hasText && !name && !labelledText && !labelText) {
        unnamedIcons.push(el.className?.toString().slice(0, 70));
      }
    }

    const main = document.querySelector("main");
    const mainRect = main?.getBoundingClientRect();
    // The real content column is the centred container inside the shell, not
    // the <main> wrapper (which also spans the area beside the sidebar).
    const container =
      document.querySelector(".shell-container") ??
      document.querySelector("[data-shell-content]") ??
      main;
    const containerRect = container?.getBoundingClientRect();

    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      horizontalOverflow: overflowing,
      clipped: clipped.slice(0, 8),
      smallTargets: smallTargets.slice(0, 10),
      smallTargetCount: smallTargets.length,
      unnamedIcons: unnamedIcons.slice(0, 8),
      unnamedIconCount: unnamedIcons.length,
      mainWidth: mainRect ? Math.round(mainRect.width) : null,
      contentWidth: containerRect ? Math.round(containerRect.width) : null,
      contentLeft: containerRect ? Math.round(containerRect.left) : null,
      viewportWidth: window.innerWidth,
      h1: document.querySelector("h1")?.textContent?.trim().slice(0, 60) ?? null,
      hasFooter: !!document.querySelector("footer"),
      bodyFont: getComputedStyle(document.body).fontFamily.split(",")[0],
      htmlLang: document.documentElement.lang,
    };
  });
}

async function main() {
  if (!URL_BASE || !KEY) {
    console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
    process.exit(2);
  }
  mkdirSync(OUT, { recursive: true });

  const browser = await launch();
  const report = { base: BASE, phase: PHASE, screens: [] };

  for (const vp of TARGETS) {
    for (const scheme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        colorScheme: scheme,
        isMobile: vp.width < 640,
        hasTouch: vp.width < 640,
      });
      const page = await context.newPage();
      const consoleErrors = [];
      page.on("console", (m) => {
        if (m.type() === "error") consoleErrors.push(m.text());
      });
      page.on("pageerror", (e) => consoleErrors.push(String(e)));

      // Signed-out pass first (landing + auth).
      for (const screen of SCREENS.filter((s) => !s.auth)) {
        await page.goto(`${BASE}${screen.path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(700);
        const file = join(OUT, `${screen.id}-${vp.name}-${scheme}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const facts = await inspect(page);
        report.screens.push({ id: screen.id, path: screen.path, vp: vp.name, scheme, ...facts });
        console.log(
          `${screen.id.padEnd(22)} ${vp.name} ${scheme}  overflow=${facts.horizontalOverflow} main=${facts.mainWidth}/${facts.viewportWidth} small=${facts.smallTargetCount} unnamed=${facts.unnamedIconCount}`,
        );
      }

      // Sign in for the app screens.
      await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
      await page.fill("#auth-email", EMAIL);
      await page.fill("#auth-password", PASSWORD);
      await page.click('button[type="submit"]');
      await page
        .waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 30000 })
        .catch(() => console.log("  (sign-in did not navigate — continuing)"));

      for (const screen of SCREENS.filter((s) => s.auth)) {
        await page.goto(`${BASE}${screen.path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(800);
        const file = join(OUT, `${screen.id}-${vp.name}-${scheme}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const facts = await inspect(page);
        const realErrors = consoleErrors.filter(
          (e) => !/favicon|ResizeObserver|Failed to load resource/i.test(e),
        );
        report.screens.push({
          id: screen.id,
          path: screen.path,
          vp: vp.name,
          scheme,
          ...facts,
          consoleErrors: realErrors.slice(0, 3),
        });
        console.log(
          `${screen.id.padEnd(22)} ${vp.name} ${scheme}  overflow=${facts.horizontalOverflow} main=${facts.mainWidth}/${facts.viewportWidth} small=${facts.smallTargetCount} unnamed=${facts.unnamedIconCount} err=${realErrors.length}`,
        );
        consoleErrors.length = 0;
      }

      await context.close();
    }
  }

  await browser.close();
  writeFileSync(join(OUT, "audit.json"), JSON.stringify(report, null, 2));
  console.log(`\nScreenshots + audit.json -> ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
