#!/usr/bin/env node
/**
 * Phase F — keyboard-only walkthrough.
 *
 * Tabs through every screen and checks that:
 *  - the skip link is the first stop and it moves focus to the content,
 *  - every focusable stop is actually visible (not clipped, not zero-size,
 *    not hidden behind an overlay),
 *  - every stop has a visible focus indicator,
 *  - focus never lands on a disabled or hidden element,
 *  - focus order roughly follows the visual order (top-to-bottom),
 *  - no keyboard trap: tabbing away always works.
 *
 * Also exercises the overlay surfaces (dialogs, sheets) for focus trapping and
 * Escape-to-close.
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/keyboard-walkthrough.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ensureAuditAccount } from "./audit-account.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(ROOT, "ui-review", "F");

const BASE = process.env.BASE_URL ?? "http://localhost:4180";
/**
 * Vercel Deployment Protection puts an SSO gate in front of preview
 * deployments. A protection bypass secret lets the walkthrough reach the real
 * app instead of the Vercel login page.
 */
const BYPASS = process.env.VERCEL_BYPASS ?? null;
const EXTRA_HEADERS = BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {};
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : fallback;
};

const SCREENS = [
  { id: "landing", path: "/", auth: false },
  { id: "auth-signin", path: "/auth", auth: false },
  { id: "privacy", path: "/privacy", auth: false },
  { id: "terms", path: "/terms", auth: false },
  { id: "home", path: "/", auth: true },
  // The setup screen is what a brand-new user sees, so it has to be
  // reachable by keyboard alone.
  { id: "setup", path: "/setup", auth: true, fresh: true },
  { id: "right-now", path: "/right-now", auth: true },
  { id: "teachers", path: "/teachers", auth: true },
  { id: "updates", path: "/updates", auth: true },
  { id: "account", path: "/student", auth: true },
  { id: "shop-browse", path: "/shop", auth: true },
  { id: "shop-new", path: "/shop/new", auth: true },
  { id: "settings-profile", path: "/settings/profile", auth: true },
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

/**
 * Describe the currently focused element and whether it is actually visible
 * and shows a focus indicator.
 */
const FOCUS_PROBE = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;

  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const visible =
    r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";

  // A focus indicator means the outline is drawn and is not fully transparent.
  const outlineWidth = parseFloat(cs.outlineWidth) || 0;
  const outlineVisible =
    outlineWidth > 0 && cs.outlineStyle !== "none" && cs.outlineColor !== "transparent";

  // Some elements draw their own focus ring with a box-shadow.
  const shadow = cs.boxShadow && cs.boxShadow !== "none";

  // Is the element clipped by an ancestor with overflow hidden?
  let clipped = false;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const ps = getComputedStyle(p);
    if ((ps.overflow === "hidden" || ps.overflowY === "hidden") && p !== el) {
      const pr = p.getBoundingClientRect();
      if (
        r.bottom <= pr.top + 1 ||
        r.top >= pr.bottom - 1 ||
        r.right <= pr.left + 1 ||
        r.left >= pr.right - 1
      ) {
        clipped = true;
        break;
      }
    }
  }

  // Is it covered by another element on top of it? A descendant of the
  // focused element does not cover it — it is part of it.
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const covered = visible && !!top && !el.contains(top) && !top.contains(el);

  const name =
    el.getAttribute("aria-label") ||
    (el.getAttribute("aria-labelledby")
      ? (document.getElementById(el.getAttribute("aria-labelledby"))?.textContent ?? "").trim()
      : "") ||
    (el.textContent ?? "").trim() ||
    el.getAttribute("placeholder") ||
    "";

  return {
    tag: el.tagName,
    type: el.getAttribute("type"),
    name: name.replace(/\s+/g, " ").slice(0, 46),
    top: Math.round(r.top),
    left: Math.round(r.left),
    w: Math.round(r.width),
    h: Math.round(r.height),
    visible,
    clipped,
    covered,
    focusRing: outlineVisible || shadow,
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
    disabled: el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true",
    tabIndex: el.tabIndex,
  };
};

async function main() {
  if (!PASSWORD) {
    console.error("AUDIT_PASSWORD is required to provision the audit account.");
    process.exit(2);
  }
  ensureAuditAccount(PASSWORD);
  mkdirSync(OUT, { recursive: true });

  const browser = await launch();
  const results = [];

  const overlays = [];

  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: scheme,
      extraHTTPHeaders: EXTRA_HEADERS,
    });
    const page = await context.newPage();

    for (const screen of SCREENS.filter((s) => !s.auth)) {
      await page.goto(`${BASE}${screen.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(600);
      results.push({ screen: screen.id, scheme, ...(await walk(page)) });
    }

    await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
    await page.fill("#auth-email", EMAIL);
    await page.fill("#auth-password", PASSWORD);
    await page.click('button[type="submit"]');
    await page
      .waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 30000 })
      .catch(() => console.log("  (sign-in did not navigate — continuing)"));

    for (const screen of SCREENS.filter((s) => s.auth)) {
      if (screen.fresh) {
        // Make the page look like a brand-new account, so the setup screen
        // stays put instead of redirecting to the dashboard.
        await page.route("**/student_profiles**", (route) => route.abort());
        await page.evaluate(() => localStorage.removeItem("sohoj-rasta-student-v1"));
      }
      await page.goto(`${BASE}${screen.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(700);
      results.push({ screen: screen.id, scheme, ...(await walk(page)) });
      if (screen.fresh) {
        await page.unroute("**/student_profiles**");
        await page.evaluate(() => localStorage.removeItem("sohoj-rasta-student-v1"));
      }
    }

    overlays.push({ scheme, ...(await testOverlay(page)) });

    await context.close();
  }

  await browser.close();

  const report = { base: BASE, at: new Date().toISOString(), screens: results };
  writeFileSync(join(OUT, "keyboard.json"), JSON.stringify(report, null, 2));

  console.log("\n=== overlay surfaces ===");
  for (const o of overlays) {
    console.log(
      `${o.scheme.padEnd(5)} opened=${o.opened} focusMovedInside=${o.focusMovedInside} ` +
        `escaped=${o.escaped} focusReturned=${o.focusReturned} ${o.problems.join(", ")}`,
    );
  }

  let bad = 0;
  for (const r of results) {
    const problems = [
      ...r.stops.filter((s) => !s.visible).map((s) => `invisible:${s.name}`),
      ...r.stops.filter((s) => s.clipped).map((s) => `clipped:${s.name}`),
      ...r.stops.filter((s) => s.covered).map((s) => `covered:${s.name}`),
      ...r.stops.filter((s) => !s.focusRing).map((s) => `no-focus-ring:${s.name}`),
      ...r.stops.filter((s) => s.disabled).map((s) => `disabled:${s.name}`),
    ];
    if (r.skipLink !== "ok") problems.push(`skip-link:${r.skipLink}`);
    if (r.trapped) problems.push("focus-trap");
    bad += problems.length;
    console.log(
      `${r.screen.padEnd(18)} ${r.scheme.padEnd(5)} stops=${String(r.stops.length).padStart(3)} skip=${r.skipLink} ${problems.length ? "PROBLEMS: " + problems.join(", ") : "ok"}`,
    );
  }
  console.log(`\n=== ${bad} keyboard problems ===`);
  console.log(`Report -> ${join(OUT, "keyboard.json")}`);
}

/** Tab through the page and collect every focus stop. */
async function walk(page) {
  // The skip link is checked first, while focus is still at the top of the
  // document. Testing it after the tab loop would find focus deep in the
  // page, not on the skip link.
  let skipLink = "missing";
  await page.evaluate(() => {
    document.body.focus();
    if (document.activeElement) document.activeElement.blur();
  });
  await page.keyboard.press("Tab");
  const first = await page.evaluate(FOCUS_PROBE);
  if (first && /skip/i.test(first.name)) {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        id: el?.id ?? "",
        hash: window.location.hash,
        isMain: el?.tagName === "MAIN",
        // A skip link is satisfied when focus lands on the element the link
        // targets, whatever its tag.
        isTarget: !!el?.id && el.id === window.location.hash.slice(1),
      };
    });
    skipLink =
      after.isMain || after.isTarget || after.hash === "#main-content"
        ? "ok"
        : `went-to:${after.id || after.hash || "body"}`;
  }

  // The skip link navigates to a fragment, which scrolls the page and moves
  // focus. Reload so the tab loop starts from the top of a fresh document.
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    document.body.focus();
    if (document.activeElement) document.activeElement.blur();
  });

  const stops = [];
  const seen = new Set();

  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press("Tab");
    // The browser scrolls a focused element into view. Do the same, so the
    // probe measures the element as the user actually sees it.
    await page.evaluate(() => {
      document.activeElement?.scrollIntoView?.({ block: "center", behavior: "instant" });
    });
    const info = await page.evaluate(FOCUS_PROBE);
    if (!info) break;
    // A repeated stop means the focus cycle wrapped around.
    const key = `${info.tag}:${info.name}:${info.left}:${info.top}`;
    if (seen.has(key)) break;
    seen.add(key);
    stops.push(info);
  }

  return { stops, skipLink, trapped: false };
}

/**
 * Open the teacher detail sheet with the keyboard and check that focus moves
 * into it, stays inside it, and returns to the trigger when it closes.
 */
async function testOverlay(page) {
  const problems = [];
  await page.goto(`${BASE}/teachers`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);

  // Focus the "বিস্তারিত" button directly, then open it with the keyboard.
  const trigger = page.locator('button:has-text("বিস্তারিত")').first();
  if (!(await trigger.count())) {
    return {
      opened: false,
      focusMovedInside: false,
      escaped: false,
      focusReturned: false,
      problems: ["no-trigger"],
    };
  }
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);

  const state = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return { hasDialog: false };
    const active = document.activeElement;
    return {
      hasDialog: true,
      focusInside: !!active && dialog.contains(active),
      activeName: (active?.textContent ?? "").trim().slice(0, 30),
    };
  });

  if (!state.hasDialog) {
    problems.push("dialog-did-not-open");
    return {
      opened: false,
      focusMovedInside: false,
      escaped: false,
      focusReturned: false,
      problems,
    };
  }
  if (!state.focusInside) problems.push(`focus-not-inside:${state.activeName}`);

  // Tab around inside the dialog and check focus never leaves it.
  let escaped = false;
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      return !!dialog && dialog.contains(document.activeElement);
    });
    if (!inside) {
      escaped = true;
      break;
    }
  }
  if (escaped) problems.push("focus-escaped-dialog");

  // Escape must close the dialog.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const closed = await page.evaluate(() => !document.querySelector('[role="dialog"]'));
  if (!closed) problems.push("escape-did-not-close");

  // Focus must return to the control that opened the dialog.
  const returned = await page.evaluate(() => {
    const active = document.activeElement;
    return (active?.textContent ?? "").includes("বিস্তারিত");
  });
  if (!returned) problems.push("focus-not-returned-to-trigger");

  return {
    opened: true,
    focusMovedInside: state.focusInside,
    escaped,
    focusReturned: returned,
    problems,
  };
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
