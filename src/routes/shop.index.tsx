import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Heart,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Store,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/shell/ResponsiveSheet";
import { Input } from "@/components/ui/input";
import { ProductCard } from "@/components/sohoj/shop/ProductCard";
import { ShopFilterPanel } from "@/components/sohoj/shop/ShopFilterPanel";
import {
  CATEGORY_ICONS,
  EMPTY_SHOP_FILTERS,
  type ShopFilters,
} from "@/components/sohoj/shop/shop-filters";
import { SHOP_CATEGORIES, type ShopProduct } from "@/lib/shop";
import { currentShopInstitute } from "@/lib/shop-scope";
import { useConnectivity } from "@/hooks/use-connectivity";
import { listProducts } from "@/lib/repo/shop";
import { listWishlistIds, toggleWishlist } from "@/lib/repo/wishlist";
import { recentProductIds } from "@/lib/shop-recent";
import { shopFeedResource } from "@/lib/resources";
import { useShellViewport } from "@/hooks/use-shell-viewport";

export const Route = createFileRoute("/shop/")({
  head: () => ({ meta: [{ title: "Campus Shop — Campus Path" }] }),
  component: ShopHome,
});

const SEGMENTS = [
  { to: "/shop", label: "Home" },
  { to: "/shop/wishlist", label: "Wishlist" },
  { to: "/shop/requests", label: "Requests" },
  { to: "/shop/my", label: "My Shop" },
] as const;

function ShopHome() {
  const institute = currentShopInstitute();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filters, setFilters] = useState<ShopFilters>(EMPTY_SHOP_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [products, setProducts] = useState<ShopProduct[]>(() => shopFeedResource.get());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const { online } = useConnectivity();
  const touchY = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(
    async (nextPage: number, append = false) => {
      if (nextPage === 0) {
        setLoading(true);
        setLoadError("");
      }
      setBusy(true);
      try {
        const min = filters.minPrice.trim() === "" ? undefined : Number(filters.minPrice);
        const max = filters.maxPrice.trim() === "" ? undefined : Number(filters.maxPrice);
        const result = await listProducts(
          institute,
          {
            query: debounced,
            ...(filters.category !== "all" ? { category: filters.category } : {}),
            ...(filters.condition !== "all" ? { condition: filters.condition } : {}),
            ...(min !== undefined && Number.isFinite(min) ? { minPrice: min } : {}),
            ...(max !== undefined && Number.isFinite(max) ? { maxPrice: max } : {}),
            sort: filters.sort,
          },
          nextPage,
          20,
        );
        setProducts((prev) => (append ? [...prev, ...result.items] : result.items));
        if (
          nextPage === 0 &&
          !debounced &&
          filters.category === "all" &&
          filters.condition === "all" &&
          min === undefined &&
          max === undefined
        )
          shopFeedResource.set(result.items);
        setHasMore(result.hasMore);
        setPage(nextPage);
      } catch {
        setLoadError("আইটেম লোড করা যায়নি — আবার চেষ্টা করুন / Could not load items — please retry");
      } finally {
        setLoading(false);
        setBusy(false);
      }
    },
    [institute, debounced, filters],
  );

  useEffect(() => {
    void load(0);
    void listWishlistIds().then(setWishlist);
    setRecent(recentProductIds());
    return shopFeedResource.subscribe(setProducts);
  }, [load]);

  const visibleProducts = useMemo(
    () =>
      filters.department ? products.filter((p) => p.department === filters.department) : products,
    [products, filters.department],
  );

  const sections = useMemo(
    () => ({
      newArrivals: [...visibleProducts]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8),
      under500: visibleProducts.filter((p) => p.price < 500).slice(0, 8),
      books: visibleProducts.filter((p) => p.category === "books_notes").slice(0, 8),
      recent: recent
        .map((id) => products.find((p) => p.id === id))
        .filter(Boolean) as ShopProduct[],
    }),
    [visibleProducts, recent, products],
  );

  async function toggleHeart(id: string) {
    const wasActive = wishlist.includes(id);
    setWishlist((prev) => (wasActive ? prev.filter((x) => x !== id) : [...prev, id]));
    try {
      const active = await toggleWishlist(id, wasActive);
      setWishlist((prev) =>
        active ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
      );
    } catch {
      setWishlist((prev) => (wasActive ? [...prev, id] : prev.filter((x) => x !== id)));
    }
  }

  const cardProps = { wishlist, onToggleWishlist: (id: string) => void toggleHeart(id) };

  function horizontal(title: string, items: ShopProduct[]) {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2">
        <h2 className="text-sm font-bold">{title}</h2>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {items.map((p) => (
            <div key={p.id} className="w-36 shrink-0">
              <ProductCard product={p} compact {...cardProps} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="bg-desk min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
      <div className="sticky top-0 z-30 border-b border-border bg-background/95 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur">
        <div className="shell-container">
          <div className="flex items-center gap-2">
            <Link to="/" aria-label="Back to home">
              <Button variant="ghost" size="icon" className="-ml-2" aria-label="Back to home">
                <ArrowLeft />
              </Button>
            </Link>
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search items / আইটেম খুঁজুন"
                aria-label="Search shop items"
                className="h-10 rounded-xl pl-9"
              />
            </div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Filters and sort"
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal />
            </Button>
          </div>
          <div className="mt-2 flex gap-1 rounded-xl bg-muted p-1">
            {SEGMENTS.map((s) => (
              <Link
                key={s.to}
                to={s.to}
                className="flex-1 rounded-lg py-1.5 text-center text-[10px] font-semibold text-muted-foreground hover:bg-card hover:text-primary"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <main className="shell-container space-y-4 pt-4">
        <section className="rounded-2xl bg-hero px-4 py-4 text-primary-foreground">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald">
            <Store className="size-3.5" /> Campus Shop
          </p>
          <h1 className="font-display mt-1 text-lg font-bold">
            Find it on campus / ক্যাম্পাসে খুঁজে নিন
          </h1>
          <p className="mt-1 text-[11px] text-primary-foreground/75">
            Buy and sell used items. Pay in person.
          </p>
        </section>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, category: "all" }))}
            className={`grid w-16 shrink-0 place-items-center gap-1 rounded-2xl border p-2 text-[9px] font-semibold ${filters.category === "all" ? "border-emerald bg-emerald-soft text-emerald" : "border-border bg-card text-muted-foreground"}`}
          >
            <Package className="size-5" /> All
          </button>
          {SHOP_CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICONS[c.id];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilters((f) => ({ ...f, category: c.id }))}
                className={`grid w-16 shrink-0 place-items-center gap-1 rounded-2xl border p-2 text-center text-[9px] font-semibold leading-tight ${filters.category === c.id ? "border-emerald bg-emerald-soft text-emerald" : "border-border bg-card text-muted-foreground"}`}
              >
                <Icon className="size-5" /> {c.label.split(" / ")[0]}
              </button>
            );
          })}
        </div>

        <div className="flex gap-6">
          {/* The desktop filter sidebar (DESIGN.md §11.6). On a phone the
              same panel opens in a bottom sheet instead. */}
          <aside className="hidden w-60 shrink-0 lg:block">
            <div className="sticky top-28 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
              <ShopFilterPanel
                filters={filters}
                onChange={(next) => {
                  setFilters(next);
                  void load(0);
                }}
                resultCount={visibleProducts.length}
              />
            </div>
          </aside>

          <div className="min-w-0 flex-1 space-y-4">
            {loadError && (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-center">
                <p className="text-[11px] text-destructive">{loadError}</p>
                <Button className="mt-2" size="sm" variant="outline" onClick={() => void load(0)}>
                  Retry / আবার চেষ্টা
                </Button>
              </div>
            )}

            {!online && (
              <p className="flex items-center gap-2 rounded-2xl border border-border bg-card p-3 text-[11px] text-muted-foreground">
                <WifiOff className="size-4" /> Offline — showing cached items / অফলাইন
              </p>
            )}

            {loading ? (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 6 }, (_, i) => (
                  <div
                    key={i}
                    className="animate-pulse overflow-hidden rounded-2xl border border-border bg-card"
                  >
                    <div className="aspect-square bg-muted" />
                    <div className="space-y-2 p-3">
                      <div className="h-3 w-3/4 rounded bg-muted" />
                      <div className="h-3 w-1/2 rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* The discovery rails only make sense on a phone. On a desktop
                    the filter sidebar and the full grid do the job. */}
                <div className="lg:hidden">
                  {horizontal("New arrivals / নতুন আইটেম", sections.newArrivals)}
                  {horizontal("Under ৳500 / ৫০০ টাকার কম", sections.under500)}
                  {horizontal("Books & Notes / বই ও নোট", sections.books)}
                  {horizontal("Recently viewed / সম্প্রতি দেখা", sections.recent)}
                </div>

                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">All items / সব আইটেম</h2>
                    <span className="text-[10px] text-muted-foreground">
                      {visibleProducts.length} found
                    </span>
                  </div>
                  {visibleProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                      No items found / কোনো আইটেম পাওয়া যায়নি।
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
                      {visibleProducts.map((p) => (
                        <ProductCard key={p.id} product={p} {...cardProps} />
                      ))}
                    </div>
                  )}
                  {hasMore && (
                    <div className="flex justify-center pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void load(page + 1, true)}
                      >
                        {busy ? "Loading…" : "Load more / আরও"}
                      </Button>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </main>

      <Link
        to="/shop/new"
        aria-label="Sell an item"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 grid size-14 place-items-center rounded-full bg-emerald text-emerald-foreground shadow-[var(--shadow-float)]"
      >
        <Plus className="size-6" />
      </Link>

      <ResponsiveSheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Filters / ফিল্টার">
        <div className="pt-3">
          <ShopFilterPanel
            filters={filters}
            onChange={setFilters}
            resultCount={visibleProducts.length}
          />
          <div className="mt-4 flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setFilters({ ...EMPTY_SHOP_FILTERS, sort: filters.sort })}
            >
              Reset
            </Button>
            <Button
              variant="emerald"
              className="flex-1"
              onClick={() => {
                setFiltersOpen(false);
                void load(0);
              }}
            >
              Apply / প্রয়োগ
            </Button>
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
