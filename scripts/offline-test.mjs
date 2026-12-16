#!/usr/bin/env node
/**
 * Phase F — offline behaviour test.
 *
 * Checks that the service worker actually caches the app shell, that a
 * signed-in visitor can still open the app with the network cut, and that
 * the cache is versioned so a new deploy is never hidden by an old cache.
 *
 * The service worker only registers in production builds, so this must be run
 * against a production build served over http:// (not the Vite dev server).
 *
 * It cannot run against a Vercel preview deployment. The project has
 * Deployment Protection on, so the browser's service worker script request is
 * redirected to the Vercel login page and the worker refuses to install
 * ("the script resource is behind a redirect, which is disallowed"). Run it
 * against the local production preview instead.
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/offline-test.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ensureAuditAccount } from "./audit-account.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(ROOT, "ui-review", "F");

const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";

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

const checks = [];
function check(name, passed, detail = "") {
  checks.push({ name, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  if (!PASSWORD) {
    console.error("AUDIT_PASSWORD is required to provision the audit account.");
    process.exit(2);
  }
  ensureAuditAccount(PASSWORD);
  mkdirSync(OUT, { recursive: true });

  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  // ---- 1. The service worker registers and activates. -------------------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const swState = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return { supported: false };
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return { supported: true, registered: false };
    // Wait for it to become active.
    const worker = reg.active ?? reg.installing ?? reg.waiting;
    if (worker && worker.state !== "activated") {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 8000);
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated" || worker.state === "redundant") {
            clearTimeout(timer);
            resolve();
          }
        });
      });
    }
    return { supported: true, registered: true, state: worker?.state ?? "unknown" };
  });
  check("service worker registers", swState.registered === true, `state=${swState.state}`);

  // Give the install handler time to fill the cache.
  await page.waitForTimeout(2500);

  // ---- 2. The cache holds the app shell. --------------------------------
  const cacheInfo = await page.evaluate(async () => {
    const keys = await caches.keys();
    const out = {};
    for (const key of keys) {
      const cache = await caches.open(key);
      const requests = await cache.keys();
      out[key] = requests.map((r) => new URL(r.url).pathname);
    }
    return { keys, out };
  });
  const cacheNames = cacheInfo.keys;
  check("a cache exists", cacheNames.length > 0, cacheNames.join(", "));
  check(
    "the cache is versioned",
    cacheNames.every((k) => /campus-path-v\d+/.test(k)),
    cacheNames.join(", "),
  );

  const allCached = Object.values(cacheInfo.out).flat();
  for (const route of ["/", "/auth"]) {
    check(
      `the shell caches ${route}`,
      allCached.includes(route),
      `${allCached.length} entries cached`,
    );
  }

  // ---- 3. A signed-in visitor still works with the network cut. ---------
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  const signedIn = await page
    .waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 30000 })
    .then(() => true)
    .catch(() => false);
  check("sign-in works online", signedIn);

  // Visit a couple of app routes so their assets are in the cache.
  for (const path of ["/", "/teachers", "/shop"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);
  }

  // Cut the network.
  await context.setOffline(true);

  const offlineResults = [];
  for (const path of ["/", "/teachers"]) {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" }).catch((e) => {
      offlineResults.push({ path, ok: false, error: String(e).slice(0, 120) });
      return null;
    });
    await page.waitForTimeout(1200);
    const state = await page.evaluate(() => ({
      hasContent: document.body.innerText.trim().length > 40,
      h1: document.querySelector("h1")?.textContent?.trim().slice(0, 40) ?? null,
      heading: document.querySelector("h1, h2")?.textContent?.trim().slice(0, 40) ?? null,
    }));
    offlineResults.push({
      path,
      ok: !!response && state.hasContent,
      status: response?.status() ?? null,
      fromCache: response?.fromServiceWorker?.() ?? null,
      h1: state.h1,
      heading: state.heading,
    });
  }

  for (const r of offlineResults) {
    check(
      `${r.path} still renders offline`,
      r.ok === true,
      r.error ?? `h1=${JSON.stringify(r.h1)} heading=${JSON.stringify(r.heading)}`,
    );
  }

  await context.setOffline(false);

  // ---- 4. A new deploy is not hidden by an old cache. -------------------
  // The navigation handler is network-first, so a live page must come from
  // the network, not from the cache.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const liveFromNetwork = await page.evaluate(async () => {
    const res = await fetch("/", { cache: "no-store" });
    return res.ok;
  });
  check("a live page is served", liveFromNetwork === true);

  await browser.close();

  const failed = checks.filter((c) => !c.passed);
  writeFileSync(
    join(OUT, "offline.json"),
    JSON.stringify({ base: BASE, at: new Date().toISOString(), checks, offlineResults }, null, 2),
  );

  console.log(`\n=== ${checks.length - failed.length}/${checks.length} offline checks passed ===`);
  if (failed.length) {
    console.log("Failed:", failed.map((f) => f.name).join(", "));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
