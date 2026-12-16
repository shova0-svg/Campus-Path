#!/usr/bin/env node
/**
 * Phase F — axe-core accessibility audit.
 *
 * Runs axe-core against every screen at every target viewport, in light and
 * dark, for both the signed-out public pages and the signed-in app screens.
 * Writes a machine-readable report to `ui-review/F/axe.json`.
 *
 * axe-core is injected from the local `node_modules` copy, so the audit never
 * makes a third-party request.
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/axe-audit.mjs
 *   node scripts/axe-audit.mjs --viewports=390x844,1440x900
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ensureAuditAccount } from "./audit-account.mjs";

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

const BASE = process.env.BASE_URL ?? "http://localhost:4180";
/**
 * Vercel Deployment Protection puts an SSO gate in front of preview
 * deployments. A protection bypass secret lets the audit reach the real app
 * instead of the Vercel login page, which would otherwise be audited.
 */
const BYPASS = process.env.VERCEL_BYPASS ?? null;
const EXTRA_HEADERS = BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {};
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const OUT = join(ROOT, "ui-review", "F");

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : fallback;
};

const ALL_VIEWPORTS = [
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1280x720", width: 1280, height: 720 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
];

const requested = (arg("viewports", "") || "")
  .split(",")
  .filter(Boolean)
  .map((v) => {
    const [w, h] = v.split("x").map(Number);
    return { name: v, width: w, height: h };
  });

const VIEWPORTS = requested.length ? requested : ALL_VIEWPORTS;

/** Every screen, with how to reach it. */
const SCREENS = [
  { id: "landing", path: "/", auth: false },
  { id: "auth-signin", path: "/auth", auth: false },
  { id: "privacy", path: "/privacy", auth: false },
  { id: "terms", path: "/terms", auth: false },
  { id: "home", path: "/", auth: true },
  // The setup screen is what a brand-new user sees. The audit account has a
  // profile, so the screen would redirect away; blocking the profile query
  // makes it render exactly as it does for a new Google user.
  { id: "setup", path: "/setup", auth: true, fresh: true },
  { id: "home-panel", path: "/?panel=places", auth: true },
  { id: "home-map-panel", path: "/?panel=map", auth: true },
  { id: "home-routine-panel", path: "/?panel=routine", auth: true },
  { id: "right-now", path: "/right-now", auth: true },
  { id: "teachers", path: "/teachers", auth: true },
  { id: "updates", path: "/updates", auth: true },
  { id: "cr", path: "/cr", auth: true },
  { id: "account", path: "/student", auth: true },
  { id: "settings-profile", path: "/settings/profile", auth: true },
  { id: "settings-class", path: "/settings/class", auth: true },
  { id: "settings-notifications", path: "/settings/notifications", auth: true },
  { id: "settings-appearance", path: "/settings/appearance", auth: true },
  { id: "settings-about", path: "/settings/about", auth: true },
  { id: "shop-browse", path: "/shop", auth: true },
  { id: "shop-new", path: "/shop/new", auth: true },
  { id: "shop-my", path: "/shop/my", auth: true },
  { id: "shop-wishlist", path: "/shop/wishlist", auth: true },
  { id: "shop-inbox", path: "/shop/inbox", auth: true },
  { id: "shop-requests", path: "/shop/requests", auth: true },
];

/**
 * Rules that are not actionable for this app:
 * - `color-contrast` is checked by scripts/design-contrast.mjs against the
 *   token pairs, and axe reports false positives on the navy landing hero
 *   where the gold is a gradient over a fixed navy ground.
 * - `landmark-one-main`/`region` fire on the marketing landing page, which is
 *   a single scrolling document with no <main>.
 */
const RULES = {
  "color-contrast": { enabled: false },
  "landmark-one-main": { enabled: false },
  region: { enabled: false },
};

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

/** Inject axe and run it, returning only the violations. */
async function runAxe(page) {
  await page.evaluate(AXE_SOURCE);
  return page.evaluate(async (rules) => {
    const result = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
      },
      rules,
      resultTypes: ["violations"],
    });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.nodes.slice(0, 5).map((n) => ({
        target: n.target,
        html: (n.html ?? "").slice(0, 220),
        failureSummary: (n.failureSummary ?? "").split("\n").slice(0, 4).join(" | "),
      })),
      nodeCount: v.nodes.length,
    }));
  }, RULES);
}

async function main() {
  if (!PASSWORD) {
    console.error("AUDIT_PASSWORD is required to provision the audit account.");
    process.exit(2);
  }
  ensureAuditAccount(PASSWORD);
  mkdirSync(OUT, { recursive: true });

  const browser = await launch();
  const report = { base: BASE, at: new Date().toISOString(), screens: [] };
  let totalViolations = 0;

  for (const vp of VIEWPORTS) {
    for (const scheme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        colorScheme: scheme,
        isMobile: vp.width < 640,
        hasTouch: vp.width < 640,
        extraHTTPHeaders: EXTRA_HEADERS,
      });
      const page = await context.newPage();

      for (const screen of SCREENS.filter((s) => !s.auth)) {
        await page.goto(`${BASE}${screen.path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(700);
        const violations = await runAxe(page);
        totalViolations += violations.length;
        report.screens.push({ id: screen.id, path: screen.path, vp: vp.name, scheme, violations });
        console.log(
          `${screen.id.padEnd(20)} ${vp.name} ${scheme.padEnd(5)} violations=${violations.length}` +
            (violations.length
              ? `  ${violations.map((v) => `${v.id}(${v.impact})`).join(" ")}`
              : ""),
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
        if (screen.fresh) {
          // Make the page look like a brand-new account: no cached profile
          // and no profile row from the server, so the setup form stays put.
          await page.route("**/student_profiles**", (route) => route.abort());
          await page.evaluate(() => localStorage.removeItem("sohoj-rasta-student-v1"));
        }
        await page.goto(`${BASE}${screen.path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(800);
        const violations = await runAxe(page);
        totalViolations += violations.length;
        report.screens.push({ id: screen.id, path: screen.path, vp: vp.name, scheme, violations });
        console.log(
          `${screen.id.padEnd(20)} ${vp.name} ${scheme.padEnd(5)} violations=${violations.length}` +
            (violations.length
              ? `  ${violations.map((v) => `${v.id}(${v.impact})`).join(" ")}`
              : ""),
        );
        if (screen.fresh) {
          await page.unroute("**/student_profiles**");
          await page.evaluate(() => localStorage.removeItem("sohoj-rasta-student-v1"));
        }
      }

      await context.close();
    }
  }

  await browser.close();

  // Roll the violations up so the summary is about distinct problems, not
  // about how many screens happened to show them.
  const byRule = new Map();
  for (const s of report.screens) {
    for (const v of s.violations) {
      const key = v.id;
      if (!byRule.has(key))
        byRule.set(key, {
          id: v.id,
          impact: v.impact,
          help: v.help,
          helpUrl: v.helpUrl,
          screens: 0,
          nodes: 0,
          examples: [],
        });
      const e = byRule.get(key);
      e.screens += 1;
      e.nodes += v.nodeCount;
      if (e.examples.length < 3) {
        for (const n of v.nodes) {
          if (e.examples.length >= 3) break;
          e.examples.push({
            screen: s.id,
            vp: s.vp,
            scheme: s.scheme,
            target: n.target,
            html: n.html,
            failureSummary: n.failureSummary,
          });
        }
      }
    }
  }
  report.summary = [...byRule.values()].sort((a, b) => b.nodes - a.nodes);

  writeFileSync(join(OUT, "axe.json"), JSON.stringify(report, null, 2));

  console.log(`\n=== axe summary: ${totalViolations} violation instances ===`);
  if (!report.summary.length) {
    console.log("No violations.");
  }
  for (const r of report.summary) {
    console.log(`- ${r.id} [${r.impact}] ${r.help}`);
    console.log(`  screens=${r.screens} nodes=${r.nodes}`);
    for (const ex of r.examples) {
      console.log(`   ${ex.screen} ${ex.vp}/${ex.scheme}: ${JSON.stringify(ex.target)}`);
      console.log(`     ${ex.html}`);
      if (ex.failureSummary) console.log(`     ${ex.failureSummary}`);
    }
  }
  console.log(`\nReport -> ${join(OUT, "axe.json")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
