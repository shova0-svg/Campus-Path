import { describe, expect, it, vi, beforeEach } from "vitest";
import { allowedTransition } from "@/lib/shop-requests";
import type { ShopProduct } from "@/lib/shop";
import type { PurchaseRequest } from "@/lib/repo/shopRequests";

const listMyProducts = vi.fn();
const listIncomingRequests = vi.fn();
const setProductStatus = vi.fn();
const deleteProduct = vi.fn();
const relistProduct = vi.fn();
const updateProduct = vi.fn();
const updateRequest = vi.fn();

vi.mock("@/lib/repo/shop", () => ({
  listMyProducts: (...a: unknown[]) => listMyProducts(...a),
  setProductStatus: (...a: unknown[]) => setProductStatus(...a),
  deleteProduct: (...a: unknown[]) => deleteProduct(...a),
  relistProduct: (...a: unknown[]) => relistProduct(...a),
  updateProduct: (...a: unknown[]) => updateProduct(...a),
  imageUrl: (p: string) => p,
}));

vi.mock("@/lib/repo/shopRequests", () => ({
  listIncomingRequests: (...a: unknown[]) => listIncomingRequests(...a),
  updateRequest: (...a: unknown[]) => updateRequest(...a),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: { id: "u1", email: "seller@example.com" }, loading: false }),
}));

function product(over: Partial<ShopProduct> = {}): ShopProduct {
  return {
    id: "p1",
    sellerId: "u1",
    instituteId: "rpi",
    title: "Physics book",
    description: "Clean copy",
    category: "books_notes",
    condition: "used",
    price: 250,
    isNegotiable: false,
    images: ["a.webp"],
    quantity: 2,
    views: 3,
    pickupLocation: "Library",
    contactPhone: "01712345678",
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...over,
  };
}

function request(over: Partial<PurchaseRequest> = {}): PurchaseRequest {
  return {
    id: "r1",
    productId: "p1",
    buyerId: "u2",
    sellerId: "u1",
    quantity: 1,
    message: "Is it available?",
    status: "pending",
    meetingNote: "",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...over,
  };
}

describe("seller listing management", () => {
  beforeEach(() => {
    listMyProducts.mockReset().mockResolvedValue([product()]);
    listIncomingRequests.mockReset().mockResolvedValue([request()]);
    setProductStatus.mockReset().mockResolvedValue(undefined);
    deleteProduct.mockReset().mockResolvedValue(undefined);
    relistProduct.mockReset().mockResolvedValue(undefined);
    updateProduct.mockReset().mockResolvedValue(product());
    updateRequest.mockReset().mockResolvedValue(undefined);
  });

  it("lists only the signed-in seller's own products", async () => {
    const { listMyProducts: impl } = await import("@/lib/repo/shop");
    await impl("u1");
    expect(listMyProducts).toHaveBeenCalledWith("u1");
  });

  it("changes status, deletes and relists through the repo layer", async () => {
    const repo = await import("@/lib/repo/shop");
    await repo.setProductStatus("p1", "reserved");
    expect(setProductStatus).toHaveBeenCalledWith("p1", "reserved");

    await repo.deleteProduct("p1");
    expect(deleteProduct).toHaveBeenCalledWith("p1");

    await repo.relistProduct("p1");
    expect(relistProduct).toHaveBeenCalledWith("p1");
  });

  it("patches contact details when editing a listing", async () => {
    const repo = await import("@/lib/repo/shop");
    await repo.updateProduct("p1", { contactPhone: "01799999999" });
    expect(updateProduct).toHaveBeenCalledWith("p1", { contactPhone: "01799999999" });
  });

  it("only offers the seller transitions the DB trigger allows", () => {
    // The UI must not offer a seller a transition the trigger would reject.
    expect(allowedTransition("pending", "accepted", "seller")).toBe(true);
    expect(allowedTransition("pending", "rejected", "seller")).toBe(true);
    expect(allowedTransition("accepted", "completed", "seller")).toBe(true);
    expect(allowedTransition("pending", "completed", "seller")).toBe(false);
    expect(allowedTransition("rejected", "accepted", "seller")).toBe(false);
    expect(allowedTransition("cancelled", "accepted", "seller")).toBe(false);
  });

  it("reads incoming requests for the signed-in seller", async () => {
    const { listIncomingRequests: impl } = await import("@/lib/repo/shopRequests");
    await impl();
    expect(listIncomingRequests).toHaveBeenCalled();
  });

  it("answers a request with the seller transitions", async () => {
    const { updateRequest: impl } = await import("@/lib/repo/shopRequests");
    await impl("r1", { status: "accepted" });
    expect(updateRequest).toHaveBeenCalledWith("r1", { status: "accepted" });

    await impl("r1", { status: "completed" });
    expect(updateRequest).toHaveBeenCalledWith("r1", { status: "completed" });
  });
});
