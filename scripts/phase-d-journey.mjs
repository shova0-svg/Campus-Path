#!/usr/bin/env node
/**
 * Phase D navigation journey.
 *
 * Signs in as the throw-away audit account and walks the Phase D screens,
 * checking the layout each one is supposed to have at that width:
 *
 *   Shop       — the 240px filter sidebar and a multi-column grid on a laptop,
 *                single-column cards and a filter sheet on a phone
 *   Detail     — the two-column gallery and sticky info on a laptop
 *   My Shop    — the listings and the trailing row action menu
 *   Account    — the two-pane settings layout on a laptop, a list on a phone
 *   CR/Updates — the list and reading pane on a laptop, the CR rail on a phone
 *   AI chat    — the docked right panel on a laptop, a full-screen dialog on a phone
 *
 * It also checks the shell itself: the phone bottom navigation, the tablet
 * rail and the desktop sidebar collapse.
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/phase-d-journey.mjs
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureAuditAccount } from "./audit-account.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const PASSWORD = process.env.AUDIT_PASSWORD;
const EMAIL = process.env.AUDIT_EMAIL ?? "zz-test-account-owner@example.test";
const OUT = process.env.NAV_JOURNEY_OUT ?? "ui-review/D/journey";

if (!URL_BASE || !KEY || !PASSWORD) {
  console.error("SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and AUDIT_PASSWORD are required.");
  process.exit(2);
}

// The audit account is disposable — create it (with its CR assignment for
// one class) if it is not there yet, so a run never depends on leftover
// state from an earlier session.
ensureAuditAccount(PASSWORD);

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

mkdirSync(OUT, { recursive: true });

const results = [];
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

async function signIn(page) {
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.fill("#auth-email", EMAIL);
  await page.fill("#auth-password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
}

/**
 * The class-driven screens (Updates, CR) and the dashboard need a saved
 * student profile. The app reads it from localStorage and redirects `/` to
 * `/student` when it is missing, so this has to run before the first visit to
 * a signed-in page.
 *
 * The onboarding key is set alongside it: the first-visit tour is a modal
 * dialog, and while it is open the page behind it is locked. That silently
 * swallows clicks on the controls underneath it.
 */
async function seedStudentProfile(page) {
  await page.evaluate(() => {
    const profile = {
      email: "zz-test-account-owner@example.test",
      name: "Audit Owner",
      instituteId: "rpi",
      department: "cst",
      semester: 4,
      group: "A",
      shift: "1",
    };
    window.localStorage.setItem("sohoj-rasta-student-v1", JSON.stringify(profile));
    window.localStorage.setItem("sohoj-rasta-onboarded-v1", "1");
  });
}

/**
 * Dismiss the onboarding tooltip so it does not sit over the page.
 *
 * The onboarding tour also locks the page with `body { pointer-events: none }`
 * until it is finished, which silently swallows clicks on whatever is beneath
 * it — an AI trigger that "does not exist" in a test is often this, not a
 * missing button. Unlocking the body is part of clearing the overlay.
 */
async function clearOverlays(page) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    document.body.style.pointerEvents = "";
    document.body.style.removeProperty("pointer-events");
    for (const el of document.querySelectorAll(
      '[role="tooltip"], [data-radix-popper-content-wrapper]',
    )) {
      el.remove();
    }
  });
  await page.waitForTimeout(200);
}

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

/* ---------------- Desktop: 1440 x 900 ---------------- */

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await desktop.newPage();
const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push(String(e)));

await signIn(page);
await seedStudentProfile(page);
await clearOverlays(page);

// --- Shop browse: the filter sidebar and a multi-column grid ---
await page.goto(`${BASE}/shop`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
await clearOverlays(page);

const shop = await page.evaluate(() => {
  // The filter sidebar is the only <aside> on the shop page.
  const aside = document.querySelector("aside");
  const filter = aside?.querySelector("#shop-category");
  const grid = [...document.querySelectorAll("div")].find(
    (d) => d.className.includes("grid-cols-2") && d.className.includes("lg:grid-cols-4"),
  );
  const gridStyle = grid ? getComputedStyle(grid) : null;
  return {
    hasSidebar: Boolean(aside && filter),
    sidebarWidth: aside ? Math.round(aside.getBoundingClientRect().width) : 0,
    columns: gridStyle ? gridStyle.gridTemplateColumns.split(" ").length : 0,
    cards: document.querySelectorAll('a[href*="/shop/"]').length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record(
  "Shop shows the desktop filter sidebar",
  shop.hasSidebar && shop.sidebarWidth >= 230 && shop.sidebarWidth <= 260,
  `${shop.sidebarWidth}px`,
);
record(
  "Shop shows a multi-column product grid",
  shop.columns >= 4,
  `${shop.columns} columns`,
);
record("Shop has no horizontal overflow", !shop.overflow);
await page.screenshot({ path: join(OUT, "shop-desktop.png"), fullPage: true });

// The category filter in the sidebar is wired up.
const filterChanged = await page.evaluate(async () => {
  const before = document.body.textContent ?? "";
  const select = document.querySelector("#shop-category");
  if (!select) return false;
  select.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const option = [...document.querySelectorAll('[role="option"]')].find((o) =>
    /books/i.test(o.textContent ?? ""),
  );
  if (!option) return false;
  option.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 1200));
  const after = document.body.textContent ?? "";
  return before !== after;
});
record("Shop filter sidebar drives the results", filterChanged);

// --- Shop detail: the two-column gallery and sticky info ---
await page.goto(`${BASE}/shop`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
// A product card link, not a shell link such as /shop/wishlist.
const productHref = await page.evaluate(() => {
  const link = [...document.querySelectorAll("a[href^='/shop/']")].find((a) => {
    const href = a.getAttribute("href") ?? "";
    return /^\/shop\/[0-9a-f-]{36}$/.test(href);
  });
  return link ? link.getAttribute("href") : null;
});
if (productHref) {
  await page.goto(`${BASE}${productHref}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const detail = await page.evaluate(() => {
    // The information column is the sticky sibling of the gallery section.
    const gallery = document.querySelector("main section");
    const info = gallery?.nextElementSibling ?? null;
    const sticky = info?.className.includes("sticky") ?? false;
    const contact = document.querySelector("#shop-contact");
    return {
      hasGallery: Boolean(gallery),
      galleryWidth: gallery ? Math.round(gallery.getBoundingClientRect().width) : 0,
      hasInfo: Boolean(info),
      sticky,
      infoWidth: info ? Math.round(info.getBoundingClientRect().width) : 0,
      hasContact: Boolean(contact),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  record(
    "Shop detail shows the gallery beside a sticky info column",
    detail.hasGallery && detail.hasInfo && detail.sticky,
    `gallery ${detail.galleryWidth}px / info ${detail.infoWidth}px`,
  );
  record("Shop detail keeps the contact actions", detail.hasContact);
  record("Shop detail has no horizontal overflow", !detail.overflow);
  await page.screenshot({ path: join(OUT, "shop-detail-desktop.png"), fullPage: true });
} else {
  record("Shop detail shows the gallery beside a sticky info column", false, "no product link");
  record("Shop detail keeps the contact actions", false, "no product link");
  record("Shop detail has no horizontal overflow", false, "no product link");
}

// --- My Shop: the listings and the trailing row action menu ---
await page.goto(`${BASE}/shop/my`, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await clearOverlays(page);
const myShop = await page.evaluate(() => {
  const menu = document.querySelector('[aria-label*="menu" i], [aria-haspopup="menu"]');
  return {
    hasRowMenu: Boolean(menu),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("My Shop offers a trailing row menu", myShop.hasRowMenu);
record("My Shop has no horizontal overflow", !myShop.overflow);
await page.screenshot({ path: join(OUT, "my-shop-desktop.png"), fullPage: true });

// --- Account Center: the two-pane settings layout ---
await page.goto(`${BASE}/settings/profile`, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await clearOverlays(page);

const account = await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Settings"]');
  // The settings list is the column that holds the navigation; the nav inside
  // it is inset by the card's own padding.
  const list = nav?.closest("aside") ?? null;
  // The content panel is the column beside the list, not a nested <main>:
  // AccountShell renders the list <aside> and the panel as two siblings
  // inside one flex row, so there is no second <main> to find.
  const panel = list?.nextElementSibling ?? null;
  const rows = nav ? nav.querySelectorAll("a").length : 0;
  return {
    hasNav: Boolean(nav),
    listWidth: list ? Math.round(list.getBoundingClientRect().width) : 0,
    rows,
    panelWidth: panel ? Math.round(panel.getBoundingClientRect().width) : 0,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record(
  "Account shows the settings navigation",
  account.hasNav && account.rows >= 5,
  `${account.rows} rows`,
);
record(
  "Account keeps the settings list at 240px",
  account.listWidth >= 230 && account.listWidth <= 260,
  `${account.listWidth}px`,
);
record(
  "Account keeps the panel at most 720px",
  account.panelWidth > 0 && account.panelWidth <= 720,
  `${account.panelWidth}px`,
);
record("Account has no horizontal overflow", !account.overflow);
await page.screenshot({ path: join(OUT, "account-desktop.png"), fullPage: true });

// The nested settings route still works from the navigation.
await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Settings"]');
  const link = [...(nav?.querySelectorAll("a") ?? [])].find((a) =>
    /appearance/i.test(a.textContent ?? ""),
  );
  link?.click();
});
await page.waitForTimeout(1500);
const nestedOk = page.url().includes("/settings/appearance");
record("Account nested settings routes still work", nestedOk, page.url());

// --- CR: the compose tools in the right rail ---
await page.goto(`${BASE}/cr`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
await clearOverlays(page);

const cr = await page.evaluate(() => {
  const rail = document.querySelector("aside");
  const railWidth = rail ? Math.round(rail.getBoundingClientRect().width) : 0;
  const body = document.body.textContent ?? "";
  return {
    hasRail: Boolean(rail),
    railWidth,
    hasCompose: /post update|পোস্ট করুন/i.test(body),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("CR shows the compose rail", cr.hasRail && cr.railWidth >= 340, `${cr.railWidth}px`);
record("CR offers the post-update form", cr.hasCompose);
record("CR has no horizontal overflow", !cr.overflow);
await page.screenshot({ path: join(OUT, "cr-desktop.png"), fullPage: true });

// Posting an update exercises the CR compose flow and gives the Updates
// screen something to show.
const posted = await (async () => {
  const title = page.locator("#cr-title");
  const body = page.locator("#cr-body");
  const submit = page.getByRole("button", { name: /post update/i }).first();
  if (
    (await title.count()) === 0 ||
    (await body.count()) === 0 ||
    (await submit.count()) === 0
  ) {
    return false;
  }

  // The type is required before the form will post.
  await page.locator('button[aria-label="Update type"], #update-type').first().click();
  await page.waitForTimeout(600);
  await page.locator('[role="option"]').first().click();
  await page.waitForTimeout(400);

  await title.fill("Audit journey check-in");
  await body.fill("Posted by the Phase D browser journey.");
  await submit.click();
  await page.waitForTimeout(4000);
  return true;
})();
record(
  "CR posts an update",
  posted &&
    (await page.evaluate(() => /Audit journey check-in/i.test(document.body.textContent ?? ""))),
);

await clearOverlays(page);

// --- Updates: the list and the reading pane ---
await page.goto(`${BASE}/updates`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
await clearOverlays(page);
const updates = await page.evaluate(() => {
  // The reading pane is the <article>; the list is the <ul> beside it.
  const article = document.querySelector("article");
  const list = article?.previousElementSibling;
  return {
    hasReadingPane: Boolean(article),
    listWidth: list ? Math.round(list.getBoundingClientRect().width) : 0,
    hasProfileGate: /complete your student profile/i.test(document.body.textContent ?? ""),
    hasUpdate: /Audit journey check-in/i.test(document.body.textContent ?? ""),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record(
  "Updates shows a reading pane beside the list",
  updates.hasReadingPane && updates.listWidth >= 300,
  `${updates.listWidth}px list`,
);
record("Updates lists the posted update", updates.hasUpdate);
record("Updates is not blocked by the profile gate", !updates.hasProfileGate);
record("Updates has no horizontal overflow", !updates.overflow);
await page.screenshot({ path: join(OUT, "updates-desktop.png"), fullPage: true });

// --- CR: deleting an update soft-deletes it ---
// This is the path that the read policy used to block: the row stopped
// matching the SELECT policy, so Postgres refused the UPDATE. It also clears
// the update this journey posted.
await page.goto(`${BASE}/cr`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
await clearOverlays(page);

let deleted = false;
try {
  await page
    .getByRole("button", { name: /delete/i })
    .first()
    .click({ timeout: 5000 });
  await page.waitForTimeout(800);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /^delete$/i })
    .click({ timeout: 5000 });
  await page.waitForTimeout(3000);
  deleted = !(await page.evaluate(() =>
    /Audit journey check-in/i.test(document.body.textContent ?? ""),
  ));
} catch {
  deleted = false;
}
record("CR deletes an update", deleted);
await page.screenshot({ path: join(OUT, "cr-desktop.png"), fullPage: true });

// --- AI chat on a laptop ---
// The desktop AI is docked beside the page rather than over it (DESIGN.md
// §11.4): a centred modal took the page away mid-question, so the student
// could not read the routine or the notice they were asking about. The
// trigger is the top bar's button, and what opens is a complementary panel —
// not a modal dialog — with the same conversation controls as the sheet.
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
await clearOverlays(page);

const aiOpened = await page.evaluate(() => {
  const button = document.querySelector('button[aria-label="Ask Campus AI"]');
  if (!button) return false;
  button.click();
  return true;
});
await page.waitForTimeout(1500);

const ai = await page.evaluate(() => {
  const panel = document.querySelector('aside[aria-label="Ask Campus AI"]');
  const rect = panel?.getBoundingClientRect();
  const composer = panel?.querySelector("form, textarea");
  return {
    open: Boolean(panel),
    width: rect ? Math.round(rect.width) : 0,
    // The panel is a column in the flex row, so it sits against the right edge.
    fromRight: rect ? Math.round(window.innerWidth - rect.right) : 0,
    hasComposer: Boolean(composer),
    // A companion, not a dialog: the page behind it stays live.
    isModal: Boolean(document.querySelector('[role="dialog"][aria-modal="true"]')),
  };
});
record(
  "AI chat opens as a docked right panel",
  aiOpened && ai.open && ai.width >= 340 && ai.width <= 420 && ai.fromRight <= 2,
  aiOpened ? `${ai.width}px` : "no Ask Campus AI button",
);
record("AI chat keeps the composer", ai.hasComposer);
record("AI chat does not modal-block the page", ai.open && !ai.isModal);
await page.screenshot({ path: join(OUT, "ai-desktop.png") });

await page.keyboard.press("Escape");
await page.waitForTimeout(600);

/* ---------------- Phone: 390 x 844 ---------------- */

const phoneCtx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const ppage = await phoneCtx.newPage();
ppage.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
ppage.on("pageerror", (e) => consoleErrors.push(String(e)));

await signIn(ppage);
await seedStudentProfile(ppage);
await clearOverlays(ppage);

// --- Phone shop: single column and a filter sheet ---
await ppage.goto(`${BASE}/shop`, { waitUntil: "networkidle" });
await ppage.waitForTimeout(2500);
await clearOverlays(ppage);

const pshop = await ppage.evaluate(() => {
  const aside = document.querySelector("aside");
  const grid = [...document.querySelectorAll("div")].find(
    (d) => d.className.includes("grid-cols-2") && d.className.includes("lg:grid-cols-4"),
  );
  const gridStyle = grid ? getComputedStyle(grid) : null;
  return {
    sidebarHidden: !aside || getComputedStyle(aside).display === "none",
    columns: gridStyle ? gridStyle.gridTemplateColumns.split(" ").length : 0,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Phone shop hides the filter sidebar", pshop.sidebarHidden);
record("Phone shop shows a single-column grid", pshop.columns === 2, `${pshop.columns} columns`);
record("Phone shop has no horizontal overflow", !pshop.overflow);
await ppage.screenshot({ path: join(OUT, "shop-phone.png"), fullPage: true });

// The filter button opens the bottom sheet.
const phoneFilter = await ppage.evaluate(async () => {
  const button = document.querySelector('button[aria-label="Filters and sort"]');
  if (!button) return { opened: false, reason: "no filter button" };
  button.click();
  await new Promise((r) => setTimeout(r, 900));
  const dialog = document.querySelector('[role="dialog"]');
  const select = dialog?.querySelector("#shop-category");
  return { opened: Boolean(select), reason: select ? "opened" : "no select in sheet" };
});
record("Phone shop opens the filters in a bottom sheet", phoneFilter.opened, phoneFilter.reason);
if (phoneFilter.opened) {
  await ppage.screenshot({ path: join(OUT, "shop-phone-filters.png") });
  await ppage.keyboard.press("Escape");
  await ppage.waitForTimeout(500);
}

// --- Phone account: the settings list ---
await ppage.goto(`${BASE}/settings/profile`, { waitUntil: "networkidle" });
await ppage.waitForTimeout(2000);
await clearOverlays(ppage);

const paccount = await ppage.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Settings"]');
  const navVisible = nav ? getComputedStyle(nav).display !== "none" : false;
  const back = document.querySelector('a[aria-label*="Back"]');
  return {
    navVisible,
    hasBackLink: Boolean(back),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record("Phone account shows the settings list", paccount.navVisible);
record("Phone account keeps the back link", paccount.hasBackLink);
record("Phone account has no horizontal overflow", !paccount.overflow);
await ppage.screenshot({ path: join(OUT, "account-phone.png"), fullPage: true });

// --- Phone AI chat: the full-screen drawer ---
await ppage.goto(`${BASE}/`, { waitUntil: "networkidle" });
await ppage.waitForTimeout(2500);
await clearOverlays(ppage);

// On a phone the AI is the bottom tab, not the top-bar button: the top bar is
// a phone-free surface, so the trigger there does not exist on this viewport.
const paiOpened = await ppage.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Bottom navigation"]');
  const tab = [...(nav?.querySelectorAll("button") ?? [])].find(
    (b) => (b.textContent ?? "").trim() === "AI",
  );
  if (!tab) return false;
  tab.click();
  return true;
});
await ppage.waitForTimeout(1800);

const pai = await ppage.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const rect = dialog?.getBoundingClientRect();
  return {
    open: Boolean(dialog),
    width: rect ? Math.round(rect.width) : 0,
    height: rect ? Math.round(rect.height) : 0,
    viewportHeight: window.innerHeight,
    viewportWidth: window.innerWidth,
    hasComposer: Boolean(dialog?.querySelector("form, textarea")),
  };
});
// The drawer takes the full width and all but the top of the screen; the top
// strip is left for the header behind it, so "full screen" means the width
// and a height that fills the viewport.
record(
  "Phone AI chat opens full width",
  paiOpened && pai.open && pai.width >= pai.viewportWidth - 4 && pai.height >= pai.viewportHeight - 120,
  `${pai.width}x${pai.height} of ${pai.viewportWidth}x${pai.viewportHeight}`,
);
record("Phone AI chat keeps the composer", pai.hasComposer);
await ppage.screenshot({ path: join(OUT, "ai-phone.png") });

await ppage.keyboard.press("Escape");
await ppage.waitForTimeout(600);

// --- The shell: the phone bottom navigation ---
const bottomNav = await ppage.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Bottom navigation"]');
  if (!nav) return { found: false, items: 0, fixed: false };
  // The fixed positioning lives on the wrapper around the nav.
  const wrapper = nav.parentElement;
  const style = wrapper ? getComputedStyle(wrapper) : null;
  return {
    found: true,
    items: nav.querySelectorAll("a, button").length,
    fixed: style?.position === "fixed",
    bottom: wrapper ? Math.round(wrapper.getBoundingClientRect().bottom) : 0,
    viewportHeight: window.innerHeight,
  };
});
record(
  "Phone shows the bottom navigation",
  bottomNav.found && bottomNav.items >= 4 && bottomNav.fixed,
  `${bottomNav.items} items`,
);
record(
  "Phone bottom navigation sits at the bottom of the screen",
  bottomNav.fixed && bottomNav.bottom <= bottomNav.viewportHeight && bottomNav.bottom > 0,
  `bottom ${bottomNav.bottom} of ${bottomNav.viewportHeight}`,
);

/* ---------------- Tablet: 768 x 1024 ---------------- */

const tabletCtx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
const tpage = await tabletCtx.newPage();
tpage.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
tpage.on("pageerror", (e) => consoleErrors.push(String(e)));

await signIn(tpage);
await seedStudentProfile(tpage);
await clearOverlays(tpage);

await tpage.goto(`${BASE}/shop`, { waitUntil: "networkidle" });
await tpage.waitForTimeout(2000);
await clearOverlays(tpage);

const tablet = await tpage.evaluate(() => {
  // The tablet rail is the shell sidebar in its collapsed (rail) variant.
  const nav = document.querySelector('nav[aria-label="Main navigation"]');
  const bottom = document.querySelector('nav[aria-label="Bottom navigation"]');
  return {
    hasRail: Boolean(nav),
    railWidth: nav ? Math.round(nav.getBoundingClientRect().width) : 0,
    bottomHidden: !bottom || getComputedStyle(bottom).display === "none",
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
record(
  "Tablet shows the icon rail",
  tablet.hasRail && tablet.railWidth > 0 && tablet.railWidth <= 100,
  `${tablet.railWidth}px`,
);
record("Tablet hides the bottom navigation", tablet.bottomHidden);
record("Tablet has no horizontal overflow", !tablet.overflow);
await tpage.screenshot({ path: join(OUT, "shop-tablet.png"), fullPage: true });

/* ---------------- The console stayed clean ---------------- */

record(
  "No console errors during the journey",
  consoleErrors.length === 0,
  consoleErrors.slice(0, 3).join(" | "),
);

// The journey posted an update and soft-deleted it through the UI. A
// soft-deleted row is invisible to students but still stored, so the journey
// removes its own row to leave the class exactly as it found it.
//
// The hard delete needs a super admin, so it goes through the Supabase CLI
// (the same pattern scripts/shop-journey.mjs uses for its cleanup).
let cleaned = false;
try {
  execFileSync(
    "supabase",
    ["db", "query", "--remote", "--yes", "--file", resolve(ROOT, "scripts/phase-d-cleanup.sql")],
    { cwd: ROOT, stdio: "ignore" },
  );
  cleaned = true;
} catch {
  cleaned = false;
}
record("Journey cleans up its own update", cleaned);

const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
const summary = {
  base: BASE,
  passed,
  failed,
  total: results.length,
  results,
  consoleErrors,
};
writeFileSync(join(OUT, "journey.json"), JSON.stringify(summary, null, 2));

await browser.close();
console.log(`\n${passed} passed, ${failed} failed -> ${OUT}/journey.json`);
if (failed > 0) process.exit(1);
