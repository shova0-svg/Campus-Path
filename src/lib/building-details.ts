/**
 * The building details behind a scanned QR code.
 *
 * A building QR says which building it is. This module turns that into the
 * facts the building screen shows: the rooms on every floor, what is
 * happening in a room right now, and the room's whole week.
 *
 * Everything here is read from the routines the app already has. Nothing is
 * invented: a room with no classes says so instead of showing an empty
 * timetable.
 */

import {
  classesInRoom,
  dhakaNow,
  PERIOD_TIMES,
  type ClassRoutine,
  type RoutineEntry,
} from "@/lib/routine";
import {
  bareBuildingId,
  findBuilding,
  floorLabel,
  type Building,
  type CampusLocation,
} from "@/lib/campus-data";

/** One class in a room, with the day and period it runs on. */
export interface RoomClass {
  /** A stable id, so a list can be keyed without the raw routine entry. */
  id: string;
  day: string;
  period: number;
  endPeriod: number;
  /** "08:00-10:15" for the shift the class runs in. */
  time: string;
  subject: string;
  teacher: string;
  acronym: string;
  semester: number;
  shift: number;
  department: string;
}

/** What is happening in a room at a given moment. */
export interface RoomNow {
  subject: string;
  teacher: string;
  acronym: string;
  /** The period's start and end, e.g. "08:00-10:15". */
  time: string;
  /** "until 10:15" in Dhaka time. */
  until: string;
  semester: number;
}

/** A room of the building, with everything known about it. */
export interface BuildingRoom {
  id: string;
  name: string;
  nameBn?: string | undefined;
  floor: number;
  category: CampusLocation["category"];
  /** The room number without the "Room" prefix, e.g. "1302". */
  code: string;
  /** The class running in the room right now, when there is one. */
  now: RoomNow | null;
  /** The room's whole week, from every routine that mentions it. */
  classes: RoomClass[];
  /** True when the admin added the room rather than it coming from a routine. */
  custom: boolean;
}

/** The teachers who teach in the building, taken from the room timetables. */
export interface BuildingTeacher {
  name: string;
  /** The rooms in this building where the teacher teaches. */
  rooms: string[];
  /** The subjects the teacher teaches here. */
  subjects: string[];
}

/** Everything the building screen needs. */
export interface BuildingDetails {
  buildingId: string;
  buildingName: string;
  /** How the building looks, used as a landmark in directions. */
  look: string;
  isAcademic: boolean;
  rooms: BuildingRoom[];
  /** The rooms grouped by floor, lowest floor first. */
  byFloor: { floor: number; label: string; rooms: BuildingRoom[] }[];
  /** How many floors the building has. */
  floorCount: number;
  teachers: BuildingTeacher[];
  /** The room the QR code pointed at, when the code was room-level. */
  highlightRoomId: string | null;
}

/**
 * The time a period runs, from the routine entry itself when it carries one.
 *
 * The routine data knows the shift's period times, so they are read from
 * there rather than guessed.
 */
function periodTime(entry: RoutineEntry, routines: ClassRoutine[]): string {
  if (entry.time) return entry.time;
  const shift = entry.shift ?? routines[0]?.shift ?? 1;
  const table = PERIOD_TIMES[shift as keyof typeof PERIOD_TIMES];
  if (!table) return "";
  const start = table[entry.period as keyof typeof table];
  const end = table[entry.endPeriod as keyof typeof table];
  if (!start || !end) return "";
  return `${start.split("-")[0]}-${end.split("-")[1]}`;
}

/** The room number of a location, e.g. "Room 1302" becomes "1302". */
export function roomCode(name: string): string {
  return name.replace(/^Room\s*/i, "").trim();
}

/**
 * The class running in a room at a given moment.
 *
 * The day and the clock are Dhaka time. `now` is injectable so the screen
 * can be tested at any moment of the week.
 */
export function classRunningNow(classes: RoomClass[], now: Date = new Date()): RoomNow | null {
  const { day, minute } = dhakaNow(now);
  if (!day) return null;
  // The clock gives the short day ("Wed") and the routine gives the full one
  // ("Wednesday"), so both are compared on the short form.
  const today = classes.find((c) => c.day.slice(0, 3) === day);
  if (!today) return null;
  const [startText, endText] = today.time.split("-");
  if (!startText || !endText) return null;
  const toMinutes = (text: string): number => {
    const [h, m] = text.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const start = toMinutes(startText);
  const end = toMinutes(endText);
  if (minute < start || minute > end) return null;
  return {
    subject: today.subject,
    teacher: today.teacher,
    acronym: today.acronym,
    time: today.time,
    until: endText,
    semester: today.semester,
  };
}

/**
 * Everything known about one building.
 *
 * `routines` are the class routines the app has loaded. A room that no
 * routine mentions still appears, with an empty timetable — the screen says
 * so rather than hiding it.
 */
export function buildBuildingDetails(
  buildingId: string,
  locations: CampusLocation[],
  buildings: Building[],
  routines: ClassRoutine[],
  options: { highlightRoomCode?: string | null; now?: Date } = {},
): BuildingDetails {
  // A QR code carries the institute-prefixed id ("rpi-computer"), while the
  // campus data and the room list use the bare id ("computer"). The database
  // keeps the prefixed form, so both are tried.
  const bareId = bareBuildingId(buildingId);
  const building = findBuilding(buildings, buildingId);
  const buildingRooms = locations.filter(
    (l) => l.buildingId === buildingId || l.buildingId === bareId,
  );
  const now = options.now ?? new Date();

  const rooms: BuildingRoom[] = buildingRooms.map((room) => {
    const raw = classesInRoom(routines, room.name);
    const classes: RoomClass[] = raw.map((c) => ({
      id: c.id,
      day: c.day,
      period: c.period,
      endPeriod: c.endPeriod,
      time: periodTime(c, routines),
      subject: c.subject,
      teacher: c.teacher,
      acronym: c.acronym,
      semester: c.semester ?? 0,
      shift: c.shift ?? 1,
      department: routines.find((r) => r.entries.some((e) => e.id === c.id))?.department ?? "",
    }));
    // The week starts on Sunday, the way the app's routine grid does.
    const order = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    classes.sort(
      (a, b) =>
        order.indexOf(a.day.slice(0, 3)) - order.indexOf(b.day.slice(0, 3)) || a.period - b.period,
    );
    return {
      id: room.id,
      name: room.name,
      nameBn: room.nameBn,
      floor: room.floor,
      category: room.category,
      code: roomCode(room.name),
      now: classRunningNow(classes, now),
      classes,
      custom: Boolean(room.custom),
    };
  });

  rooms.sort((a, b) => a.floor - b.floor || a.code.localeCompare(b.code));

  const floorIds = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const byFloor = floorIds.map((floor) => ({
    floor,
    label: floorLabel(floor),
    rooms: rooms.filter((r) => r.floor === floor),
  }));

  // The teachers of the building, from the room timetables. Only a teacher
  // who actually teaches in this building is listed.
  const teacherMap = new Map<string, { rooms: Set<string>; subjects: Set<string> }>();
  for (const room of rooms) {
    for (const cls of room.classes) {
      const entry = teacherMap.get(cls.teacher) ?? {
        rooms: new Set<string>(),
        subjects: new Set<string>(),
      };
      entry.rooms.add(room.name);
      entry.subjects.add(cls.subject);
      teacherMap.set(cls.teacher, entry);
    }
  }
  const teachers: BuildingTeacher[] = [...teacherMap.entries()]
    .map(([name, v]) => ({
      name,
      rooms: [...v.rooms],
      subjects: [...v.subjects],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const highlightRoomCode = options.highlightRoomCode?.trim() || null;
  const highlightRoomId =
    highlightRoomCode === null
      ? null
      : (rooms.find((r) => r.code === highlightRoomCode)?.id ?? null);

  return {
    buildingId: building?.id ?? buildingId,
    buildingName: building?.name ?? "Campus Building",
    look: building?.look ?? "",
    isAcademic: building?.isAcademic ?? false,
    rooms,
    byFloor,
    floorCount: floorIds.length,
    teachers,
    highlightRoomId,
  };
}

/**
 * Whether a room's classes include the given day.
 *
 * Used by the "Today / All week" filter on the building screen.
 */
export function classesOnDay(room: BuildingRoom, day: string): RoomClass[] {
  const short = day.slice(0, 3);
  return room.classes.filter((c) => c.day.slice(0, 3) === short);
}
