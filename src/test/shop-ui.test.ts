import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("basic shop structure", () => {
  const home = fs.readFileSync("src/routes/shop.index.tsx", "utf8");
  const add = fs.readFileSync("src/routes/shop.new.tsx", "utf8");
  const detail = fs.readFileSync("src/routes/shop.$productId.tsx", "utf8");
  const mine = fs.readFileSync("src/routes/shop.my.tsx", "utf8");

  it("has no seller-profile gate but does link to My Shop", () => {
    // The seller profile model is still gone: no gate, no profile lookup.
    expect(home).not.toContain("useShopProfile");
    expect(add).not.toContain("ShopAccessGate");
    expect(add).not.toContain("useShopProfile");
    expect(detail).not.toContain("sellerProfile");
    // My Shop is back as a plain listings dashboard (no profile setup step).
    expect(home).toContain("/shop/my");
    expect(mine).not.toContain("useShopProfile");
    expect(mine).not.toContain("ShopAccessGate");
    expect(mine).not.toContain("saveShopProfile");
  });

  it("stores contact details on the product itself", () => {
    expect(add).toContain("contactPhone");
    expect(add).toContain("contactWhatsapp");
    expect(detail).toContain("product.contactPhone");
    expect(detail).toContain("product.contactWhatsapp");
  });

  it("keeps browsing and detail free of seller management UI", () => {
    expect(detail).not.toContain("setProductStatus");
    expect(detail).not.toContain("deleteProduct");
  });

  it("gives the seller listing management in My Shop", () => {
    expect(fs.existsSync("src/routes/shop.my.tsx")).toBe(true);
    expect(mine).toContain("listMyProducts");
    expect(mine).toContain("setProductStatus");
    expect(mine).toContain("deleteProduct");
    expect(mine).toContain("relistProduct");
  });

  it("lets the seller answer incoming purchase requests", () => {
    expect(mine).toContain("listIncomingRequests");
    expect(mine).toContain("updateRequest");
    expect(mine).toContain("accepted");
    expect(mine).toContain("rejected");
    expect(mine).toContain("completed");
  });

  it("supports editing an existing listing from the post form", () => {
    expect(add).toContain("validateSearch");
    expect(add).toContain("getProduct(edit)");
    expect(add).toContain("updateProduct(edit");
    // The Pencil action in My Shop hands over to that form; the in-dashboard
    // EditDialog was dead code (its `setEditing` was only ever set to null).
    expect(mine).toContain('to: "/shop/new", search: { edit: p.id }');
    expect(mine).not.toContain("EditDialog");
  });
});
