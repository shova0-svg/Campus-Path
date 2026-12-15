import { describe, expect, it } from "vitest";
import {
  looksLikeTestTitle,
  MIN_TITLE_LENGTH,
  testTitleReason,
  TEST_TITLE_WARNING,
  validateProduct,
  type ProductInput,
} from "@/lib/shop";

function input(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    title: "Physics book",
    description: "Used, good condition",
    category: "books_notes",
    condition: "like_new",
    price: 250,
    images: ["a.webp"],
    pickupLocation: "",
    isNegotiable: false,
    quantity: 1,
    ...overrides,
  };
}

describe("shop title quality", () => {
  it("requires at least three characters", () => {
    expect(MIN_TITLE_LENGTH).toBe(3);
    expect(validateProduct(input({ title: "ab" }))["title"]).toBeTruthy();
    expect(validateProduct(input({ title: "a" }))["title"]).toBeTruthy();
    expect(validateProduct(input({ title: "" }))["title"]).toBeTruthy();
    // Exactly three is allowed.
    expect(validateProduct(input({ title: "abc" }))["title"]).toBeUndefined();
  });

  it("keeps the 100 character maximum", () => {
    expect(validateProduct(input({ title: "a".repeat(100) }))["title"]).toBeUndefined();
    expect(validateProduct(input({ title: "a".repeat(101) }))["title"]).toBeTruthy();
  });

  it("flags obvious test titles", () => {
    for (const title of [
      "test",
      "Test",
      "TEST",
      "demo",
      "dummy",
      "sample",
      "example",
      "lorem",
      "asdf",
      "qwerty",
      "xxx",
      "tmp",
      "foo",
      "test 1",
      "test item",
      "demo 2",
      "asdfgh",
      "aaaa",
    ]) {
      expect(looksLikeTestTitle(title), `expected "${title}" to be flagged`).toBe(true);
    }
  });

  it("does not flag real listing titles", () => {
    for (const title of [
      "Tee Scale",
      "Calculus Test Book",
      "Physics book, class 11",
      "Demo course notes",
      "HP 15 Laptop",
      "Circuit components kit",
      "Calculator",
      "Lab coat",
      "Second hand phone",
      "",
    ]) {
      expect(looksLikeTestTitle(title), `expected "${title}" NOT to be flagged`).toBe(false);
    }
  });

  it("gives a bilingual reason only for a flagged title", () => {
    expect(testTitleReason("asdf")).toBe(TEST_TITLE_WARNING);
    expect(testTitleReason("Tee Scale")).toBe("");
    expect(TEST_TITLE_WARNING).toContain("পরীক্ষামূলক");
    expect(TEST_TITLE_WARNING).toContain("test entry");
  });

  it("never blocks the listing — only warns", () => {
    // A flagged title must not produce a validation error, otherwise the
    // warning would silently become a hard block.
    expect(validateProduct(input({ title: "asdf" }))["title"]).toBeUndefined();
  });
});
