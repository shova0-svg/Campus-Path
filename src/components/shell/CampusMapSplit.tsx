import { useMemo, useState, type ReactNode } from "react";
import { Building2, ChevronRight, Map as MapIcon, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Building } from "@/lib/campus-data";
import type { CampusLocation } from "@/lib/campus-data";
import { cn } from "@/lib/utils";

interface Props {
  /** The map itself, rendered in the large area. */
  map: ReactNode;
  /** The campus buildings, listed in the side panel. */
  buildings: Building[];
  /** The locations inside those buildings. */
  locations: CampusLocation[];
  /** Called when a building is picked from the list. */
  onSelectBuilding?: (buildingId: string) => void;
  /** The building currently selected, highlighted in the list. */
  selectedBuildingId?: string | null;
  /**
   * Always stack the map above the building list, whatever the viewport is.
   *
   * The split view is chosen by viewport width, but the map can also open in
   * a narrow side panel on a wide screen. There the two columns would share
   * 480px and the building names would be cut off, so the panel asks for
   * the stacked layout instead.
   */
  stacked?: boolean;
}

/**
 * The campus map split view (DESIGN.md §11.5).
 *
 * On a laptop and wider the map takes 60% and the building list 40%, so the
 * list stays beside the map instead of pushing it off the screen. On a phone
 * the map fills the screen and the building list sits in a draggable bottom
 * sheet that can be pulled up over the map.
 */
export function CampusMapSplit({
  map,
  buildings,
  locations,
  onSelectBuilding,
  selectedBuildingId,
  stacked = false,
}: Props) {
  const [query, setQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return buildings;
    return buildings.filter((b) => {
      const inBuilding = locations.filter((l) => l.buildingId === b.id);
      return (
        b.name.toLowerCase().includes(needle) ||
        inBuilding.some((l) => l.name.toLowerCase().includes(needle))
      );
    });
  }, [buildings, locations, query]);

  const list = (
    <div className="space-y-2">
      {filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          কোনো ভবন পাওয়া যায়নি / No building found.
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((b) => {
            const inBuilding = locations.filter((l) => l.buildingId === b.id);
            const floors = new Set(inBuilding.map((l) => l.floor)).size;
            const active = selectedBuildingId === b.id;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => onSelectBuilding?.(b.id)}
                  aria-current={active ? "true" : undefined}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                    active
                      ? "border-primary bg-primary-soft"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                    <Building2 className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{b.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {inBuilding.length} rooms · {floors} floors
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const searchField = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="রুম বা ভবন খুঁজুন…"
        aria-label="Search rooms and buildings"
        className="h-11 rounded-xl pl-10"
      />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* The desktop split view: the map on the left at 60%, the building list
          on the right at 40%. */}
      <div
        className={cn(
          "hidden gap-5 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
          stacked && "lg:hidden",
        )}
      >
        <div className="min-w-0">{map}</div>
        <aside className="min-w-0">
          <div className="sticky top-4 space-y-3">
            <div className="rounded-3xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
              <h2 className="text-sm font-semibold">ভবন / Buildings</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {filtered.length} buildings · tap one to see its rooms
              </p>
              <div className="mt-3">{searchField}</div>
            </div>
            <div className="shell-scroll max-h-[calc(100dvh-16rem)] overflow-y-auto pr-1">
              {list}
            </div>
          </div>
        </aside>
      </div>

      {/* The phone layout: the map fills the screen and the building list lives
          in a bottom sheet that slides up over it. */}
      <div className={cn("lg:hidden", stacked && "lg:block")}>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
          {map}
        </div>

        {/* The handle that opens the sheet. */}
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-expanded={sheetOpen}
          className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-30 mx-auto flex w-max items-center gap-2 rounded-full bg-card px-4 py-2.5 text-xs font-semibold text-primary shadow-[var(--shadow-card)] ring-1 ring-border"
        >
          <MapIcon className="size-4" /> ভবন ও রুম / Buildings & rooms
          <ChevronRight className="size-3.5" />
        </button>

        {sheetOpen && (
          <div className="fixed inset-0 z-40 flex items-end">
            <button
              type="button"
              aria-label="Close the buildings sheet"
              onClick={() => setSheetOpen(false)}
              className="absolute inset-0 bg-foreground/40"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Buildings and rooms"
              className="shell-scroll relative max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border-t border-border bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
            >
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-border" aria-hidden="true" />
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">ভবন / Buildings</h2>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close"
                  className="flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted"
                >
                  <X className="size-5" />
                </button>
              </div>
              <div className="mt-3">{searchField}</div>
              <div className="mt-3">{list}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
