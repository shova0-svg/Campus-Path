import { describe, expect, it } from "vitest";
import {
  buildRouteBetween,
  destinationGroups,
  originChoices,
  readRememberedChoice,
  ROUTE_CHOICE_KEY,
  searchPlaces,
  startPointFor,
  swapRoute,
  type RouteDestination,
  type RouteOrigin,
} from "@/lib/route-selection";
import { INSTITUTES, MAIN_GATE, type CampusLocation } from "@/lib/campus-data";
import { DEFAULT_ROUTINES, mergeRoutineRooms } from "@/lib/routine";

const INSTITUTE = INSTITUTES[0];
const BUILDINGS = INSTITUTE.buildings;
const STORE = mergeRoutineRooms({ rpi: INSTITUTE.locations }, DEFAULT_ROUTINES);
const LOCATIONS = STORE["rpi"] ?? [];

const canteen = LOCATIONS.find((l) => l.category === "facility");
const room1302 = LOCATIONS.find((l) => l.name === "Room 1302")!;

function destinationOf(loc: CampusLocation): RouteDestination {
  return {
    id: loc.id,
    name: loc.name,
    nameBn: loc.nameBn,
    buildingId: loc.buildingId,
    floor: loc.floor,
    category: loc.category,
  };
}

const gateOrigin: RouteOrigin = {
  kind: "point",
  id: MAIN_GATE.id,
  name: MAIN_GATE.name,
  nameBn: MAIN_GATE.nameBn,
};

describe("choosing where you are and where you want to go", () => {
  it("offers the campus landmarks and every place as a start", () => {
    const choices = originChoices(BUILDINGS, LOCATIONS);
    expect(choices.length).toBeGreaterThan(LOCATIONS.length);
    // The landmarks come first, so the list opens with the known points.
    expect(choices[0]?.kind).toBe("point");
    expect(choices[0]?.id).toBe("main-gate");
    // Every room is offered too, so the student can stand somewhere without
    // a QR code.
    expect(choices.some((c) => c.kind === "location" && c.id === room1302.id)).toBe(true);
  });

  it("maps a room start onto the landmark the data measures from", () => {
    const academic = BUILDINGS.find((b) => b.id === "academic")!;
    const inAcademic = startPointFor(
      { kind: "location", id: "x", name: "x", buildingId: "academic" },
      BUILDINGS,
    );
    expect(inAcademic?.id).toBe("academic-entrance");

    const inCanteen = startPointFor(
      { kind: "location", id: "y", name: "y", buildingId: "canteen" },
      BUILDINGS,
    );
    expect(inCanteen?.id).toBe("main-gate");
    expect(academic.id).toBe("academic");
  });

  it("builds a route from a start point to a room", () => {
    const result = buildRouteBetween(gateOrigin, destinationOf(room1302), LOCATIONS, BUILDINGS);
    expect(result.problem).toBeNull();
    expect(result.route).not.toBeNull();
    expect(result.route!.steps.length).toBeGreaterThan(0);
    expect(result.route!.minutes).toBeGreaterThan(0);
    // The steps are the walking route: walk, enter, stairs, arrive.
    const kinds = result.route!.steps.map((s) => s.kind);
    expect(kinds).toContain("walk");
    expect(kinds).toContain("arrive");
  });

  it("says the student is already there when both ends are the same place", () => {
    const result = buildRouteBetween(
      { kind: "location", id: room1302.id, name: room1302.name, buildingId: room1302.buildingId },
      destinationOf(room1302),
      LOCATIONS,
      BUILDINGS,
    );
    expect(result.problem).toBe("same-place");
    expect(result.route).toBeNull();
    expect(result.message).toContain("already here");
    expect(result.message).toContain("ইতিমধ্যে");
  });

  it("says the route is not available yet when the place has no data", () => {
    const result = buildRouteBetween(
      gateOrigin,
      {
        id: "nowhere",
        name: "Nowhere",
        buildingId: "ghost",
        floor: 1,
        category: "classroom",
      },
      LOCATIONS,
      BUILDINGS,
    );
    expect(result.problem).toBe("no-data");
    expect(result.route).toBeNull();
    expect(result.message).toContain("not available yet");
    expect(result.message).toContain("এখনো নেই");
  });

  it("groups the destinations into buildings, rooms and facilities", () => {
    const groups = destinationGroups(BUILDINGS, LOCATIONS);
    expect(groups.buildings.length).toBe(BUILDINGS.length);
    expect(groups.rooms.length).toBeGreaterThan(0);
    // Every location is in exactly one of the two place groups.
    expect(groups.rooms.length + groups.facilities.length).toBe(LOCATIONS.length);
    // A room is never also a facility.
    const roomIds = new Set(groups.rooms.map((l) => l.id));
    expect(groups.facilities.some((l) => roomIds.has(l.id))).toBe(false);
  });

  it("finds a place by its room number", () => {
    const found = searchPlaces("1302", BUILDINGS, LOCATIONS);
    expect(found.rooms.some((l) => l.name === "Room 1302")).toBe(true);
    expect(found.buildings.length).toBe(0);
  });

  it("finds a place by its name", () => {
    const found = searchPlaces("canteen", BUILDINGS, LOCATIONS);
    expect(found.facilities.length).toBeGreaterThan(0);
    expect(found.facilities.some((l) => l.name.toLowerCase().includes("canteen"))).toBe(true);
  });

  it("finds a building by name", () => {
    const found = searchPlaces("library", BUILDINGS, LOCATIONS);
    expect(found.buildings.some((b) => b.id === "library")).toBe(true);
  });

  it("swaps the two ends of the route", () => {
    const origin: RouteOrigin = {
      kind: "location",
      id: room1302.id,
      name: room1302.name,
      buildingId: room1302.buildingId,
    };
    const swapped = swapRoute(origin, destinationOf(canteen!));
    expect(swapped.origin?.id).toBe(canteen!.id);
    expect(swapped.destination?.id).toBe(room1302.id);
  });

  it("does not swap a landmark into a destination", () => {
    // The Main Gate is not a place to be routed to, so swapping with it
    // leaves the destination empty rather than inventing one.
    const swapped = swapRoute(gateOrigin, destinationOf(canteen!));
    expect(swapped.origin?.id).toBe(canteen!.id);
    expect(swapped.destination).toBeNull();
  });

  it("remembers the last choice", () => {
    const choice = {
      origin: gateOrigin,
      destination: destinationOf(room1302),
    };
    const raw = JSON.stringify(choice);
    expect(ROUTE_CHOICE_KEY).toBe("sohoj-rasta-route-choice-v1");
    const read = readRememberedChoice(raw);
    expect(read.origin?.id).toBe("main-gate");
    expect(read.destination?.id).toBe(room1302.id);
  });

  it("ignores a broken remembered choice", () => {
    expect(readRememberedChoice(null)).toEqual({ origin: null, destination: null });
    expect(readRememberedChoice("not json")).toEqual({ origin: null, destination: null });
    expect(readRememberedChoice("{}")).toEqual({ origin: null, destination: null });
  });
});
