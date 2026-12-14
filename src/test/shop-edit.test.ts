import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { effectiveImageCount, validateProduct, type ProductInput } from "@/lib/shop";

/**
 * Regression guard for the edit-mode image validation bug.
 *
 * In `/shop/new?edit=<id>` the form keeps the already-stored photos in
 * `existingImages` and holds only newly picked files in `images`. The validator
 * used to receive just the new files, so any edit of a listing that already had
 * a photo failed with "1-5 images" and the seller could never save without
 * re-uploading a picture. Found by the browser journey test.
 */

function baseInput(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    title: "A title",
    description: "A description",
    category: "books_notes",
    condition: "used",
    price: 100,
    isNegotiable: false,
    images: ["stored.jpg"],
    quantity: 1,
    pickupLocation: "Library gate",
    ...overrides,
  };
}

describe("effectiveImageCount", () => {
  it("counts only the newly picked photos when creating a listing", () => {
    expect(effectiveImageCount(0, 1)).toBe(1);
    expect(effectiveImageCount(0, 3)).toBe(3);
  });

  it("counts the stored photos as well when editing a listing", () => {
    // One stored photo + no new pick = still one photo, so validation passes.
    expect(effectiveImageCount(1, 0)).toBe(1);
    // One stored + two new = three photos.
    expect(effectiveImageCount(1, 2)).toBe(3);
  });

  it("never returns a negative count", () => {
    expect(effectiveImageCount(-1, -1)).toBe(0);
  });
});

describe("validateProduct with the effective image count", () => {
  it("accepts an edit of a listing that already has a photo and adds none", () => {
    const total = effectiveImageCount(1, 0);
    const errors = validateProduct(baseInput({ images: Array.from({ length: total }, () => "x") }));
    expect(errors["images"]).toBeUndefined();
    expect(Object.keys(errors)).toHaveLength(0);
  });

  it("rejects an edit when the listing has no photo at all", () => {
    const total = effectiveImageCount(0, 0);
    const errors = validateProduct(baseInput({ images: Array.from({ length: total }, () => "x") }));
    expect(errors["images"]).toBeTruthy();
  });

  it("rejects an edit that would push the listing over the 5 photo limit", () => {
    const total = effectiveImageCount(5, 1);
    const errors = validateProduct(baseInput({ images: Array.from({ length: total }, () => "x") }));
    expect(errors["images"]).toBeTruthy();
  });
});

describe("the post form wires the effective count into validation", () => {
  const form = fs.readFileSync("src/routes/shop.new.tsx", "utf8");

  it("validates against stored + newly picked photos, not only the new ones", () => {
    // The bug was `images.length` (new picks only), which failed every edit of
    // a listing that already had a photo.
    expect(form).toContain(
      "effectiveImageCount(isEdit ? existingImages.length : 0, images.length)",
    );
    expect(form).not.toMatch(/const imageTotal = images\.length;/);
  });

  it("labels the form for editing instead of posting a new item", () => {
    expect(form).toContain("Edit item / আইটেম সম্পাদনা");
    expect(form).toContain("Save changes / সংরক্ষণ করুন");
  });
});
