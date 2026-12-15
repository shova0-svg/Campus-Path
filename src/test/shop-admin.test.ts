import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("admin shop moderation", () => {
  const panel = fs.readFileSync("src/components/sohoj/AdminPanel.tsx", "utf8");
  const shopAdmin = fs.readFileSync("src/components/sohoj/ShopAdmin.tsx", "utf8");

  it("adds a super-admin only Shop tab to the admin panel", () => {
    expect(panel).toContain('"shop"');
    expect(panel).toContain("ShopAdmin");
    // The tab must be gated on super admin, not shown to every admin.
    expect(panel).toContain(
      '...(isSuper ? [{ id: "shop" as Tab, label: "Shop", icon: ShoppingBag }] : [])',
    );
    expect(panel).toContain('tab === "shop" && isSuper');
  });

  it("lists, hides and deletes listings", () => {
    expect(shopAdmin).toContain("listAllProductsForAdmin");
    expect(shopAdmin).toContain("setProductStatus");
    expect(shopAdmin).toContain("deleteProduct");
    // Delete must go through a confirmation dialog.
    expect(shopAdmin).toContain("AlertDialog");
    expect(shopAdmin).toContain("Delete / মুছুন");
  });

  it("filters by status, seller and free text", () => {
    expect(shopAdmin).toContain("Filter by status");
    expect(shopAdmin).toContain("Filter by seller");
    expect(shopAdmin).toContain("Search listings");
  });

  it("shows reported listings with a resolve action", () => {
    expect(shopAdmin).toContain("listReports");
    expect(shopAdmin).toContain("deleteReport");
    expect(shopAdmin).toContain("Reported listings");
  });

  it("keeps the moderation screen readable on a phone", () => {
    // Touch targets: the icon-only refresh button keeps a 44px box.
    expect(shopAdmin).toContain("size-11");
    expect(shopAdmin).toContain('aria-label="Refresh listings"');
    expect(shopAdmin).toContain('aria-label="Search listings"');
  });
});

describe("shop test-data hygiene", () => {
  const scripts = [
    "scripts/shop-journey.mjs",
    "scripts/journey-seed.sql",
    "scripts/journey-cleanup.sql",
    "scripts/class-update-seed.sql",
    "scripts/class-update-cleanup.sql",
    "scripts/class-update-proof.mjs",
    "scripts/routine-countdown-check.mjs",
  ];

  it("uses the zz-test- prefix for every test account", () => {
    for (const file of scripts) {
      const source = fs.readFileSync(file, "utf8");
      // No old test domains may remain.
      expect(source, `${file} still uses @rptest.com`).not.toContain("@rptest.com");
      expect(source, `${file} still uses @example.com`).not.toContain("@example.com");
      // Every email literal must carry the prefix.
      for (const match of source.matchAll(/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+/g)) {
        const email = match[0];
        if (email.endsWith(".png") || email.endsWith(".webp")) continue;
        expect(email, `${file} has a non-prefixed test email: ${email}`).toMatch(
          /^zz-test-[A-Za-z0-9._-]+@example\.test$/,
        );
      }
    }
  });

  it("cannot skip the cleanup, and proves the project is clean", () => {
    const journey = fs.readFileSync("scripts/shop-journey.mjs", "utf8");
    expect(journey).not.toContain("SKIP_CLEANUP");
    expect(journey).not.toContain("SKIP_SEED");
    expect(journey).toContain("verifyCleanup");
    // The cleanup must run even when the journey failed part-way.
    expect(journey).toContain(".finally(");
  });

  it("removes the test institutes again", () => {
    const journeyCleanup = fs.readFileSync("scripts/journey-cleanup.sql", "utf8");
    expect(journeyCleanup).toContain("zz-test-journey");
    const expiryCleanup = fs.readFileSync("scripts/class-update-cleanup.sql", "utf8");
    expect(expiryCleanup).toContain("zz-test-expiry");
  });

  it("keeps every delete scoped to the test ids", () => {
    // Each script has its own fixed account ids; a delete that is not scoped
    // to one of them would be able to touch a real user's rows.
    const expectations: [string, string][] = [
      ["scripts/journey-cleanup.sql", "aaaaaaaa-0000-4000-8000-000000000001"],
      ["scripts/class-update-cleanup.sql", "bbbbbbbb-0000-4000-8000-000000000001"],
    ];
    for (const [file, id] of expectations) {
      const source = fs.readFileSync(file, "utf8");
      expect(source, `${file} does not scope its deletes to the test ids`).toContain(id);
      expect(source, `${file} deletes from auth.users`).toContain("delete from auth.users");
    }
  });
});
