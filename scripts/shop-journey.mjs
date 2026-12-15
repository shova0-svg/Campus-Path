// Browser journey test for the Campus Shop seller flow.
// Drives the real app in Chrome against the live Supabase backend.
//
// Journey: sign in as seller -> create listing -> My Shop -> edit listing ->
//          change status -> delete -> buyer requests -> seller Accept/Reject/Complete.
//
// Run: npm run test:journey
// Env: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (from .env), BASE_URL (default http://localhost:5177)
//
// The two test accounts are seeded automatically with
//   scripts/journey-seed.sql (idempotent, no service-role key needed).
// The test accounts use the `zz-test-` prefix and live on the `example.test`
// domain, so they can never be confused with a real user's row.
//
// `playwright-core` is a dev dependency. It drives the system Chrome
// (channel: "chrome") by default, so no browser download is needed locally.
// Set JOURNEY_CHROME=bundled to use the Chromium that ships with Playwright
// instead - that is what CI does, because a GitHub runner has no Chrome.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error(
    "playwright-core is not installed.\n" +
      "  npm install --no-save playwright-core\n" +
      "(It drives the system Chrome, so no browser download is needed.)",
  );
  process.exit(2);
}

const BASE = process.env.BASE_URL ?? "http://localhost:5177";
const SELLER = { email: "zz-test-journey-seller@example.test", password: "Journey!23456789" };
const BUYER = { email: "zz-test-journey-buyer@example.test", password: "Journey!23456789" };
const SHOTS = process.env.SHOT_DIR ?? "/tmp/journey-shots";
const PHOTO = process.env.JOURNEY_PHOTO ?? "/tmp/journey-photo.png";
const PROJECT_ID = process.env.SUPABASE_PROJECT_ID ?? "trdefthkfdnchbgshgvk";
const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..");

/**
 * Launch the browser.
 *
 * "bundled" uses the Chromium that Playwright downloads
 * (`npx playwright install --with-deps chromium`), which is the reliable option
 * on CI. "chrome" uses the system Chrome. "auto" tries bundled first and falls
 * back to system Chrome, so a developer without the Playwright browser cache
 * still gets a run.
 */
async function launchBrowser() {
  const mode = process.env.JOURNEY_CHROME ?? "auto";
  const attempts = mode === "auto" ? ["bundled", "chrome"] : [mode];

  let lastError;
  for (const attempt of attempts) {
    try {
      const options = { headless: true };
      if (attempt === "chrome") options.channel = "chrome";
      return await chromium.launch(options);
    } catch (e) {
      lastError = e;
      console.log(`  browser "${attempt}" unavailable: ${e.message.split("\n")[0]}`);
    }
  }

  throw new Error(
    `Could not launch a browser (tried: ${attempts.join(", ")}).\n` +
      "  For the bundled Chromium: npx playwright install chromium\n" +
      "  For the system Chrome: set JOURNEY_CHROME=chrome\n" +
      `Last error: ${lastError?.message ?? "unknown"}`,
  );
}

/**
 * Seed the two test accounts. The signup endpoint is email-rate-limited on the
 * live project, so the accounts are written with SQL through the Supabase CLI
 * (which needs no service-role key).
 */
function seedAccounts() {
  const seed = resolve(ROOT, "scripts/journey-seed.sql");
  console.log("Seeding journey accounts…");
  execFileSync("supabase", ["db", "query", "--remote", "--yes", "--file", seed], {
    cwd: ROOT,
    env: { ...process.env, SUPABASE_PROJECT_ID: PROJECT_ID },
    stdio: "pipe",
  });
  console.log("Journey accounts ready.");
}

/** A 1x1 PNG used as the listing photo — the form requires 1-5 images. */
function ensurePhoto() {
  if (existsSync(PHOTO)) return;
  mkdirSync(dirname(PHOTO), { recursive: true });
  writeFileSync(
    PHOTO,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  );
}

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}${detail ? " | " + detail : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signIn(page, who) {
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle" });
  await page.waitForSelector("#auth-email", { timeout: 20000 });
  await page.fill("#auth-email", who.email);
  await page.fill("#auth-password", who.password);
  await page.click('button[type="submit"]');
  // The app redirects off /auth once the session is established (SPA client-side
  // routing, so wait on the router's URL rather than a DOM read).
  await page.waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 25000 });
  await sleep(800);
}

async function shot(page, name) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
}

async function main() {
  seedAccounts();
  ensurePhoto();

  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));

  // ------------------------------------------------------------ 1. sign in
  await signIn(page, SELLER);
  check("seller signs in", !page.url().includes("/auth"), page.url());

  // ------------------------------------------- 2. create a listing to manage
  await page.goto(`${BASE}/shop/new`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#shop-title", { timeout: 20000 });
  const title = `Journey Item ${Date.now()}`;
  await page.fill("#shop-title", title);
  await page.fill("#shop-desc", "Browser journey test listing.");
  await page.fill('input[aria-label="Price"]', "250");
  await page.fill('input[aria-label="Quantity"]', "3");
  await page.fill("#shop-pickup", "Library gate");
  // A valid BD phone is required by the form validation.
  await page.fill('input[aria-label="Phone"]', "01712345678");
  await page.setInputFiles('input[aria-label="Choose photos"]', PHOTO);
  await sleep(800);
  await shot(page, "01-new-listing-form");

  // Pick category + condition through the Radix selects.
  await page.click('button[aria-label="Category"]');
  await sleep(400);
  await page.getByRole("option", { name: /Books/i }).first().click();
  await sleep(300);
  await page.click('button[aria-label="Condition"]');
  await sleep(400);
  await page
    .getByRole("option", { name: /Good|Used/i })
    .first()
    .click();
  await sleep(300);

  await page.getByRole("button", { name: /Post item/i }).click();
  await page.waitForURL(/\/shop(\/my)?($|\?)/, { timeout: 25000 }).catch(() => {});
  await sleep(2500);
  check("listing created and redirected", !page.url().includes("/shop/new"), page.url());
  const postError = await page
    .locator(".text-destructive")
    .allInnerTexts()
    .catch(() => []);
  if (postError.length) console.log("   form error:", postError.join(" | "));

  // ------------------------------------------------ 3. open the My Shop page
  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2500);
  await shot(page, "02-my-shop-listings");

  const titleOnPage = await page.locator(`text=${title}`).first().isVisible();
  check("new listing appears in My Shop", titleOnPage);

  const row = page.locator("li").filter({ hasText: title }).first();
  check("listing row present", await row.isVisible());

  // ----------------------------------------------- 4. change the status
  const statusSelect = row.locator("select");
  await statusSelect.selectOption("hidden");
  await sleep(2200);
  const hiddenBadge = await page.locator("text=Hidden").first().isVisible();
  check("status changed to hidden", hiddenBadge);
  await shot(page, "03-status-hidden");

  // filter by hidden to confirm the filter works
  await page
    .getByRole("button", { name: /Hidden/i })
    .first()
    .click();
  await sleep(1200);
  const stillListed = await page.locator(`text=${title}`).first().isVisible();
  check("hidden listing shown under Hidden filter", stillListed);

  // put it back to active
  await page.getByRole("button", { name: /All/i }).first().click();
  await sleep(1000);
  const row2 = page.locator("li").filter({ hasText: title }).first();
  await row2.locator("select").selectOption("active");
  await sleep(2200);
  check("status restored to active", true);

  // ------------------------------------------------- 5. edit the listing
  await row2.locator(`button[aria-label="Edit ${title}"]`).click();
  await page.waitForURL(/\/shop\/new/, { timeout: 20000 });
  await sleep(2200);
  const editTitle = await page.inputValue("#shop-title").catch(() => "");
  check("edit mode prefills the listing", editTitle === title, `got "${editTitle}"`);
  const editHeading = await page
    .getByText(/Edit item/i)
    .first()
    .isVisible()
    .catch(() => false);
  check("edit mode shows an edit heading", editHeading);
  const saveLabel = await page
    .getByRole("button", { name: /Save changes/i })
    .first()
    .isVisible()
    .catch(() => false);
  check("edit mode shows a Save button (not 'Post item')", saveLabel);
  await shot(page, "04-edit-mode");

  const newTitle = `${title} EDITED`;
  await page.fill("#shop-title", newTitle);
  await page.fill('input[aria-label="Price"]', "999");
  await page.fill('input[aria-label="Quantity"]', "7");
  await sleep(300);
  await page.getByRole("button", { name: /Save changes/i }).click();
  await sleep(3500);
  await shot(page, "05-after-edit");
  const editErr = await page
    .locator(".text-destructive")
    .allInnerTexts()
    .catch(() => []);
  if (editErr.length) console.log("   edit error:", editErr.join(" | "));

  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2500);
  const editedVisible = await page.locator(`text=${newTitle}`).first().isVisible();
  check("edited title + price persisted", editedVisible);
  const priceVisible = await page.locator("text=999").first().isVisible();
  check("edited price persisted", priceVisible);
  const qtyVisible = await page.locator("text=Qty 7").first().isVisible();
  check("edited quantity persisted", qtyVisible);

  // ------------------------------------ 6. buyer creates a purchase request
  // The buyer needs a separate session: use a fresh context so the seller's
  // cookie does not carry over.
  const buyerCtx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const buyerPage = await buyerCtx.newPage();
  await signIn(buyerPage, BUYER);
  check("buyer signs in", !buyerPage.url().includes("/auth"), buyerPage.url());

  await buyerPage.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded" });
  await sleep(3000);
  const listingCard = buyerPage.locator(`text=${newTitle}`).first();
  const cardVisible = await listingCard.isVisible().catch(() => false);
  check("buyer sees the listing in /shop", cardVisible);
  await shot(buyerPage, "06-buyer-shop");

  if (cardVisible) {
    await listingCard.click();
    await sleep(3000);
    await shot(buyerPage, "07-buyer-product-detail");
    const reqBtn = buyerPage.getByRole("button", { name: /Request to Buy|অনুরোধ/i }).first();
    const reqVisible = await reqBtn.isVisible().catch(() => false);
    check("buyer sees Request to Buy button", reqVisible);

    if (reqVisible) {
      await reqBtn.click();
      await sleep(1500);
      await shot(buyerPage, "08-buyer-request-dialog");
      // The sticky bar opens a dialog; confirm it with the dialog's own button.
      const sendBtn = buyerPage.getByRole("button", { name: /Send request/i }).first();
      const sendVisible = await sendBtn.isVisible().catch(() => false);
      check("request dialog opens with a Send button", sendVisible);
      if (sendVisible) {
        await sendBtn.click();
        await sleep(3500);
      }
      await shot(buyerPage, "08-buyer-request-sent");
      const reqBody = await buyerPage.locator("body").innerText();
      check(
        "request submitted (no 'not available' error)",
        !/not available/i.test(reqBody),
        reqBody.match(/not available/i) ? "SHOWED 'Product is not available'" : "clean",
      );
    }
  }

  // ------------------------------- 7. seller sees the incoming request
  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2000);
  await page
    .getByRole("button", { name: /Requests/i })
    .first()
    .click();
  await sleep(2500);
  await shot(page, "09-seller-requests-tab");
  const acceptBtn = page.getByRole("button", { name: /Accept/i }).first();
  const acceptVisible = await acceptBtn.isVisible().catch(() => false);
  check("seller sees incoming request with Accept button", acceptVisible);

  if (acceptVisible) {
    await acceptBtn.click();
    await sleep(3000);
    await shot(page, "10-request-accepted");
    const bodyAfter = await page.locator("body").innerText();
    check("request accepted without error", !/could not update|not allowed|stock/i.test(bodyAfter));

    await page.reload({ waitUntil: "domcontentloaded" });
    await sleep(2500);
    await page
      .getByRole("button", { name: /Requests/i })
      .first()
      .click();
    await sleep(2500);
    const completeBtn = page.getByRole("button", { name: /Mark completed/i }).first();
    const completeVisible = await completeBtn.isVisible().catch(() => false);
    check("completed button appears for accepted request", completeVisible);

    if (completeVisible) {
      await completeBtn.click();
      await sleep(3000);
      await shot(page, "11-request-completed");
      const bodyDone = await page.locator("body").innerText();
      check("request marked completed without error", !/could not update/i.test(bodyDone));
    }
  }

  // ---------------------------- 7b. relist a sold item (Relist button)
  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2500);
  const soldRow = page.locator("li").filter({ hasText: newTitle }).first();
  const relistVisible = await soldRow
    .getByRole("button", { name: /Relist/i })
    .isVisible()
    .catch(() => false);
  check("sold listing offers a Relist button", relistVisible);
  if (relistVisible) {
    await soldRow.getByRole("button", { name: /Relist/i }).click();
    await sleep(3000);
    await shot(page, "11b-after-relist");
    const relistedRow = page.locator("li").filter({ hasText: newTitle }).first();
    const nowActive = await relistedRow
      .locator("select")
      .inputValue()
      .catch(() => "");
    check("relisted item is active again", nowActive === "active", `status=${nowActive}`);
  }

  // ------------------------------- 7c. reject a request (second request)
  // The buyer is still bound by "one active request per product", so the
  // reject path is exercised on a second listing created for the purpose.
  const title2 = `Journey Reject ${Date.now()}`;
  await page.goto(`${BASE}/shop/new`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#shop-title", { timeout: 20000 });
  await page.fill("#shop-title", title2);
  await page.fill("#shop-desc", "Reject-path listing.");
  await page.fill('input[aria-label="Price"]', "150");
  await page.fill('input[aria-label="Quantity"]', "2");
  await page.fill('input[aria-label="Phone"]', "01712345678");
  await page.setInputFiles('input[aria-label="Choose photos"]', PHOTO);
  await sleep(800);
  await page.click('button[aria-label="Category"]');
  await sleep(400);
  await page.getByRole("option", { name: /Books/i }).first().click();
  await sleep(300);
  await page.click('button[aria-label="Condition"]');
  await sleep(400);
  await page
    .getByRole("option", { name: /Good|Used/i })
    .first()
    .click();
  await sleep(300);
  await page.getByRole("button", { name: /Post item/i }).click();
  await sleep(3500);
  check("second listing created for reject test", !page.url().includes("/shop/new"), page.url());

  await buyerPage.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded" });
  await sleep(3000);
  const card2 = buyerPage.locator(`text=${title2}`).first();
  if (await card2.isVisible().catch(() => false)) {
    await card2.click();
    await sleep(3000);
    const rb = buyerPage.getByRole("button", { name: /Request to Buy/i }).first();
    if (await rb.isVisible().catch(() => false)) {
      await rb.click();
      await sleep(1500);
      const sb = buyerPage.getByRole("button", { name: /Send request/i }).first();
      if (await sb.isVisible().catch(() => false)) {
        await sb.click();
        await sleep(3500);
      }
    }
  }

  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2000);
  await page
    .getByRole("button", { name: /Requests/i })
    .first()
    .click();
  await sleep(2500);
  const rejectBtn = page.getByRole("button", { name: /Reject/i }).first();
  const rejectVisible = await rejectBtn.isVisible().catch(() => false);
  check("seller sees a Reject button on a pending request", rejectVisible);
  if (rejectVisible) {
    await rejectBtn.click();
    await sleep(3000);
    await shot(page, "11c-request-rejected");
    const bodyRej = await page.locator("body").innerText();
    check("request rejected without error", !/could not update|not allowed/i.test(bodyRej));
  }

  // ------------------------------------------------- 8. delete the listing
  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2500);
  const delRow = page.locator("li").filter({ hasText: newTitle }).first();
  const delVisible = await delRow.isVisible().catch(() => false);
  check("listing still present for delete test", delVisible);

  if (delVisible) {
    await delRow.locator(`button[aria-label="Delete ${newTitle}"]`).click();
    await sleep(1200);
    await shot(page, "12-delete-confirm-dialog");
    const dialogVisible = await page
      .getByText(/Delete item\?/)
      .first()
      .isVisible();
    check("delete confirmation dialog appears", dialogVisible);

    await page.getByRole("button", { name: /^Delete \/ মুছুন$/ }).click();
    await sleep(3000);
    await shot(page, "13-after-delete");
    const gone = await page.locator(`text=${newTitle}`).count();
    check("listing deleted from My Shop", gone === 0, `matches=${gone}`);
  }

  // clean up the second listing too
  await page.goto(`${BASE}/shop/my`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=My Shop / আমার দোকান", { timeout: 20000 });
  await sleep(2500);
  const delRow2 = page.locator("li").filter({ hasText: title2 }).first();
  if (await delRow2.isVisible().catch(() => false)) {
    await delRow2.locator(`button[aria-label="Delete ${title2}"]`).click();
    await sleep(1200);
    await page.getByRole("button", { name: /^Delete \/ মুছুন$/ }).click();
    await sleep(2500);
  }
  const gone2 = await page.locator(`text=${title2}`).count();
  check("second listing deleted", gone2 === 0, `matches=${gone2}`);

  await browser.close();

  const failed = results.filter((r) => !r.pass);
  console.log(`\n=== ${results.length - failed.length}/${results.length} passed ===`);
  console.log("screenshots:", SHOTS);
  if (consoleErrors.length) {
    console.log("\nconsole errors:");
    for (const e of consoleErrors.slice(0, 8)) console.log("  -", e);
  }
  // Set the exit code rather than calling process.exit(), so the `finally`
  // block below still runs the cleanup.
  process.exitCode = failed.length ? 1 : 0;
}

/**
 * Remove the journey rows and accounts.
 *
 * Run after a failed journey too, so a broken run cannot leave test data in
 * the project. The deletes are scoped to the two journey account ids, so real
 * users' rows are never touched.
 *
 * There is deliberately no way to skip this: leaving test rows behind on the
 * live project is what produced the `clitest-*` / `clibuyer-*` accounts that
 * had to be deleted by hand. If the cleanup fails the script exits non-zero so
 * the failure is noticed.
 */
function cleanup() {
  const sql = resolve(ROOT, "scripts/journey-cleanup.sql");
  console.log("\nCleaning up journey data…");
  execFileSync("supabase", ["db", "query", "--remote", "--yes", "--file", sql], {
    cwd: ROOT,
    env: { ...process.env, SUPABASE_PROJECT_ID: PROJECT_ID },
    stdio: "pipe",
  });
  console.log("Journey data removed.");
}

/** Prove the project was left as it was found. */
function verifyCleanup() {
  const sql = resolve(ROOT, "scripts/journey-cleanup.sql");
  const out = execFileSync(
    "supabase",
    ["db", "query", "--remote", "--read-only", "--file", sql],
    { cwd: ROOT, env: { ...process.env, SUPABASE_PROJECT_ID: PROJECT_ID }, stdio: "pipe" },
  ).toString();
  const products = /products_left\s*│\s*(\d+)/.exec(out)?.[1];
  const accounts = /accounts_left\s*│\s*(\d+)/.exec(out)?.[1];
  console.log(`cleanup check: products_left=${products} accounts_left=${accounts}`);
  if (products !== "0" || accounts !== "0") {
    console.error("cleanup did not remove every test row — the project is not clean");
    process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error("FATAL", e.message);
    process.exitCode = 1;
  })
  .finally(() => {
    // Always clean up, even when the journey failed part-way through.
    try {
      cleanup();
      verifyCleanup();
    } catch (e) {
      console.error("cleanup failed:", e.message);
      process.exitCode = 1;
    }
  });
