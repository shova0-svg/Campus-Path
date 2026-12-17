import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Building2,
  DoorOpen,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  QrCode,
  Search,
  SearchX,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildRouteBetween,
  destinationGroups,
  originChoices,
  readRememberedChoice,
  ROUTE_CHOICE_KEY,
  searchPlaces,
  swapRoute,
  type RouteDestination,
  type RouteOrigin,
} from "@/lib/route-selection";
import { floorLabel, type Building, type CampusLocation } from "@/lib/campus-data";
import { safeGet, safeSet } from "@/lib/storage";

interface Props {
  buildings: Building[];
  locations: CampusLocation[];
  /** The building a QR code pointed at, used as the destination. */
  destinationBuildingId?: string | null;
  /** The checkpoint a QR code pointed at, used as the start. */
  startFromCheckpointId?: string | null;
  onScan: () => void;
}

/**
 * The body of the Places sheet.
 *
 * It asks two questions — where you are, and where you want to go — and then
 * shows the walking route between them. Both ends can be set by scanning a QR
 * code or by picking from a list.
 *
 * The route comes from the campus data. When the data cannot support a route
 * the screen says so instead of making one up.
 */
export function PlacesSheetBody({
  buildings,
  locations,
  destinationBuildingId = null,
  startFromCheckpointId = null,
  onScan,
}: Props) {
  const [origin, setOrigin] = useState<RouteOrigin | null>(null);
  const [destination, setDestination] = useState<RouteDestination | null>(null);
  const [showRoute, setShowRoute] = useState(false);
  const [picker, setPicker] = useState<"origin" | "destination" | null>(null);
  const [query, setQuery] = useState("");
  const [mounted, setMounted] = useState(false);

  // The last choice is remembered, so the student does not pick the same
  // two places again every time.
  useEffect(() => {
    setMounted(true);
    const remembered = readRememberedChoice(safeGet(ROUTE_CHOICE_KEY));
    setOrigin(remembered.origin);
    setDestination(remembered.destination);
  }, []);

  // A building or a checkpoint that came from a QR code fills in the end it
  // belongs to.
  useEffect(() => {
    if (!mounted) return;
    if (destinationBuildingId) {
      const building = buildings.find((b) => b.id === destinationBuildingId);
      if (building) {
        setDestination({
          id: `building:${building.id}`,
          name: building.name,
          buildingId: building.id,
          floor: 0,
          category: "facility",
        });
      }
    }
    if (startFromCheckpointId) {
      const building = buildings.find((b) => b.id === startFromCheckpointId);
      if (building) {
        setOrigin({
          kind: "point",
          id: "academic-entrance",
          name: building.name,
        });
      }
    }
  }, [mounted, destinationBuildingId, startFromCheckpointId, buildings]);

  // The choice is written back whenever it changes.
  useEffect(() => {
    if (!mounted) return;
    safeSet(ROUTE_CHOICE_KEY, JSON.stringify({ origin, destination }));
  }, [mounted, origin, destination]);

  const groups = useMemo(() => destinationGroups(buildings, locations), [buildings, locations]);
  const origins = useMemo(() => originChoices(buildings, locations), [buildings, locations]);

  const found = useMemo(
    () => searchPlaces(query, buildings, locations),
    [query, buildings, locations],
  );

  // With no search text the picker shows every group, so the student can
  // browse; with a search it shows only what matches.
  const shown = useMemo(() => {
    if (query.trim()) return found;
    return { buildings: found.buildings, rooms: groups.rooms, facilities: groups.facilities };
  }, [query, found, groups]);

  const result = useMemo(() => {
    if (!origin || !destination) return null;
    // A building destination has no room of its own, so the route runs to the
    // building's first room — the honest closest the data allows.
    const target = destination.id.startsWith("building:")
      ? (locations.find((l) => l.buildingId === destination.buildingId) ?? null)
      : (locations.find((l) => l.id === destination.id) ?? null);
    if (!target) {
      return {
        route: null,
        problem: "no-data" as const,
        message: "এই জায়গার দিকনির্দেশ এখনো নেই / Route not available yet for this place.",
        buildingName: destination.name,
      };
    }
    return buildRouteBetween(
      origin,
      { ...destination, id: target.id, floor: target.floor },
      locations,
      buildings,
    );
  }, [origin, destination, locations, buildings]);

  const samePlace =
    origin && destination
      ? (origin.kind === "location" && origin.id === destination.id) ||
        (destination.id.startsWith("building:") &&
          origin.kind === "location" &&
          origin.buildingId === destination.buildingId)
      : false;

  const canShow = Boolean(origin && destination) && !samePlace;

  function chooseOrigin(value: RouteOrigin) {
    setOrigin(value);
    setPicker(null);
    setQuery("");
  }

  function chooseDestination(value: RouteDestination) {
    setDestination(value);
    setPicker(null);
    setQuery("");
  }

  function doSwap() {
    // A landmark such as the Main Gate is not a place to be routed to, so
    // swapping with it would lose it. The button is off in that case.
    if (origin?.kind === "point") return;
    const swapped = swapRoute(origin, destination);
    setOrigin(swapped.origin);
    setDestination(swapped.destination);
  }

  return (
    <div className="space-y-4 pt-1">
      {/* Where are you now? */}
      <section className="rounded-3xl border border-border bg-card p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <LocateFixed className="size-4 text-emerald" /> Where are you now?
        </p>
        <p className="font-bangla text-[11px] text-muted-foreground">আপনি এখন কোথায়?</p>

        {origin ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-soft px-3 py-2.5">
            <MapPin className="size-4 shrink-0 text-emerald" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{origin.name}</span>
              {origin.nameBn && (
                <span className="font-bangla block truncate text-[11px] text-muted-foreground">
                  {origin.nameBn}
                </span>
              )}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setOrigin(null);
                setShowRoute(false);
              }}
              aria-label="Clear the start point"
              className="shrink-0"
            >
              <X />
            </Button>
          </div>
        ) : (
          <Button
            variant="emerald"
            size="xl"
            className="mt-3 w-full"
            onClick={() => {
              setPicker("origin");
              setQuery("");
            }}
          >
            <LocateFixed /> Choose where you are
          </Button>
        )}

        <div className="mt-2 flex gap-2">
          <Button
            variant="pill"
            size="sm"
            className="flex-1"
            onClick={() => {
              setPicker("origin");
              setQuery("");
            }}
          >
            <Search /> Pick a place
          </Button>
          <Button variant="pill" size="sm" className="flex-1" onClick={onScan}>
            <QrCode /> Scan QR
          </Button>
        </div>
      </section>

      {/* Where do you want to go? */}
      <section className="rounded-3xl border border-border bg-card p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <Navigation className="size-4 text-primary" /> Where do you want to go?
        </p>
        <p className="font-bangla text-[11px] text-muted-foreground">কোথায় যাবেন?</p>

        {destination ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-primary-soft px-3 py-2.5">
            <MapPin className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{destination.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {floorLabel(destination.floor)}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDestination(null);
                setShowRoute(false);
              }}
              aria-label="Clear the destination"
              className="shrink-0"
            >
              <X />
            </Button>
          </div>
        ) : (
          <Button
            variant="emerald"
            size="xl"
            className="mt-3 w-full"
            onClick={() => {
              setPicker("destination");
              setQuery("");
            }}
          >
            <Navigation /> Choose a destination
          </Button>
        )}
      </section>

      {/* Swap and show */}
      <div className="flex items-center gap-2">
        <Button
          variant="pill"
          size="sm"
          onClick={doSwap}
          disabled={!origin || !destination || origin.kind === "point"}
          aria-label="Swap the start and the destination"
        >
          <ArrowLeftRight /> Swap
        </Button>
        <Button
          variant="emerald"
          size="lg"
          className="flex-1"
          disabled={!canShow}
          onClick={() => setShowRoute(true)}
        >
          Show route / পথ দেখান
        </Button>
      </div>

      {samePlace && (
        <p className="rounded-2xl bg-emerald-soft p-3 text-sm font-medium text-emerald">
          আপনি ইতিমধ্যে সেখানে আছেন / You are already here.
        </p>
      )}

      {/* The picker */}
      {picker && (
        <section className="rounded-3xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {picker === "origin" ? "Where are you now?" : "Where do you want to go?"}
            </p>
            <Button variant="ghost" size="sm" onClick={() => setPicker(null)}>
              <X />
            </Button>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a room, building or place…"
              aria-label="Search for a place"
              className="h-12 rounded-2xl border-border bg-card pl-12 text-base"
            />
          </div>

          <div className="mt-3 max-h-[45vh] space-y-4 overflow-y-auto" data-testid="place-picker">
            {picker === "origin" && !query && (
              <div>
                <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Start points
                </p>
                <ul className="space-y-1.5">
                  {origins
                    .filter((o) => o.kind === "point")
                    .map((o) => (
                      <li key={o.id}>
                        <button
                          type="button"
                          onClick={() => chooseOrigin(o)}
                          className="flex w-full items-center gap-2.5 rounded-2xl border border-border bg-card px-3 py-2.5 text-left hover:bg-muted/40"
                        >
                          <Footprints className="size-4 shrink-0 text-emerald" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{o.name}</span>
                            {o.nameBn && (
                              <span className="font-bangla block truncate text-[11px] text-muted-foreground">
                                {o.nameBn}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {picker === "origin" && (
              <PlaceList
                title="Buildings"
                places={shown.buildings}
                onPick={(b) =>
                  chooseOrigin({
                    kind: "location",
                    id: `building:${b.id}`,
                    name: b.name,
                    buildingId: b.id,
                  })
                }
                render={(b) => (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Building2 className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{b.name}</span>
                  </span>
                )}
              />
            )}

            {picker === "origin" && (
              <PlaceList
                title="Rooms and places"
                places={[...shown.rooms, ...shown.facilities]}
                onPick={(l) =>
                  chooseOrigin({
                    kind: "location",
                    id: l.id,
                    name: l.name,
                    nameBn: l.nameBn,
                    buildingId: l.buildingId,
                  })
                }
                render={(l) => (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <DoorOpen className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{l.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {floorLabel(l.floor)}
                      </span>
                    </span>
                  </span>
                )}
              />
            )}

            {picker === "destination" && (
              <PlaceList
                title="Buildings"
                places={shown.buildings}
                onPick={(b) =>
                  chooseDestination({
                    id: `building:${b.id}`,
                    name: b.name,
                    buildingId: b.id,
                    floor: 0,
                    category: "facility",
                  })
                }
                render={(b) => (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Building2 className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{b.name}</span>
                  </span>
                )}
              />
            )}

            {picker === "destination" && (
              <PlaceList
                title="Rooms"
                places={shown.rooms}
                onPick={(l) =>
                  chooseDestination({
                    id: l.id,
                    name: l.name,
                    nameBn: l.nameBn,
                    buildingId: l.buildingId,
                    floor: l.floor,
                    category: l.category,
                  })
                }
                render={(l) => (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <DoorOpen className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{l.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {floorLabel(l.floor)}
                      </span>
                    </span>
                  </span>
                )}
              />
            )}

            {picker === "destination" && (
              <PlaceList
                title="Facilities"
                places={shown.facilities}
                onPick={(l) =>
                  chooseDestination({
                    id: l.id,
                    name: l.name,
                    nameBn: l.nameBn,
                    buildingId: l.buildingId,
                    floor: l.floor,
                    category: l.category,
                  })
                }
                render={(l) => (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Sparkles className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{l.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {floorLabel(l.floor)}
                      </span>
                    </span>
                  </span>
                )}
              />
            )}
          </div>
        </section>
      )}

      {/* The route */}
      {showRoute && result && (
        <section className="space-y-3">
          {result.route && result.route.steps.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
                  <Footprints className="size-3.5" /> {result.route.walkingSteps} steps
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-soft px-3 py-1.5 text-xs font-semibold text-emerald">
                  <Timer className="size-3.5" /> {result.route.minutes} min
                </span>
              </div>

              <ol className="space-y-0">
                {result.route.steps.map((step, index) => (
                  <li key={`${step.kind}-${index}`} className="flex gap-3">
                    <div className="flex shrink-0 flex-col items-center">
                      <span className="grid size-7 place-items-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">
                        {index + 1}
                      </span>
                      {index < 99 && <span className="w-px flex-1 bg-border" />}
                    </div>
                    <div className="min-w-0 pb-4">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
                        {step.title}
                      </p>
                      <p className="font-bangla text-[11px] text-muted-foreground">
                        {step.titleBn}
                      </p>
                      <p className="mt-0.5 text-sm leading-snug">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="rounded-3xl border border-dashed border-border bg-card p-6 text-center">
              <SearchX className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">
                {result.message ?? "পথ এখনো নেই / Route not available yet."}
              </p>
              {result.buildingName && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {result.buildingName} · {floorLabel(destination?.floor ?? 0)}
                </p>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** A short list of places. */
function PlaceList<T>({
  title,
  places,
  onPick,
  render,
}: {
  title: string;
  places: T[];
  onPick: (place: T) => void;
  render: (place: T) => ReactNode;
}) {
  if (places.length === 0) return null;
  return (
    <div>
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <ul className="space-y-1.5">
        {places.map((place, index) => (
          <li key={index}>
            <button
              type="button"
              onClick={() => onPick(place)}
              className="flex w-full items-center gap-2.5 rounded-2xl border border-border bg-card px-3 py-2.5 text-left hover:bg-muted/40"
            >
              {render(place)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
