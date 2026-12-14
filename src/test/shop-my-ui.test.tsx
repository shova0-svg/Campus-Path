import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

const navigate = vi.fn();
vi.mock("@tanstack/react-router", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => navigate,
    Link: ({ children, ...props }: { children?: unknown }) => (
      <a href={(props as { to?: string }).to ?? "#"}>{children as never}</a>
    ),
    createFileRoute: () => (opts: unknown) => opts,
  };
});

import { Route } from "@/routes/shop.my";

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

function renderMyShop() {
  const Component = (Route as unknown as { component: () => React.ReactElement }).component;
  return render(<Component />);
}

describe("My Shop dashboard", () => {
  beforeEach(() => {
    navigate.mockReset();
    listMyProducts.mockReset().mockResolvedValue([product()]);
    listIncomingRequests.mockReset().mockResolvedValue([request()]);
    setProductStatus.mockReset().mockResolvedValue(undefined);
    deleteProduct.mockReset().mockResolvedValue(undefined);
    relistProduct.mockReset().mockResolvedValue(undefined);
    updateProduct.mockReset().mockResolvedValue(product());
    updateRequest.mockReset().mockResolvedValue(undefined);
  });

  it("renders the header, both tabs and the add-product action", async () => {
    renderMyShop();
    expect(await screen.findByText("My Shop / আমার দোকান")).toBeInTheDocument();
    expect(screen.getByText(/Listings \/ লিস্টিং/)).toBeInTheDocument();
    expect(screen.getByText(/Requests \/ অনুরোধ/)).toBeInTheDocument();
    expect(screen.getByText(/Add product \/ আইটেম যোগ করুন/)).toBeInTheDocument();
  });

  it("lists the seller's own products", async () => {
    renderMyShop();
    expect(await screen.findByText("Physics book")).toBeInTheDocument();
    expect(listMyProducts).toHaveBeenCalledWith("u1");
  });

  it("shows an empty state when the seller has no listings", async () => {
    listMyProducts.mockResolvedValue([]);
    renderMyShop();
    expect(await screen.findByText(/No listings yet/)).toBeInTheDocument();
  });

  it("shows a retryable error when loading fails", async () => {
    listMyProducts.mockRejectedValue(new Error("row-level security violation"));
    renderMyShop();
    expect(await screen.findByText(/Could not load listings/)).toBeInTheDocument();
    expect(screen.getByText(/Retry/)).toBeInTheDocument();
  });

  it("lets the seller switch a listing status", async () => {
    renderMyShop();
    await screen.findByText("Physics book");
    const select = screen.getByLabelText("Status for Physics book") as HTMLSelectElement;
    act(() => {
      select.value = "reserved";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(() => expect(setProductStatus).toHaveBeenCalledWith("p1", "reserved"));
  });

  it("offers accept and reject for a pending request", async () => {
    renderMyShop();
    await screen.findByText("Physics book");
    // Switch to the requests tab.
    act(() => {
      (screen.getByText(/Requests \/ অনুরোধ/) as HTMLButtonElement).click();
    });
    expect(await screen.findByText(/Accept \/ গৃহীত/)).toBeInTheDocument();
    expect(screen.getByText(/Reject \/ প্রত্যাখ্যাত/)).toBeInTheDocument();
  });
});
