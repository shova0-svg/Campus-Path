import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, EyeOff, Flag, Package, RefreshCw, Search, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ShopImage } from "@/components/sohoj/shop/ShopImage";
import { statusLabel, type ShopProduct, type ShopStatus } from "@/lib/shop";
import { imageUrl } from "@/lib/repo/shop";
import {
  deleteProduct,
  deleteReport,
  listAllProductsForAdmin,
  listProductSellers,
  listReports,
  setProductStatus,
} from "@/lib/repo/shop";

interface Props {
  instituteId: string;
  /** Reports and moderation are super-admin only; the caller hides the tab otherwise. */
  isSuper: boolean;
}

type StatusFilter = ShopStatus | "all";

const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All / সব" },
  { id: "active", label: "Active / সক্রিয়" },
  { id: "reserved", label: "Reserved / সংরক্ষিত" },
  { id: "sold", label: "Sold / বিক্রীত" },
  { id: "hidden", label: "Hidden / লুকানো" },
];

/**
 * Super-admin Shop moderation.
 *
 * Lists every listing (including hidden ones) so an admin can spot junk that
 * slipped past the create form, hide it, or delete it outright. Reported
 * listings are listed too, so a report is not a dead end.
 */
export function ShopAdmin({ instituteId, isSuper }: Props) {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [sellers, setSellers] = useState<{ id: string; name: string; count: number }[]>([]);
  const [reports, setReports] = useState<
    { id: string; productId: string; reason: string; createdAt: string }[]
  >([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sellerId, setSellerId] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ShopProduct | null>(null);
  const [notice, setNotice] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([
      listAllProductsForAdmin({ instituteId, status, sellerId, query }),
      listProductSellers(),
      isSuper ? listReports() : Promise.resolve([]),
    ])
      .then(([rows, sellerRows, reportRows]) => {
        if (cancelled) return;
        setProducts(rows);
        setSellers(sellerRows);
        setReports(reportRows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [instituteId, status, sellerId, query, isSuper]);

  const sellerName = useMemo(() => {
    const map = new Map(sellers.map((s) => [s.id, s.name]));
    return (id: string) => map.get(id) ?? id.slice(0, 8);
  }, [sellers]);

  async function refresh() {
    setLoading(true);
    const [rows, sellerRows, reportRows] = await Promise.all([
      listAllProductsForAdmin({ instituteId, status, sellerId, query }),
      listProductSellers(),
      isSuper ? listReports() : Promise.resolve([]),
    ]);
    setProducts(rows);
    setSellers(sellerRows);
    setReports(reportRows);
    setLoading(false);
  }

  async function hide(product: ShopProduct) {
    setBusyId(product.id);
    try {
      await setProductStatus(product.id, "hidden");
      setNotice(`"${product.title}" is now hidden / "${product.title}" এখন লুকানো`);
      await refresh();
    } catch {
      setNotice("Could not hide the listing / লিস্টিং লুকানো যায়নি");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(product: ShopProduct) {
    setBusyId(product.id);
    try {
      await deleteProduct(product.id);
      setPendingDelete(null);
      setNotice(`"${product.title}" was deleted / "${product.title}" মুছে ফেলা হয়েছে`);
      await refresh();
    } catch {
      setNotice("Could not delete the listing / লিস্টিং মুছে ফেলা যায়নি");
    } finally {
      setBusyId(null);
    }
  }

  async function resolveReport(reportId: string) {
    setBusyId(reportId);
    try {
      await deleteReport(reportId);
      await refresh();
    } catch {
      setNotice("Could not resolve the report / রিপোর্ট সমাধান করা যায়নি");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title / শিরোনাম খুঁজুন"
            aria-label="Search listings"
            className="h-11 rounded-xl pl-9"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Refresh listings"
          onClick={() => void refresh()}
          disabled={loading}
          className="size-11 rounded-xl"
        >
          <RefreshCw className="size-4" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger aria-label="Filter by status" className="h-11 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sellerId} onValueChange={setSellerId}>
          <SelectTrigger aria-label="Filter by seller" className="h-11 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sellers / সব বিক্রেতা</SelectItem>
            {sellers.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name} ({s.count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {notice && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-xs text-foreground"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      {loading ? (
        <ul className="space-y-2" aria-busy="true" aria-label="Loading listings">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex gap-3 rounded-xl border border-border p-2">
              <Skeleton className="size-14 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </li>
          ))}
        </ul>
      ) : products.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          No listings here / এখানে কোনো লিস্টিং নেই
        </p>
      ) : (
        <ul className="space-y-2">
          {products.map((p) => (
            <li
              key={p.id}
              className="flex gap-3 rounded-xl border border-border bg-card p-2 text-card-foreground"
            >
              <ShopImage
                src={p.images[0] ? imageUrl(p.images[0]) : ""}
                alt={p.title}
                className="size-14 shrink-0 rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{p.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {sellerName(p.sellerId)} · ৳{p.price} · qty {p.quantity}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="text-[10px]">
                    {statusLabel(p.status)}
                  </Badge>
                  {p.status !== "hidden" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 rounded-lg px-2 text-[11px]"
                      disabled={busyId === p.id}
                      onClick={() => void hide(p)}
                    >
                      <EyeOff className="size-3.5" aria-hidden="true" /> Hide / লুকান
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-lg px-2 text-[11px] text-destructive"
                    disabled={busyId === p.id}
                    onClick={() => setPendingDelete(p)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" /> Delete / মুছুন
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {isSuper && (
        <section aria-labelledby="shop-reports-heading" className="pt-2">
          <h3
            id="shop-reports-heading"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            <Flag className="size-3.5" aria-hidden="true" />
            Reported listings / রিপোর্ট করা লিস্টিং
          </h3>
          {reports.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              <Package className="mx-auto mb-1 size-5" aria-hidden="true" />
              No reported listings / কোনো রিপোর্ট নেই
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {reports.map((r) => {
                const product = products.find((p) => p.id === r.productId);
                return (
                  <li
                    key={r.id}
                    className="rounded-xl border border-border bg-card p-3 text-card-foreground"
                  >
                    <p className="text-sm font-semibold">
                      {product?.title ?? "Removed listing / মুছে ফেলা লিস্টিং"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{r.reason}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 h-8 rounded-lg text-[11px]"
                      disabled={busyId === r.id}
                      onClick={() => void resolveReport(r.id)}
                    >
                      Resolve / সমাধান
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this listing? / এই লিস্টিং মুছবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              "{pendingDelete?.title}" and its photos will be removed permanently. This cannot be
              undone. / "{pendingDelete?.title}" এবং এর ছবি স্থায়ীভাবে মুছে যাবে। এটি ফেরানো যাবে না।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel / বাতিল</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) void remove(pendingDelete);
              }}
            >
              Delete / মুছুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
