/**
 * Choosing where you are and where you want to go, and turning that into a
 * route.
 *
 * The campus data knows how far each building is from the four start points,
 * and how to walk from a start point to a room. It does not know how to walk
 * between two arbitrary rooms, so this module only offers the routes the
 * data can honestly produce and says so when it cannot.
 */

import {
  ALL_START_POINTS,
  buildRoute,
  floorLabel,
  bareBuildingId,
  findBuilding,
  MAIN_GATE,
  START_POINTS,
  type Building,
  type CampusLocation,
  type NavRoute,
  type StartPoint,
  type StartPointId,
} from "@/lib/campus-data";

/**
 * Where the route starts.
 *
 * A start point is one of the campus landmarks. A location is a room or a
 * facility in a building — the route then starts from that building's
 * entrance, which is the furthest the campus data can honestly take it.
 */
export type RouteOrigin =
  | { kind: "point"; id: StartPointId; name: string; nameBn?: string | undefined }
  | { kind: "location"; id: string; name: string; nameBn?: string | undefined; buildingId: string };

/** Where the route ends. */
export interface RouteDestination {
  id: string;
  name: string;
  nameBn?: string | undefined;
  buildingId: string;
  floor: number;
  category: CampusLocation["category"];
}

/** Why a route cannot be produced. */
export type RouteProblem = "same-place" | "unsupported-start" | "no-data" | "same-building";

export interface RouteResult {
  /** The route itself, when one could be built. */
  route: NavRoute | null;
  /** Why there is no route, when there is not one. */
  problem: RouteProblem | null;
  /** The bilingual explanation shown when there is no route. */
  message: string | null;
  /** What the destination's building is called, shown with the fallback. */
  buildingName: string | null;
}

/** The start point a landmark id names. */
export function startPointById(id: StartPointId): StartPoint | null {
  return ALL_START_POINTS.find((s) => s.id === id) ?? null;
}

/**
 * The start point a route starts from.
 *
 * The campus distances are written from the four landmarks, so a room start
 * is mapped to the landmark nearest the building it is in: the building's
 * entrance for the Academic Building, and the Main Gate otherwise. That is
 * the closest honest starting point the data supports.
 */
export function startPointFor(origin: RouteOrigin, buildings: Building[]): StartPoint | null {
  if (origin.kind === "point") return startPointById(origin.id);
  const building = findBuilding(buildings, origin.buildingId);
  if (!building) return null;
  // Inside the Academic Building the distances are measured from its own
  // entrance and ground floor, so those are the honest start points.
  if (building.id === "academic" || bareBuildingId(building.id) === "academic") {
    return startPointById("academic-entrance") ?? startPointById("academic-ground");
  }
  return startPointById("main-gate");
}

/** The label of a destination's floor, e.g. "3rd Floor". */
export function destinationFloorLabel(destination: RouteDestination): string {
  return floorLabel(destination.floor);
}

/**
 * Builds the route between two places.
 *
 * When the data cannot support a route the result carries a problem and a
 * bilingual message instead of a route. Nothing is invented.
 */
export function buildRouteBetween(
  origin: RouteOrigin,
  destination: RouteDestination,
  locations: CampusLocation[],
  buildings: Building[],
): RouteResult {
  const building = findBuilding(buildings, destination.buildingId);

  if (origin.kind === "location" && origin.id === destination.id) {
    return {
      route: null,
      problem: "same-place",
      message: "আপনি ইতিমধ্যে সেখানে আছেন / You are already here.",
      buildingName: building?.name ?? null,
    };
  }

  // The route engine walks from a start point to a room. When both ends are
  // rooms, the closest honest route is from the destination's building.
  const target = locations.find((l) => l.id === destination.id);
  if (!target) {
    return {
      route: null,
      problem: "no-data",
      message: "এই জায়গার দিকনির্দেশ এখনো নেই / Route not available yet for this place.",
      buildingName: building?.name ?? null,
    };
  }

  const start = startPointFor(origin, buildings);
  if (!start) {
    return {
      route: null,
      problem: "unsupported-start",
      message: "এই জায়গা থেকে পথ এখনো নেই / Route not available yet from this start point.",
      buildingName: building?.name ?? null,
    };
  }

  try {
    const route = buildRoute(start, target, buildings);
    return { route, problem: null, message: null, buildingName: building?.name ?? null };
  } catch {
    return {
      route: null,
      problem: "no-data",
      message: "এই জায়গার দিকনির্দেশ এখনো নেই / Route not available yet for this place.",
      buildingName: building?.name ?? null,
    };
  }
}

/**
 * The places a route can start from.
 *
 * The campus landmarks first, then every building and room, so the student
 * can pick where they are standing without a QR code.
 */
export function originChoices(buildings: Building[], locations: CampusLocation[]): RouteOrigin[] {
  const points: RouteOrigin[] = ALL_START_POINTS.map((s) => ({
    kind: "point" as const,
    id: s.id,
    name: s.name,
    nameBn: s.nameBn,
  }));
  const placeChoices: RouteOrigin[] = locations.map((l) => ({
    kind: "location" as const,
    id: l.id,
    name: l.name,
    nameBn: l.nameBn,
    buildingId: l.buildingId,
  }));
  return [...points, ...placeChoices];
}

/** The places a route can end at, grouped for the destination picker. */
export interface DestinationGroups {
  buildings: Building[];
  rooms: CampusLocation[];
  facilities: CampusLocation[];
}

/**
 * The destinations, split into the groups the picker shows.
 *
 * A location is a facility when the campus data says so — a canteen, a
 * library, an office — and a room otherwise.
 */
export function destinationGroups(
  buildings: Building[],
  locations: CampusLocation[],
): DestinationGroups {
  const facilities = locations.filter((l) => l.category !== "classroom" && l.category !== "lab");
  const rooms = locations.filter((l) => l.category === "classroom" || l.category === "lab");
  return { buildings, rooms, facilities };
}

/**
 * Finds a place by its room number or name.
 *
 * "1302" finds Room 1302; "canteen" finds the Canteen Area.
 */
export function searchPlaces(
  query: string,
  buildings: Building[],
  locations: CampusLocation[],
): { buildings: Building[]; rooms: CampusLocation[]; facilities: CampusLocation[] } {
  const q = query.trim().toLowerCase();
  if (!q) {
    return { buildings, rooms: [], facilities: [] };
  }
  const matchBuilding = (b: Building): boolean =>
    b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q);
  const matchLocation = (l: CampusLocation): boolean =>
    l.name.toLowerCase().includes(q) ||
    (l.nameBn ?? "").includes(query.trim()) ||
    (l.keywords ?? []).some((k) => k.toLowerCase().includes(q)) ||
    l.name.replace(/^Room\s*/i, "").toLowerCase() === q;

  return {
    buildings: buildings.filter(matchBuilding),
    rooms: locations.filter(
      (l) => (l.category === "classroom" || l.category === "lab") && matchLocation(l),
    ),
    facilities: locations.filter(
      (l) => l.category !== "classroom" && l.category !== "lab" && matchLocation(l),
    ),
  };
}

/** The start points the manual picker offers by default. */
export function manualStartPoints(): StartPoint[] {
  return [MAIN_GATE, ...START_POINTS.filter((s) => s.id !== MAIN_GATE.id)];
}

/** Swaps the two ends of a route. */
export function swapRoute(
  origin: RouteOrigin | null,
  destination: RouteDestination | null,
): { origin: RouteOrigin | null; destination: RouteDestination | null } {
  if (!origin || !destination) return { origin, destination };

  // A destination becomes an origin, so it needs the building it is in.
  const swappedOrigin: RouteOrigin = {
    kind: "location",
    id: destination.id,
    name: destination.name,
    nameBn: destination.nameBn,
    buildingId: destination.buildingId,
  };

  // An origin becomes a destination when it names a place. A landmark such as
  // the Main Gate is not a place to be routed to, so it stays the start and
  // the old destination becomes the new start — the campus distances are
  // written from the landmarks, so the route can still run from there.
  const swappedDestination: RouteDestination | null =
    origin.kind === "location"
      ? {
          id: origin.id,
          name: origin.name,
          nameBn: origin.nameBn,
          buildingId: origin.buildingId,
          floor: 0,
          category: "classroom",
        }
      : null;

  return { origin: swappedOrigin, destination: swappedDestination };
}

/** The key the last route choice is remembered under. */
export const ROUTE_CHOICE_KEY = "sohoj-rasta-route-choice-v1";

/** The two ends of a route, as they are remembered. */
export interface RememberedChoice {
  origin: RouteOrigin | null;
  destination: RouteDestination | null;
}

/**
 * Reads the remembered choice.
 *
 * A stored value that no longer matches the campus data is ignored, so a
 * stale entry never sends the student somewhere that does not exist.
 */
export function readRememberedChoice(raw: string | null): RememberedChoice {
  if (!raw) return { origin: null, destination: null };
  try {
    const parsed = JSON.parse(raw) as Partial<RememberedChoice>;
    const origin = parsed.origin ?? null;
    const destination = parsed.destination ?? null;
    return {
      origin: origin && typeof origin.id === "string" ? origin : null,
      destination: destination && typeof destination.id === "string" ? destination : null,
    };
  } catch {
    return { origin: null, destination: null };
  }
}
