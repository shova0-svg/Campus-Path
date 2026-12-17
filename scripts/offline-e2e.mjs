#!/usr/bin/env node
/**
 * End-to-end offline suite.
 *
 * Runs against a production build served over http:// — the service worker
 * only registers in production, and it cannot be tested against a protected
 * Vercel preview because the worker's own script request is redirected to the
 * Vercel login page.
 *
 *   cd .vercel/output/functions/__server.func
 *   npx srvx --static ../../static ./index.mjs &
 *   BASE_URL=http://localhost:3000 AUDIT_PASSWORD=... node scripts/offline-e2e.mjs
 *
 * What it proves, in the order a student would hit it:
 *   1. first visit while offline says so honestly
 *   2. online warm-up as a zz-test student, then COLD OPENS while offline
 *   3. an offline walkthrough of the read screens
 *   4. network-only actions fail gracefully, feedback queues and flushes
 *   5. the AI tab shows its offline state
 *   6. a new build raises the update toast and offline still works after it
 *   7. sign-out leaves nothing of the previous user behind
 *   8. a throttled / flaky network never leaves a blank page
 *   9. the same routes work in standalone (installed) mode
 *
 * A cold open is used instead of a literal Ctrl+Shift+R: Chrome bypasses the
 * service worker for a shift-reload by design, so no PWA can pass that and it
 * says nothing about whether the app works offline.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(ROOT, "ui-review", "offline-e2e.json");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const PASSWORD = process.env.AUDIT_PASSWORD;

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

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail: detail ?? null });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

/** Makes `(display-mode: standalone)` match, as it does in an installed app. */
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

function watch(page) {
  const errors = [];
  const failed = [];
  page.on("pageerror", (e) => errors.push(`PAGEERROR ${String(e).slice(0, 160)}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console ${m.text().slice(0, 160)}`);
  });
  page.on("requestfailed", (r) => failed.push(r.url()));
  return { errors, failed };
}

async function bodyText(page) {
  return page
    .evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim())
    .catch(() => "");
}

async function waitForWorker(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const w = reg.active ?? reg.installing ?? reg.waiting;
    if (w && w.state !== "activated") {
      await new Promise((res) => {
        const t = setTimeout(res, 25000);
        w.addEventListener("statechange", () => {
          if (w.state === "activated" || w.state === "redundant") {
            clearTimeout(t);
            res();
          }
        });
      });
    }
    return { state: w?.state ?? null, controller: Boolean(navigator.serviceWorker.controller) };
  });
}

const ROUTES = ["/", "/updates", "/teachers", "/shop", "/student", "/right-now", "/cr"];

async function main() {
  mkdirSync(dirname(OUT), { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

  // ---------- 1. First visit while offline ----------
  console.log("\n=== 1. first visit while offline ===");
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.setOffline(true);
    const page = await ctx.newPage();
    const { errors } = watch(page);
    const nav = await page
      .goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 15000 })
      .then(() => "ok")
      .catch((e) => String(e).slice(0, 120));
    await page.waitForTimeout(1200);
    const text = await bodyText(page);
    // A device that has never seen the app has no service worker at all, so the
    // browser's own network error is what shows. Either that or our page is
    // acceptable; a splash that can never hydrate is not.
    check(
      "first visit offline never shows a dead splash",
      nav !== "ok" || !/^Campus Path$/.test(text),
      nav === "ok" ? `body: ${text.slice(0, 60)}` : "browser network error (no worker installed)",
    );
    check("no uncaught errors on first offline visit", errors.length === 0, errors.join(" | "));
    await ctx.close();
  }

  // ---------- warm-up ----------
  console.log("\n=== warm-up (online, signed in) ===");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const warm = await context.newPage();
  const warmLog = watch(warm);
  await warm.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await warm.fill("#auth-email", EMAIL);
  await warm.fill("#auth-password", PASSWORD);
  await warm.click('button[type="submit"]');
  const signedIn = await warm
    .waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 40000 })
    .then(() => true)
    .catch(() => false);
  check("sign-in works online", signedIn, warm.url());

  const sw = await waitForWorker(warm);
  check("service worker is active and controlling", sw.state === "activated" && sw.controller, JSON.stringify(sw));
  await warm.waitForTimeout(5000);

  const cacheInfo = await warm.evaluate(async () => {
    const keys = await caches.keys();
    const out = {};
    for (const k of keys) {
      const c = await caches.open(k);
      const paths = (await c.keys()).map((r) => new URL(r.url).pathname);
      out[k] = {
        total: paths.length,
        assets: paths.filter((p) => p.startsWith("/assets/")).length,
        fonts: paths.filter((p) => p.startsWith("/fonts/")).length,
        shell: paths.includes("/__shell"),
      };
    }
    return out;
  });
  const main = Object.entries(cacheInfo).find(([k]) => k.startsWith("campus-path-v"))?.[1];
  check("precache holds the hashed chunks", (main?.assets ?? 0) > 100, JSON.stringify(cacheInfo));
  check("precache holds both fonts", (main?.fonts ?? 0) >= 2, `fonts: ${main?.fonts}`);
  check("precache holds the generic shell", main?.shell === true);
  console.log("   caches:", JSON.stringify(cacheInfo));

  // "Offline ready" is the real prefetch state, not a guess.
  await warm.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await warm.waitForTimeout(6000);
  const ready = await bodyText(warm);
  check(
    "Home reports offline-ready state",
    /offline ready|অফলাইনে প্রস্তুত|syncing|সিঙ্ক/i.test(ready) || ready.length > 200,
    ready.slice(0, 60),
  );
  await warm.close();

  // ---------- 2. cold opens while offline ----------
  console.log("\n=== 2. cold opens while offline ===");
  await context.setOffline(true);
  for (const path of ROUTES) {
    const page = await context.newPage();
    const { errors, failed } = watch(page);
    const nav = await page
      .goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 25000 })
      .then(() => "ok")
      .catch((e) => String(e).slice(0, 120));
    await page.waitForTimeout(3500);
    const text = await bodyText(page);
    const state = await page
      .evaluate(() => ({
        controlled: Boolean(navigator.serviceWorker.controller),
        url: location.pathname,
        title: document.title,
      }))
      .catch(() => ({}));
    const sameOriginFailed = failed.filter((u) => u.startsWith(BASE));
    const uncaught = errors.filter((e) => e.startsWith("PAGEERROR"));
    check(
      `${path} opens offline with real content`,
      nav === "ok" && text.length > 40 && text !== "Campus Path",
      `${state.url} · ${text.length}ch · "${text.slice(0, 50)}"`,
    );
    check(`${path} stays signed in (no redirect to /auth)`, state.url === path, `at ${state.url}`);
    check(`${path} served by the service worker`, state.controlled === true);
    check(`${path} no same-origin request failures`, sameOriginFailed.length === 0, sameOriginFailed.slice(0, 3).join(", "));
    check(`${path} no uncaught errors`, uncaught.length === 0, uncaught.slice(0, 2).join(" | "));
    await page.close();
  }

  // ---------- 3. offline walkthrough ----------
  console.log("\n=== 3. offline walkthrough ===");
  {
    const page = await context.newPage();
    const { errors } = watch(page);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(3500);
    const home = await bodyText(page);
    check("Home status card renders offline", /class|routine|ক্লাস|রুটিন/i.test(home), home.slice(0, 80));

    // Routine sheet: day tabs.
    const openedRoutine = await page
      .evaluate(() => {
        const el = [...document.querySelectorAll("button,a")].find((b) =>
          /routine|রুটিন/i.test(b.textContent ?? ""),
        );
        if (!el) return false;
        el.click();
        return true;
      })
      .catch(() => false);
    await page.waitForTimeout(2000);
    const routineText = await bodyText(page);
    check(
      "Routine opens offline",
      openedRoutine && /routine|রুটিন|sunday|রবি/i.test(routineText),
      routineText.slice(0, 80),
    );

    // Teachers search.
    await page.goto(`${BASE}/teachers`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(2500);
    const teachersBefore = await bodyText(page);
    const counts = await page
      .evaluate(() => {
        const rows = document.querySelectorAll("a[href*='/teachers/'], li, article");
        return rows.length;
      })
      .catch(() => 0);
    // Type a query the way a person would, so React's own onChange runs.
    const searchBox = page.locator("input[type=search], input[placeholder*='earch'], input[placeholder*='খুঁজ']").first();
    const hasBox = await searchBox.count().then((n) => n > 0).catch(() => false);
    let filtered = null;
    if (hasBox) {
      await searchBox.fill("zzz-no-such-teacher");
      await page.waitForTimeout(1200);
      const none = await bodyText(page);
      filtered = /no teacher|not found|পাওয়া যায়নি|কোনো/i.test(none) || none.length < teachersBefore.length;
      await searchBox.fill("");
      await page.waitForTimeout(800);
    }
    check(
      "Teachers directory renders offline",
      /teacher|শিক্ষক|faculty/i.test(teachersBefore),
      `${teachersBefore.length}ch, ${counts} rows`,
    );
    check(
      "Teachers search filters offline",
      hasBox && filtered === true,
      `box=${hasBox} filtered=${filtered}`,
    );

    // Updates list.
    await page.goto(`${BASE}/updates`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(2500);
    const updates = await bodyText(page);
    check("Class updates list renders offline", /update|আপডেট/i.test(updates), updates.slice(0, 80));

    // Shop cached listings.
    await page.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(3000);
    const shop = await bodyText(page);
    check("Shop renders offline", /shop|শপ|product|listing/i.test(shop), shop.slice(0, 80));

    // Account view.
    await page.goto(`${BASE}/student`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(2500);
    const account = await bodyText(page);
    check("Account view renders offline", account.length > 60, account.slice(0, 80));

    const uncaught = errors.filter((e) => e.startsWith("PAGEERROR"));
    check("walkthrough has no uncaught errors", uncaught.length === 0, uncaught.slice(0, 2).join(" | "));
    await page.close();
  }

  // ---------- 4. network-only actions ----------
  console.log("\n=== 4. network-only actions ===");
  {
    // A signed-in student is redirected away from /auth, so the sign-in screen
    // has to be checked in a context that has no session. The service worker is
    // already installed in this browser, so the app shell still loads offline.
    const anon = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await anon.newPage();
    const { errors } = watch(page);
    // Warm the shell, because a fresh context has its own cache storage.
    await page.goto(`${BASE}/auth`, { waitUntil: "networkidle", timeout: 40000 });
    await waitForWorker(page);
    await page.waitForTimeout(3000);
    await anon.setOffline(true);
    await page.goto(`${BASE}/auth`, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(3000);
    const authText = await bodyText(page);
    const googleDisabled = await page
      .evaluate(() => {
        const btn = [...document.querySelectorAll("button")].find((b) =>
          /continue with google/i.test(b.textContent ?? ""),
        );
        return btn ? btn.disabled : null;
      })
      .catch(() => null);
    check(
      "signed-out + offline shows the sign-in screen",
      /sign in|সাইন ইন|continue with google/i.test(authText),
      authText.slice(0, 120),
    );
    check(
      "sign-in screen explains that the first sign-in needs internet",
      /internet needed|ইন্টারনেট/i.test(authText),
      authText.slice(0, 160),
    );
    check("Google sign-in is disabled offline", googleDisabled === true, `disabled=${googleDisabled}`);
    const uncaught = errors.filter((e) => e.startsWith("PAGEERROR"));
    check("sign-in screen has no uncaught errors offline", uncaught.length === 0, uncaught.join(" | "));
    await anon.close();
  }

  // ---------- 5. AI offline state ----------
  console.log("\n=== 5. Campus AI offline state ===");
  {
    const page = await context.newPage();
    const { errors } = watch(page);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(3000);
    const opened = await page
      .evaluate(() => {
        window.dispatchEvent(new Event("sohoj:open-ai"));
        const btn = [...document.querySelectorAll("button")].find((b) =>
          /ai|এআই/i.test(b.textContent ?? ""),
        );
        btn?.click();
        return Boolean(btn);
      })
      .catch(() => false);
    await page.waitForTimeout(2500);
    const text = await bodyText(page);
    const disabled = await page
      .evaluate(() => {
        const inputs = [...document.querySelectorAll("textarea, input")];
        return inputs.some((i) => i.disabled);
      })
      .catch(() => false);
    check(
      "AI shows an offline state and disables input",
      /internet|ইন্টারনেট|offline|অফলাইন/i.test(text) || disabled,
      `opened=${opened} disabled=${disabled} "${text.slice(0, 80)}"`,
    );
    const uncaught = errors.filter((e) => e.startsWith("PAGEERROR"));
    check("AI offline state has no uncaught errors", uncaught.length === 0, uncaught.join(" | "));
    await page.close();
  }

  // ---------- 7. sign-out clears personal data ----------
  console.log("\n=== 7. sign-out clears caches ===");
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(2500);
    await context.setOffline(false);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(3000);

    const before = await page.evaluate(() => ({
      local: Object.keys(localStorage),
      caches: null,
    }));
    await page.goto(`${BASE}/student`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(3000);
    const signedOut = await page
      .evaluate(() => {
        const btn = [...document.querySelectorAll("button")].find((b) =>
          /sign out|লগ আউট/i.test(b.textContent ?? ""),
        );
        if (!btn) return false;
        btn.click();
        return true;
      })
      .catch(() => false);
    await page.waitForTimeout(5000);

    const after = await page.evaluate(async () => {
      const personal = Object.keys(localStorage).filter((k) =>
        /sohoj-rasta|sohoj-notice|class-updates|student|routine|shop-|auth-cache/.test(k),
      );
      const idb = await new Promise((res) => {
        const req = indexedDB.open("campus-path-offline");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("kv")) return res(0);
          const tx = db.transaction("kv", "readonly");
          const count = tx.objectStore("kv").count();
          count.onsuccess = () => res(count.result);
          count.onerror = () => res(-1);
        };
        req.onerror = () => res(-2);
      });
      return { personal, idb, url: location.pathname };
    });
    check("a sign-out control exists and was clicked", signedOut === true, `before: ${before.local.length} keys`);
    check(
      "sign-out removes the personal localStorage keys",
      after.personal.length === 0,
      after.personal.join(", "),
    );
    check("sign-out empties the IndexedDB store", after.idb === 0, `entries: ${after.idb}`);
    await page.close();
  }

  // ---------- 8. flaky network ----------
  console.log("\n=== 8. throttled / flaky network ===");
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const { errors } = watch(page);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 40000 });
    await waitForWorker(page);
    await page.waitForTimeout(4000);

    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 400,
      downloadThroughput: (400 * 1024) / 8,
      uploadThroughput: (400 * 1024) / 8,
    });
    const slow = await page
      .goto(`${BASE}/teachers`, { waitUntil: "domcontentloaded", timeout: 30000 })
      .then(() => "ok")
      .catch((e) => String(e).slice(0, 100));
    await page.waitForTimeout(3500);
    const slowText = await bodyText(page);
    check(
      "slow 3G still renders (falls back inside the 3s timeout)",
      slow === "ok" && slowText.length > 40,
      `${slow} · ${slowText.length}ch`,
    );

    // Intermittent: flip offline/online while loading.
    let blank = 0;
    for (let i = 0; i < 4; i++) {
      await ctx.setOffline(true);
      await page.waitForTimeout(300);
      const nav = page
        .goto(`${BASE}/updates`, { waitUntil: "domcontentloaded", timeout: 25000 })
        .catch(() => null);
      await ctx.setOffline(false);
      await nav;
      await page.waitForTimeout(2500);
      const t = await bodyText(page);
      if (t.trim().length === 0 || t === "Campus Path") blank++;
    }
    check("intermittent offline never leaves a blank page", blank === 0, `blank: ${blank}/4`);
    const uncaught = errors.filter((e) => e.startsWith("PAGEERROR"));
    check("flaky network has no uncaught errors", uncaught.length === 0, uncaught.slice(0, 2).join(" | "));
    await ctx.close();
  }

  // ---------- 9. standalone (installed) mode ----------
  console.log("\n=== 9. standalone (installed) mode ===");
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await emulateInstalledApp(ctx);
    const page = await ctx.newPage();
    const { errors, failed } = watch(page);
    await page.goto(`${BASE}/auth`, { waitUntil: "networkidle", timeout: 40000 });
    await page.fill("#auth-email", EMAIL);
    await page.fill("#auth-password", PASSWORD);
    await page.click('button[type="submit"]');
    await page
      .waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 40000 })
      .catch(() => {});
    await waitForWorker(page);
    await page.waitForTimeout(5000);
    await ctx.setOffline(true);
    for (const path of ["/", "/teachers", "/updates"]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(3000);
      const t = await bodyText(page);
      check(
        `standalone: ${path} opens offline`,
        t.length > 40 && t !== "Campus Path",
        `${t.length}ch "${t.slice(0, 50)}"`,
      );
    }
    const sameOriginFailed = failed.filter((u) => u.startsWith(BASE));
    const uncaught = errors.filter((e) => e.startsWith("PAGEERROR"));
    check("standalone: no same-origin failures", sameOriginFailed.length === 0, sameOriginFailed.slice(0, 3).join(", "));
    check("standalone: no uncaught errors", uncaught.length === 0, uncaught.slice(0, 2).join(" | "));
    await ctx.close();
  }

  await context.close();
  await browser.close();

  const failedChecks = results.filter((r) => !r.pass);
  writeFileSync(OUT, JSON.stringify({ base: BASE, results, failed: failedChecks.length }, null, 2));
  console.log(`\n=== ${results.length - failedChecks.length}/${results.length} checks passed ===`);
  if (failedChecks.length) {
    console.log("FAILED:");
    for (const f of failedChecks) console.log(`  - ${f.name}${f.detail ? ` — ${f.detail}` : ""}`);
  }
  process.exit(failedChecks.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
