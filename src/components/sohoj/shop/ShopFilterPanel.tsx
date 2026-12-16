import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEPARTMENT_OPTIONS } from "@/lib/teachers";
import { SHOP_CONDITIONS } from "@/lib/shop";
import {
  EMPTY_SHOP_FILTERS,
  SHOP_CATEGORIES,
  type ShopCategory,
  type ShopCondition,
  type ShopFilters,
  type ShopSort,
} from "@/components/sohoj/shop/shop-filters";
import { cn } from "@/lib/utils";

interface Props {
  filters: ShopFilters;
  onChange: (next: ShopFilters) => void;
  /** How many items match the current filters. */
  resultCount?: number;
  className?: string;
}

/**
 * The shop filters (DESIGN.md §11.6).
 *
 * The same fields render in two places: as a 240px sidebar beside the product
 * grid on a laptop and wider, and inside the bottom sheet on a phone. Both
 * share this component so the two presentations cannot drift apart.
 */
export function ShopFilterPanel({ filters, onChange, resultCount, className }: Props) {
  const set = <K extends keyof ShopFilters>(key: K, value: ShopFilters[K]) =>
    onChange({ ...filters, [key]: value });

  const activeCount =
    (filters.category !== "all" ? 1 : 0) +
    (filters.condition !== "all" ? 1 : 0) +
    (filters.department ? 1 : 0) +
    (filters.minPrice ? 1 : 0) +
    (filters.maxPrice ? 1 : 0);

  return (
    <div className={cn("space-y-5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Filters / ফিল্টার</h2>
        {activeCount > 0 ? (
          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-bold text-primary">
            {activeCount} active
          </span>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="shop-category" className="text-[11px] font-semibold text-muted-foreground">
          Category / বিভাগ
        </label>
        <Select
          value={filters.category}
          onValueChange={(v) => set("category", v as ShopCategory | "all")}
        >
          <SelectTrigger id="shop-category" className="h-10 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {SHOP_CATEGORIES.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="shop-condition" className="text-[11px] font-semibold text-muted-foreground">
          Condition / অবস্থা
        </label>
        <Select
          value={filters.condition}
          onValueChange={(v) => set("condition", v as ShopCondition | "all")}
        >
          <SelectTrigger id="shop-condition" className="h-10 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any condition</SelectItem>
            {SHOP_CONDITIONS.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="shop-department"
          className="text-[11px] font-semibold text-muted-foreground"
        >
          Department / বিভাগ
        </label>
        <Select value={filters.department} onValueChange={(v) => set("department", v)}>
          <SelectTrigger id="shop-department" className="h-10 rounded-xl">
            <SelectValue placeholder="All departments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All departments</SelectItem>
            {DEPARTMENT_OPTIONS.map((d) => (
              <SelectItem key={d.key} value={d.english}>
                {d.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-muted-foreground">Price / দাম</span>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            value={filters.minPrice}
            onChange={(e) => set("minPrice", e.target.value)}
            aria-label="Minimum price"
            placeholder="Min ৳"
            className="h-10 rounded-xl"
          />
          <Input
            type="number"
            min={0}
            value={filters.maxPrice}
            onChange={(e) => set("maxPrice", e.target.value)}
            aria-label="Maximum price"
            placeholder="Max ৳"
            className="h-10 rounded-xl"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="shop-sort" className="text-[11px] font-semibold text-muted-foreground">
          Sort / সাজান
        </label>
        <Select value={filters.sort} onValueChange={(v) => set("sort", v as ShopSort)}>
          <SelectTrigger id="shop-sort" className="h-10 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest / নতুন</SelectItem>
            <SelectItem value="price_asc">Price low → high</SelectItem>
            <SelectItem value="price_desc">Price high → low</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {activeCount > 0 ? (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => onChange({ ...EMPTY_SHOP_FILTERS, sort: filters.sort })}
        >
          Reset / রিসেট
        </Button>
      ) : null}

      {typeof resultCount === "number" ? (
        <p className="text-[11px] text-muted-foreground">{resultCount} items / আইটেম</p>
      ) : null}
    </div>
  );
}
