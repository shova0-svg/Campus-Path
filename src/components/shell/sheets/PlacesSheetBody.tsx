import { useMemo, useState } from "react";
import {
  Building2,
  ChevronRight,
  Flag,
  LocateFixed,
  QrCode,
  Search,
  SearchX,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CATEGORY_ICON, CATEGORY_TONE } from "@/components/sohoj/category-icon";
import {
  ALL_START_POINTS,
  CATEGORY_META,
  floorLabel,
  MAIN_GATE,
  QR_START_POINT,
  searchLocations,
  START_POINTS,
  type CampusLocation,
  type Category,
  type CategoryFilter,
  type StartPointId,
} from "@/lib/campus-data";
import type { Building, Institute } from "@/lib/campus-data";
import { openFeedback } from "@/lib/feedback";
import { logEvent } from "@/lib/analytics";
import { sortRooms } from "@/lib/routine";
import { cn } from "@/lib/utils";

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "All" },
  ...(Object.keys(CATEGORY_META) as Category[]).map((c) => ({
    id: c,
    label: CATEGORY_META[c].label,
  })),
];

interface Props {
  institute: Institute;
  buildings: Building[];
  locations: CampusLocation[];
  /** The current start point id. */
  startId: StartPointId;
  /** The building the start point belongs to, when it came from a building. */
  startBuildingId: string | null;
  onChangeStart: (value: string) => void;
  onScan: () => void;
  onSelectLocation: (id: string) => void;
}

/**
 * The body of the "places and directions" sheet.
 *
 * It carries the existing "Where are you now?" start-point selector, the
 * Scan QR button, the room search and the results list. The logic is the
 * same as it was on Home — only the place it lives is different.
 */
export function PlacesSheetBody({
  institute,
  buildings,
  locations,
  startId,
  startBuildingId,
  onChangeStart,
  onScan,
  onSelectLocation,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("all");

  const results = useMemo(
    () => sortRooms(searchLocations(locations, buildings, query, filter)),
    [locations, buildings, query, filter],
  );
  const grouped = useMemo(() => {
    const map = new Map<string, CampusLocation[]>();
    for (const loc of results) {
      const list = map.get(loc.buildingId) ?? [];
      list.push(loc);
      map.set(loc.buildingId, list);
    }
    return [...map.entries()].map(([id, list]) => ({
      id,
      building: buildings.find((b) => b.id === id),
      list,
    }));
  }, [results, buildings]);

  const showBuildings = query.trim() === "" && filter === "all";
  const startOptions =
    startId === QR_START_POINT.id ? [...START_POINTS, QR_START_POINT] : START_POINTS;

  return (
    <div className="space-y-4 pt-1">
      {/* Where are you now? */}
      <section className="rounded-3xl border border-border bg-card p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <LocateFixed className="size-4 text-emerald" /> Where are you now?
        </p>
        <p className="font-bangla text-[11px] text-muted-foreground">আপনি এখন কোথায়?</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Select
            value={startBuildingId ? `b:${startBuildingId}` : startId}
            onValueChange={onChangeStart}
          >
            <SelectTrigger
              className="h-12 min-w-0 flex-1 rounded-2xl bg-muted/60 text-left"
              aria-label="Current location"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Start points</SelectLabel>
                {startOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>Buildings</SelectLabel>
                {buildings.map((b) => (
                  <SelectItem key={b.id} value={`b:${b.id}`}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button variant="emerald" size="xl" onClick={onScan} className="shrink-0 px-4">
            <QrCode /> Scan QR
          </Button>
        </div>
      </section>

      {/* Search */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) logEvent("search", { room: query.trim() });
            }}
            placeholder="Search room 205, Computer Lab, উপবৃত্তি…"
            aria-label="Search destinations"
            className="h-13 rounded-2xl border-border bg-card pl-12 text-base focus-visible:shadow-[var(--shadow-glow)]"
          />
        </div>
        {/* `min-w-0` on the scroller so the chip row scrolls inside it
            instead of stretching the sheet. */}
        <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {FILTERS.map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant={filter === f.id ? "pillActive" : "pill"}
              onClick={() => setFilter(f.id)}
              className="h-9 shrink-0 px-4"
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Results */}
      <section>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
          <h2 className="text-base font-semibold">
            {showBuildings ? "Buildings" : "Destinations"}
          </h2>
          <span className="text-xs text-muted-foreground">
            {showBuildings ? `${buildings.length} buildings` : `${results.length} found`}
          </span>
        </div>

        {showBuildings ? (
          /* `minmax(0, 1fr)`: a grid track sizes itself to its content's
             min-content width by default, which made the building rows
             wider than a narrow sheet and pushed their right edge off the
             screen. */
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
            {buildings.map((b) => {
              const inBuilding = locations.filter((l) => l.buildingId === b.id);
              const floors = new Set(inBuilding.map((l) => l.floor)).size;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setQuery(b.name);
                    setFilter("all");
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3.5 text-left shadow-[var(--shadow-card)] transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              );
            })}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
            <SearchX className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-3 font-medium">
              {query ? `No place matches "${query}"` : "No rooms added yet"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {query
                ? "Try another name, or ask your campus admin to add it."
                : "আপনার ক্যাম্পাস অ্যাডমিন Admin Mode থেকে রুম যোগ করতে পারবেন।"}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map((group) => (
              <div key={group.id}>
                <div className="mb-2 flex items-center gap-2 px-1">
                  <Building2 className="size-3.5 text-primary" />
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-primary">
                    {group.building?.name ?? "Other"}
                  </h3>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                    {group.list.length}
                  </span>
                </div>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {group.list.map((loc) => {
                    const Icon = CATEGORY_ICON[loc.category];
                    return (
                      <li key={loc.id}>
                        <div className="flex items-center gap-1 rounded-2xl border border-border bg-card p-3.5 shadow-[var(--shadow-card)]">
                          <button
                            type="button"
                            onClick={() => onSelectLocation(loc.id)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <span
                              className={cn(
                                "grid size-11 shrink-0 place-items-center rounded-xl",
                                CATEGORY_TONE[loc.category],
                              )}
                            >
                              <Icon className="size-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="truncate font-semibold">{loc.name}</span>
                                {loc.custom && (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-soft px-2 py-0.5 text-[10px] font-semibold text-emerald">
                                    <Sparkles className="size-3" /> New
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                {loc.buildingNo ? `Building ${loc.buildingNo} · ` : ""}
                                {floorLabel(loc.floor)}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Report wrong info about ${loc.name}`}
                            onClick={() =>
                              openFeedback({
                                category: "missing_room",
                                message: `Room ${loc.name} — `,
                                page: "home",
                              })
                            }
                            className="shrink-0 rounded-lg p-1.5 text-muted-foreground/60 hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Flag className="size-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export { ALL_START_POINTS, MAIN_GATE };
