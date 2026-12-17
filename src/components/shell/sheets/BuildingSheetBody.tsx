import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Clock3,
  DoorOpen,
  Layers3,
  MapPin,
  Navigation,
  Search,
  SearchX,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildBuildingDetails,
  classesOnDay,
  type BuildingDetails,
  type BuildingRoom,
} from "@/lib/building-details";
import { dhakaNow, type ClassRoutine } from "@/lib/routine";
import { floorLabel, type Building, type CampusLocation } from "@/lib/campus-data";
import { cn } from "@/lib/utils";

interface Props {
  buildingId: string;
  locations: CampusLocation[];
  buildings: Building[];
  routines: ClassRoutine[];
  /** The room a room-level QR code pointed at, opened and highlighted. */
  highlightRoomCode?: string | null;
  /** The day the "Today" filter uses, from the Dhaka clock. */
  now?: Date;
  onDirections: (buildingId: string, roomCode?: string | null) => void;
}

/**
 * The body of the building sheet.
 *
 * It shows what a scanned QR code points at: the building, its rooms on every
 * floor, what is happening in each room right now, and each room's whole
 * week. Everything comes from the routines the app already has — a room with
 * no classes says so rather than showing an empty timetable.
 */
export function BuildingSheetBody({
  buildingId,
  locations,
  buildings,
  routines,
  highlightRoomCode = null,
  now,
  onDirections,
}: Props) {
  const [query, setQuery] = useState("");
  const [todayOnly, setTodayOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(highlightRoomCode);

  const details = useMemo(
    () =>
      buildBuildingDetails(buildingId, locations, buildings, routines, {
        highlightRoomCode,
        ...(now ? { now } : {}),
      }),
    [buildingId, locations, buildings, routines, highlightRoomCode, now],
  );

  // The day the filter calls "today". It comes from the Dhaka clock, and it
  // is only worked out after the client has mounted, so the server and the
  // first client render stay the same.
  const [today, setToday] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    setToday(dhakaNow().day);
  }, []);

  const visibleRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Before the client has mounted there is no day to filter by, so the
    // whole week is shown. The server and the first client render match.
    const day = mounted ? today : null;
    if (!q && !(todayOnly && day)) return details.byFloor;
    return details.byFloor
      .map((floor) => ({
        ...floor,
        rooms: floor.rooms.filter((room) => {
          if (todayOnly && day) {
            const onDay = classesOnDay(room, day).length > 0;
            if (!onDay) return false;
          }
          if (!q) return true;
          return (
            room.name.toLowerCase().includes(q) ||
            room.code.toLowerCase().includes(q) ||
            (room.nameBn ?? "").toLowerCase().includes(q) ||
            room.classes.some(
              (c) => c.subject.toLowerCase().includes(q) || c.teacher.toLowerCase().includes(q),
            )
          );
        }),
      }))
      .filter((floor) => floor.rooms.length > 0);
  }, [details, query, todayOnly, today, mounted]);

  const totalRooms = details.rooms.length;
  const roomsWithClasses = details.rooms.filter((r) => r.classes.length > 0).length;

  return (
    <div className="space-y-4 pt-1">
      {/* The building itself */}
      <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="bg-hero px-5 py-5 text-primary-foreground">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald">
            <Building2 className="size-3.5" /> QR checkpoint
          </p>
          <h2 className="mt-1 text-xl font-semibold leading-tight">{details.buildingName}</h2>
          {details.look && (
            <p className="mt-1.5 text-xs text-primary-foreground/70">{details.look}</p>
          )}
        </div>
        <div className="grid grid-cols-3 divide-x divide-border text-center">
          <div className="px-2 py-3">
            <p className="text-lg font-bold text-primary">{totalRooms}</p>
            <p className="text-[10px] text-muted-foreground">Rooms</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-lg font-bold text-primary">{details.floorCount}</p>
            <p className="text-[10px] text-muted-foreground">Floors</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-lg font-bold text-emerald">{details.teachers.length}</p>
            <p className="text-[10px] text-muted-foreground">Teachers</p>
          </div>
        </div>
      </section>

      {/* Where to go from here */}
      <Button
        variant="emerald"
        size="xl"
        className="w-full"
        onClick={() => onDirections(buildingId, highlightRoomCode)}
      >
        <Navigation /> Directions to here / এখানে যাওয়ার পথ
      </Button>

      {/* Search inside the building */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search room, subject or teacher…"
          aria-label="Search inside this building"
          className="h-12 rounded-2xl border-border bg-card pl-12 text-base"
        />
      </div>

      {/* The day filter */}
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={todayOnly ? "pillActive" : "pill"}
          onClick={() => setTodayOnly((v) => !v)}
          aria-pressed={todayOnly}
        >
          Today / আজ
        </Button>
        <Button
          size="sm"
          variant={!todayOnly ? "pillActive" : "pill"}
          onClick={() => setTodayOnly(false)}
          aria-pressed={!todayOnly}
        >
          All week / সপ্তাহ
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">
          {roomsWithClasses} of {totalRooms} rooms have classes
        </span>
      </div>

      {/* The rooms, floor by floor */}
      {visibleRooms.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <SearchX className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">
            {query ? `No room matches "${query}"` : "No classes today in this building"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {query ? "Try another room number, subject or teacher." : "এই ভবনে আজ কোনো ক্লাস নেই।"}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleRooms.map((floor) => (
            <section key={floor.floor}>
              <h3 className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-primary">
                <Layers3 className="size-3.5" /> {floor.label}
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-normal text-muted-foreground">
                  {floor.rooms.length}
                </span>
              </h3>
              <ul className="space-y-2">
                {floor.rooms.map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    open={expanded === room.code}
                    highlighted={details.highlightRoomId === room.id}
                    today={today}
                    onToggle={() => setExpanded((prev) => (prev === room.code ? null : room.code))}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* The teachers of the building */}
      {details.teachers.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-primary">
            Teachers in this building
          </h3>
          <ul className="space-y-2">
            {details.teachers.map((teacher) => (
              <li
                key={teacher.name}
                className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3.5"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                  <UserRound className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{teacher.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {teacher.subjects.join(", ")}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                    {teacher.rooms.join(", ")}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** One room, with what is happening in it and its whole week. */
function RoomCard({
  room,
  open,
  highlighted,
  today,
  onToggle,
}: {
  room: BuildingRoom;
  open: boolean;
  highlighted: boolean;
  today: string | null;
  onToggle: () => void;
}) {
  const classes = today ? classesOnDay(room, today) : room.classes;
  const shown = open ? room.classes : classes;

  return (
    <li
      className={cn(
        "overflow-hidden rounded-3xl border bg-card shadow-[var(--shadow-card)]",
        highlighted ? "border-emerald ring-2 ring-emerald/30" : "border-border",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-3.5 text-left transition-colors hover:bg-muted/40"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <DoorOpen className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{room.name}</span>
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
            {floorLabel(room.floor)} · {room.code}
          </span>
        </span>
        {room.now ? (
          <span className="shrink-0 rounded-full bg-emerald-soft px-2 py-1 text-[10px] font-bold text-emerald">
            Now
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground">
            {room.classes.length} {room.classes.length === 1 ? "class" : "classes"}
          </span>
        )}
        {open ? (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {/* What is happening right now */}
      {room.now && (
        <div className="border-t border-border bg-emerald-soft/50 px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald">
            <Clock3 className="size-3" /> Happening now
          </p>
          <p className="mt-1 truncate text-xs font-semibold">{room.now.subject}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {room.now.teacher} · {room.now.semester}
            {room.now.semester === 1
              ? "st"
              : room.now.semester === 2
                ? "nd"
                : room.now.semester === 3
                  ? "rd"
                  : "th"}{" "}
            sem · until {room.now.until}
          </p>
        </div>
      )}

      {/* The week */}
      {open && (
        <div className="border-t border-border bg-muted/30 px-3.5 py-2.5">
          {shown.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              এই রুমে কোনো ক্লাস নেই / No classes are scheduled in this room.
            </p>
          ) : (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Weekly schedule
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {shown.map((c) => (
                  <li key={c.id} className="flex items-start gap-2 text-[11px]">
                    <span className="w-9 shrink-0 font-semibold text-primary">
                      {c.day.slice(0, 3)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.subject}</span>
                      <span className="block truncate text-muted-foreground">
                        P{c.period}-{c.endPeriod} · {c.time} · {c.teacher} ({c.acronym})
                      </span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {c.semester}
                        {c.semester === 1
                          ? "st"
                          : c.semester === 2
                            ? "nd"
                            : c.semester === 3
                              ? "rd"
                              : "th"}{" "}
                        sem · shift {c.shift}
                        {c.department ? ` · ${c.department}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </li>
  );
}
