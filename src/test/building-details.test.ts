import { describe, expect, it } from "vitest";
import { buildBuildingDetails, classesOnDay } from "@/lib/building-details";
import { DEFAULT_ROUTINES, allCampusRooms, mergeRoutineRooms } from "@/lib/routine";
import { INSTITUTES, type CampusLocation } from "@/lib/campus-data";
import type { LocationStore } from "@/lib/admin";

/**
 * The campus, with the rooms the routines mention merged in — the same way
 * the app builds its room store.
 */
const INSTITUTE = INSTITUTES[0];
const STORE: LocationStore = mergeRoutineRooms({ rpi: INSTITUTE.locations }, DEFAULT_ROUTINES);
const COMPUTER_ROOMS = STORE["rpi"] ?? [];
const BUILDINGS = INSTITUTE.buildings;

/** A Wednesday, 09:00 Dhaka time — inside the first period. */
const WEDNESDAY_0900 = new Date("2026-11-25T03:00:00Z");

describe("the building details behind a QR code", () => {
  it("groups the building's rooms by floor", () => {
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, DEFAULT_ROUTINES);

    expect(details.buildingId).toBe("computer");
    expect(details.rooms.length).toBeGreaterThan(0);
    expect(details.floorCount).toBeGreaterThan(0);

    // The floors come back lowest first, and every room sits on one of them.
    const floors = details.byFloor.map((f) => f.floor);
    expect(floors).toEqual([...floors].sort((a, b) => a - b));
    const counted = details.byFloor.reduce((n, f) => n + f.rooms.length, 0);
    expect(counted).toBe(details.rooms.length);
  });

  it("finds the building by its institute-prefixed id, as a QR code carries it", () => {
    // A QR code says "rpi-computer"; the campus data says "computer".
    const details = buildBuildingDetails(
      "rpi-computer",
      COMPUTER_ROOMS,
      BUILDINGS,
      DEFAULT_ROUTINES,
    );
    expect(details.buildingName).toBe("Computer Department Building");
    expect(details.rooms.length).toBeGreaterThan(0);
  });

  it("lists the whole week of room 1302, shift 1", () => {
    const shift1 = DEFAULT_ROUTINES.filter((r) => String(r.shift) === "1");
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, shift1);
    const room = details.rooms.find((r) => r.code === "1302");
    expect(room).toBeDefined();

    const rows = room!.classes.map(
      (c) => `${c.semester}th ${c.day} P${c.period}-${c.endPeriod} ${c.subject} ${c.teacher}`,
    );

    expect(rows).toHaveLength(8);
    expect(rows).toContain("4th Sunday P5-7 Java Programming MD. FARUQ HOSSAIN");
    expect(rows).toContain("4th Tuesday P1-3 Web Design & Development-I MD. SORIAT ULLAH");
    expect(rows).toContain(
      "4th Tuesday P4-4 Computer Peripherals & Interfacing MD. ABDULLAH-AL MAMUN",
    );
    expect(rows).toContain("4th Thursday P1-3 Web Design & Development-I MD. SORIAT ULLAH");
    expect(rows).toContain("6th Tuesday P5-7 Computer Networking MD. FARUQ HOSSAIN");
    expect(rows).toContain("6th Wednesday P1-3 Database Management System MST. RIYA KHATUN");
    expect(rows).toContain("6th Wednesday P4-4 Industrial Management SYEDA SADIKA AKHTER JAHAN");
    expect(rows).toContain("6th Wednesday P5-7 Web Development Project MD. SORIAT ULLAH");
  });

  it("carries the period time of every class", () => {
    const shift1 = DEFAULT_ROUTINES.filter((r) => String(r.shift) === "1");
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, shift1);
    const room = details.rooms.find((r) => r.code === "1302")!;
    const java = room.classes.find((c) => c.subject === "Java Programming")!;
    expect(java.time).toBe("11:00-13:15");
    const dm = room.classes.find((c) => c.subject === "Database Management System")!;
    expect(dm.time).toBe("08:00-10:15");
  });

  it("shows what is running in a room at the given Dhaka time", () => {
    const shift1 = DEFAULT_ROUTINES.filter((r) => String(r.shift) === "1");
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, shift1, {
      now: WEDNESDAY_0900,
    });
    const room = details.rooms.find((r) => r.code === "1302")!;

    // 09:00 Dhaka on a Wednesday is inside the first period.
    expect(room.now).not.toBeNull();
    expect(room.now?.subject).toBe("Database Management System");
    expect(room.now?.teacher).toBe("MST. RIYA KHATUN");
    expect(room.now?.until).toBe("10:15");
    expect(room.now?.semester).toBe(6);
  });

  it("shows nothing running outside the class hours", () => {
    const shift1 = DEFAULT_ROUTINES.filter((r) => String(r.shift) === "1");
    // 22:00 Dhaka — the campus is empty by then.
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, shift1, {
      now: new Date("2026-11-25T16:00:00Z"),
    });
    const room = details.rooms.find((r) => r.code === "1302")!;
    expect(room.now).toBeNull();
  });

  it("lists the teachers who teach in the building", () => {
    const shift1 = DEFAULT_ROUTINES.filter((r) => String(r.shift) === "1");
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, shift1);
    const names = details.teachers.map((t) => t.name);
    expect(names).toContain("MD. FARUQ HOSSAIN");
    expect(names).toContain("MST. RIYA KHATUN");
    expect(names).toContain("SYEDA SADIKA AKHTER JAHAN");

    // A teacher is listed with the rooms and subjects they teach here.
    const faruq = details.teachers.find((t) => t.name === "MD. FARUQ HOSSAIN")!;
    expect(faruq.subjects).toContain("Java Programming");
    expect(faruq.rooms.length).toBeGreaterThan(0);
  });

  it("keeps a room with no classes and says so", () => {
    const noClasses: CampusLocation[] = [
      {
        ...COMPUTER_ROOMS[0]!,
        id: "room-empty",
        name: "Room 9999",
        buildingId: "computer",
      },
    ];
    const details = buildBuildingDetails("computer", noClasses, BUILDINGS, DEFAULT_ROUTINES);
    const room = details.rooms.find((r) => r.code === "9999")!;
    expect(room).toBeDefined();
    expect(room.classes).toHaveLength(0);
    expect(room.now).toBeNull();
  });

  it("marks the room a room-level QR pointed at", () => {
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, DEFAULT_ROUTINES, {
      highlightRoomCode: "1302",
    });
    expect(details.highlightRoomId).toBe(details.rooms.find((r) => r.code === "1302")!.id);
  });

  it("filters a room's classes by day", () => {
    const shift1 = DEFAULT_ROUTINES.filter((r) => String(r.shift) === "1");
    const details = buildBuildingDetails("computer", COMPUTER_ROOMS, BUILDINGS, shift1);
    const room = details.rooms.find((r) => r.code === "1302")!;
    expect(classesOnDay(room, "Wed")).toHaveLength(3);
    expect(classesOnDay(room, "Sun")).toHaveLength(1);
    expect(classesOnDay(room, "Mon")).toHaveLength(0);
  });
});
