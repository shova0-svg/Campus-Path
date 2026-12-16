import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RowActionMenu } from "@/components/shell/RowActionMenu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShopImage } from "@/components/sohoj/shop/ShopImage";
import { useAuth } from "@/hooks/use-auth";
import {
  categoryLabel,
  conditionLabel,
  formatPrice,
  statusLabel,
  timeAgo,
  type ShopProduct,
  type ShopStatus,
} from "@/lib/shop";
import { allowedTransition, requestStatusLabel, type RequestStatus } from "@/lib/shop-requests";
import {
  deleteProduct,
  imageUrl,
  listMyProducts,
  relistProduct,
  setProductStatus,
} from "@/lib/repo/shop";
import { listIncomingRequests, updateRequest, type PurchaseRequest } from "@/lib/repo/shopRequests";

export const Route = createFileRoute("/shop/my")({
  head: () => ({ meta: [{ title: "My Shop — Campus Path" }] }),
  component: MyShop,
});

type Tab = "listings" | "requests";

const STATUS_FILTERS: { id: ShopStatus | "all"; label: string }[] = [
  { id: "all", label: "All / সব" },
  { id: "active", label: "Active / বিক্রির জন্য" },
  { id: "reserved", label: "Reserved / রিজার্ভ" },
  { id: "sold", label: "Sold / বিক্রি হয়েছে" },
  { id: "hidden", label: "Hidden / লুকানো" },
];

function MyShop() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  // The user id, not the user object. Depending on the object would re-run
  // the load whenever the identity object is recreated.
  const userId = user?.id ?? "";

  const [tab, setTab] = useState<Tab>("listings");
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<ShopStatus | "all">("all");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [deleting, setDeleting] = useState<ShopProduct | null>(null);

  useEffect(() => {
    if (!authLoading && !user) window.location.replace("/auth?next=/shop/my");
  }, [authLoading, user]);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setLoadError("");
    try {
      const [mine, incoming] = await Promise.all([listMyProducts(userId), listIncomingRequests()]);
      setProducts(mine);
      setRequests(incoming);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setLoadError(
        /row-level security|permission/i.test(msg)
          ? "লিস্টিং লোড করা যায়নি — অ্যাডমিনের সাথে যোগাযোগ করুন / Could not load listings"
          : "লিস্টিং লোড করা যায়নি — আবার চেষ্টা করুন / Could not load listings — please retry",
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () => (statusFilter === "all" ? products : products.filter((p) => p.status === statusFilter)),
    [products, statusFilter],
  );

  const counts = useMemo(() => {
    const by = (s: ShopStatus) => products.filter((p) => p.status === s).length;
    return {
      all: products.length,
      active: by("active"),
      reserved: by("reserved"),
      sold: by("sold"),
    };
  }, [products]);

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === "pending").length,
    [requests],
  );

  async function changeStatus(product: ShopProduct, status: ShopStatus) {
    setBusyId(product.id);
    try {
      await setProductStatus(product.id, status);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, status } : p)));
      toast.success("আপডেট হয়েছে / Updated");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(
        /row-level security|permission|banned/i.test(msg)
          ? "পরিবর্তন করা যায়নি — অ্যাডমিনের সাথে যোগাযোগ করুন / Not allowed"
          : "পরিবর্তন করা যায়নি / Could not update",
      );
    } finally {
      setBusyId("");
    }
  }

  async function remove(product: ShopProduct) {
    setBusyId(product.id);
    try {
      await deleteProduct(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setDeleting(null);
      toast.success("ডিলিট হয়েছে / Deleted");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(
        /row-level security|permission/i.test(msg)
          ? "ডিলিট করা যায়নি — অ্যাডমিনের সাথে যোগাযোগ করুন / Not allowed"
          : "ডিলিট করা যায়নি / Could not delete",
      );
    } finally {
      setBusyId("");
    }
  }

  async function relist(product: ShopProduct) {
    setBusyId(product.id);
    try {
      await relistProduct(product.id);
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, status: "active", quantity: 1 } : p)),
      );
      toast.success("আবার বিক্রির জন্য দেওয়া হয়েছে / Relisted");
    } catch {
      toast.error("আবার দেওয়া যায়নি / Could not relist");
    } finally {
      setBusyId("");
    }
  }

  async function respond(request: PurchaseRequest, status: RequestStatus) {
    setBusyId(request.id);
    try {
      await updateRequest(request.id, { status });
      setRequests((prev) => prev.map((r) => (r.id === request.id ? { ...r, status } : r)));
      toast.success(
        status === "accepted"
          ? "অনুরোধ গৃহীত হয়েছে / Request accepted"
          : status === "rejected"
            ? "অনুরোধ প্রত্যাখ্যাত হয়েছে / Request rejected"
            : "অনুরোধ সম্পন্ন হয়েছে / Marked completed",
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(
        /stock|Not enough/i.test(msg)
          ? "পর্যাপ্ত স্টক নেই / Not enough stock"
          : /already accepted/i.test(msg)
            ? "অন্য একটি অনুরোধ ইতিমধ্যে গৃহীত হয়েছে / Another request was already accepted"
            : /status change|Not allowed/i.test(msg)
              ? "এই পরিবর্তনটি করা যাবে না / That change is not allowed"
              : "আপডেট করা যায়নি / Could not update",
      );
    } finally {
      setBusyId("");
    }
  }

  if (authLoading || !user) {
    return (
      <div className="bg-desk grid min-h-dvh place-items-center pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="bg-desk min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
      <div className="sticky top-0 z-30 border-b border-border bg-background/95 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur">
        <div className="shell-container">
          <div className="flex items-center gap-2">
            <Link to="/shop" aria-label="Back to shop">
              <Button variant="ghost" size="icon" className="-ml-2" aria-label="Back to shop">
                <ArrowLeft />
              </Button>
            </Link>
            <h1 className="min-w-0 flex-1 truncate text-sm font-bold">My Shop / আমার দোকান</h1>
            <Button variant="outline" size="icon" aria-label="Reload" onClick={() => void load()}>
              <RefreshCw className={loading ? "animate-spin" : ""} />
            </Button>
          </div>
          <div className="mt-2 flex gap-1 rounded-xl bg-muted p-1">
            <button
              type="button"
              onClick={() => setTab("listings")}
              className={`flex-1 rounded-lg py-1.5 text-center text-[10px] font-semibold ${
                tab === "listings"
                  ? "bg-card text-primary"
                  : "text-muted-foreground hover:text-primary"
              }`}
            >
              Listings / লিস্টিং ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => setTab("requests")}
              className={`flex-1 rounded-lg py-1.5 text-center text-[10px] font-semibold ${
                tab === "requests"
                  ? "bg-card text-primary"
                  : "text-muted-foreground hover:text-primary"
              }`}
            >
              Requests / অনুরোধ
              {pendingRequests > 0 && (
                <span className="ml-1 rounded-full bg-emerald px-1.5 text-[9px] text-emerald-foreground">
                  {pendingRequests}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      <main className="shell-container space-y-4 pt-4">
        {loadError && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-center">
            <p className="text-[11px] text-destructive">{loadError}</p>
            <Button className="mt-2" size="sm" variant="outline" onClick={() => void load()}>
              Retry / আবার চেষ্টা
            </Button>
          </div>
        )}

        {tab === "listings" ? (
          <>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[10px] font-semibold ${
                    statusFilter === f.id
                      ? "border-emerald bg-emerald-soft text-emerald"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <Button
              variant="emerald"
              className="w-full"
              onClick={() => navigate({ to: "/shop/new" })}
            >
              <Plus /> Add product / আইটেম যোগ করুন
            </Button>

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }, (_, i) => (
                  <div
                    key={i}
                    className="animate-pulse rounded-2xl border border-border bg-card p-3"
                  >
                    <div className="h-3 w-1/2 rounded bg-muted" />
                    <div className="mt-2 h-3 w-1/3 rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                {products.length === 0
                  ? "কোনো আইটেম নেই — প্রথম আইটেমটি যোগ করুন / No listings yet — add your first item."
                  : "এই স্ট্যাটাসে কোনো আইটেম নেই / No items with this status."}
              </div>
            ) : (
              <ul className="space-y-2">
                {visible.map((p) => (
                  <li
                    key={p.id}
                    className="flex gap-3 rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-card)]"
                  >
                    <Link
                      to="/shop/$productId"
                      params={{ productId: p.id }}
                      className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted"
                    >
                      <ShopImage src={imageUrl(p.images[0])} alt={p.title} className="size-full" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{p.title}</p>
                      <p className="text-sm font-bold text-emerald">{formatPrice(p.price)}</p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {statusLabel(p.status)} · Qty {p.quantity} ·{" "}
                        {categoryLabel(p.category).split(" / ")[0]} ·{" "}
                        {conditionLabel(p.condition).split(" / ")[0]}
                      </p>
                      <p className="text-[9px] text-muted-foreground">{timeAgo(p.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end justify-between gap-1">
                      <div className="flex gap-1">
                        {/* The phone keeps the two buttons side by side; a wider
                            screen collapses them into one menu. */}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${p.title}`}
                          className="size-9 lg:hidden"
                          onClick={() => navigate({ to: "/shop/new", search: { edit: p.id } })}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${p.title}`}
                          className="size-9 text-destructive lg:hidden"
                          onClick={() => setDeleting(p)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                        <RowActionMenu
                          label={`Actions for ${p.title}`}
                          className="hidden lg:inline-flex"
                          actions={[
                            {
                              label: "Edit",
                              onSelect: () => navigate({ to: "/shop/new", search: { edit: p.id } }),
                            },
                            {
                              label: "Delete",
                              destructive: true,
                              onSelect: () => setDeleting(p),
                            },
                          ]}
                        />
                      </div>
                      {p.status === "sold" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px]"
                          disabled={busyId === p.id || p.quantity <= 0}
                          onClick={() => void relist(p)}
                        >
                          Relist
                        </Button>
                      ) : (
                        <select
                          aria-label={`Status for ${p.title}`}
                          value={p.status}
                          disabled={busyId === p.id}
                          onChange={(e) => void changeStatus(p, e.target.value as ShopStatus)}
                          className="rounded-lg border border-border bg-background px-1 py-1 text-[10px] font-semibold disabled:opacity-50"
                        >
                          <option value="active">Active</option>
                          <option value="reserved">Reserved</option>
                          <option value="hidden">Hidden</option>
                        </select>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }, (_, i) => (
                  <div
                    key={i}
                    className="animate-pulse rounded-2xl border border-border bg-card p-3"
                  >
                    <div className="h-3 w-1/2 rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : requests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No requests yet / এখনো কোনো অনুরোধ নেই।
              </div>
            ) : (
              <ul className="space-y-2">
                {requests.map((r) => (
                  <li key={r.id} className="rounded-2xl border border-border bg-card p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to="/shop/$productId"
                        params={{ productId: r.productId }}
                        className="min-w-0 flex-1 text-xs font-semibold underline-offset-2 hover:underline"
                      >
                        Item request
                      </Link>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${
                          r.status === "pending"
                            ? "bg-amber-soft text-amber"
                            : r.status === "accepted"
                              ? "bg-emerald-soft text-emerald"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {requestStatusLabel(r.status)}
                      </span>
                    </div>
                    {r.message && (
                      <p className="mt-1 text-[11px] text-muted-foreground">“{r.message}”</p>
                    )}
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Qty {r.quantity} · {timeAgo(r.createdAt)}
                    </p>
                    {allowedTransition(r.status, "accepted", "seller") && (
                      <div className="mt-2 flex gap-2">
                        <Button
                          variant="emerald"
                          size="sm"
                          className="h-8 text-[11px]"
                          disabled={busyId === r.id}
                          onClick={() => void respond(r, "accepted")}
                        >
                          <Check /> Accept / গৃহীত
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-[11px]"
                          disabled={busyId === r.id}
                          onClick={() => void respond(r, "rejected")}
                        >
                          <X /> Reject / প্রত্যাখ্যাত
                        </Button>
                      </div>
                    )}
                    {r.status === "accepted" &&
                      allowedTransition(r.status, "completed", "seller") && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-2 h-8 text-[11px]"
                          disabled={busyId === r.id}
                          onClick={() => void respond(r, "completed")}
                        >
                          <ShoppingBag /> Mark completed / সম্পন্ন
                        </Button>
                      )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete item? / আইটেম মুছবেন?</DialogTitle>
            <DialogDescription>
              “{deleting?.title}” will be removed permanently. / “{deleting?.title}” স্থায়ীভাবে মুছে
              যাবে।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel / বাতিল
            </Button>
            <Button
              variant="destructive"
              disabled={busyId === deleting?.id}
              onClick={() => deleting && void remove(deleting)}
            >
              Delete / মুছুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
