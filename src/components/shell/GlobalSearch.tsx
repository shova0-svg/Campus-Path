import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  Building2,
  CornerDownLeft,
  DoorOpen,
  MapPin,
  Search,
  SearchX,
  UserRound,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePreferences } from "@/hooks/use-preferences";
import { roomCode } from "@/lib/building-details";
import { bareBuildingId, findBuilding, INSTITUTES } from "@/lib/campus-data";
import type { Building, CampusLocation } from "@/lib/campus-data";
import { isRoomCode } from "@/lib/home-panels";
import type { Notice } from "@/lib/notices";
import { loadNotices } from "@/lib/notices-store";
import type { StoredBuilding } from "@/lib/repo/buildings";
import type { StoredRoom } from "@/lib/repo/rooms";
import {
  buildingsResource,
  roomsResource,
  routinesResource,
  teachersResource,
} from "@/lib/resources";
import { mergeRoutineRooms, type ClassRoutine } from "@/lib/routine";
import { searchPlaces } from "@/lib/route-selection";
import { currentShopInstitute } from "@/lib/shop-scope";
import { searchTeachers, teacherId, type Teacher } from "@/lib/teachers";
import { cn } from "@/lib/utils";

/** How many rows of each kind are shown before the group is cut off. */
const LIMIT = 5;

type Hit =
  | { kind: "building"; key: string; id: string; name: string; hint: string }
  | { kind: "room"; key: string; name: string; hint: string; buildingId: string; code: string }
  | { kind: "facility"; key: string; name: string; hint: string; buildingId: string }
  | { kind: "teacher"; key: string; name: string; hint: string }
  | { kind: "notice"; key: string; name: string; hint: string };

interface Group {
  id: string;
  label: string;
  hits: Hit[];
  /** Every match in this group, which can be more than the rows shown. */
  total: number;
}

function hitIcon(kind: Hit["kind"]) {
  switch (kind) {
    case "building":
      return <Building2 className="size-4" aria-hidden="true" />;
    case "room":
      return <DoorOpen className="size-4" aria-hidden="true" />;
    case "facility":
      return <MapPin className="size-4" aria-hidden="true" />;
    case "teacher":
      return <UserRound className="size-4" aria-hidden="true" />;
    default:
      return <BellRing className="size-4" aria-hidden="true" />;
  }
}

/**
 * Marks the part of a row the query matched.
 *
 * Only the first occurrence is marked, and text the query matched through some
 * other field is left untouched rather than highlighted in the wrong place.
 */
function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;
  const at = text.toLowerCase().indexOf(needle.toLowerCase());
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      {/* A gold underline rather than a tinted block: the active row is already
          `primary-soft`, so a tint of the same colour would vanish on it. */}
      <mark className="rounded-sm bg-accent/25 text-inherit">
        {text.slice(at, at + needle.length)}
      </mark>
      {text.slice(at + needle.length)}
    </>
  );
}

/**
 * The search behind the top bar's field.
 *
 * Everything is searched on the device: the campus buildings and rooms, the
 * teachers and the notices already downloaded for offline use. A result opens
 * the screen that already knows how to show it — a building or a room opens
 * the building panel, a teacher opens the directory filtered to them, a
 * notice opens the notice list.
 */
export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // Read after mount, so the first render matches the server's.
  const [allBuildings, setAllBuildings] = useState<StoredBuilding[]>([]);
  const [allRooms, setAllRooms] = useState<StoredRoom[]>([]);
  const [routines, setRoutines] = useState<ClassRoutine[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);

  useEffect(() => {
    setAllBuildings(buildingsResource.get());
    setAllRooms(roomsResource.get());
    setRoutines(routinesResource.get());
    setTeachers(teachersResource.get());
    setNotices(loadNotices());
    const stop = [
      buildingsResource.subscribe(setAllBuildings),
      roomsResource.subscribe(setAllRooms),
      routinesResource.subscribe(setRoutines),
      teachersResource.subscribe(setTeachers),
    ];
    return () => stop.forEach((off) => off());
  }, []);

  // A closed dialog starts from a clean field next time.
  useEffect(() => {
    if (open) return;
    setQuery("");
    setActive(0);
  }, [open]);

  const instituteId = currentShopInstitute();
  const institute = INSTITUTES.find((i) => i.id === instituteId) ?? INSTITUTES[0];

  const buildings = useMemo<Building[]>(() => {
    const own = allBuildings.filter((b) => b.instituteId === instituteId);
    return own.length > 0 ? own : institute.buildings;
  }, [allBuildings, instituteId, institute]);

  const locations = useMemo<CampusLocation[]>(() => {
    const own = allRooms.filter((r) => r.instituteId === instituteId);
    // The rooms a routine mentions are part of the campus too, so they have
    // to be searchable even before an admin has added them to the map.
    const store = mergeRoutineRooms({ [instituteId]: [...own] }, routines);
    const merged = store[instituteId] ?? institute.locations;
    // `mergeRoutineRooms` matches rows on the room id, and the id the routine
    // catalog builds carries the institute ("routine-room-1302-rpi") while a
    // row from the database keeps its own ("rpi-routine-room-1302-rpi"). The
    // same room therefore arrives twice, once under each building id form.
    // The catalog is unshifted ahead of the stored rows, so the last entry
    // for a room is the stored one — the one an admin may have edited.
    const byRoom = new Map<string, CampusLocation>();
    for (const place of merged) {
      const key = `${bareBuildingId(place.buildingId)}:${roomCode(place.name).toLowerCase()}`;
      byRoom.set(key, place);
    }
    return [...byRoom.values()];
  }, [allRooms, instituteId, routines, institute]);

  const instituteTeachers = useMemo(
    () => teachers.filter((teacher) => (teacher.instituteId ?? "rpi") === instituteId),
    [teachers, instituteId],
  );
  const instituteNotices = useMemo(
    () => notices.filter((notice) => notice.instituteId === instituteId),
    [notices, instituteId],
  );

  const groups = useMemo<Group[]>(() => {
    const q = query.trim();
    if (!q) return [];

    // Rooms carry either form of the building id — the bare one from the
    // campus data, the institute-prefixed one from the database — so the
    // lookup has to accept both.
    const buildingName = (id: string): string => findBuilding(buildings, id)?.name ?? "";
    const places = searchPlaces(q, buildings, locations);
    const out: Group[] = [];

    if (places.buildings.length > 0) {
      out.push({
        id: "buildings",
        label: t("searchBuildings"),
        total: places.buildings.length,
        hits: places.buildings.slice(0, LIMIT).map((b) => ({
          kind: "building" as const,
          key: `building-${b.id}`,
          id: b.id,
          name: b.name,
          hint: b.look,
        })),
      });
    }
    if (places.rooms.length > 0) {
      out.push({
        id: "rooms",
        label: t("searchRooms"),
        total: places.rooms.length,
        hits: places.rooms.slice(0, LIMIT).map((room) => ({
          kind: "room" as const,
          key: `room-${room.id}`,
          name: room.name,
          hint: buildingName(room.buildingId),
          buildingId: room.buildingId,
          code: roomCode(room.name),
        })),
      });
    }
    if (places.facilities.length > 0) {
      out.push({
        id: "facilities",
        label: t("searchFacilities"),
        total: places.facilities.length,
        hits: places.facilities.slice(0, LIMIT).map((place) => ({
          kind: "facility" as const,
          key: `facility-${place.id}`,
          name: place.name,
          hint: buildingName(place.buildingId),
          buildingId: place.buildingId,
        })),
      });
    }

    const foundTeachers = searchTeachers(instituteTeachers, q);
    if (foundTeachers.length > 0) {
      out.push({
        id: "teachers",
        label: t("searchTeachers"),
        total: foundTeachers.length,
        hits: foundTeachers.slice(0, LIMIT).map((teacher) => ({
          kind: "teacher" as const,
          key: `teacher-${teacherId(teacher)}`,
          name: teacher.name,
          hint: teacher.designation,
        })),
      });
    }

    const needle = q.toLowerCase();
    const foundNotices = instituteNotices.filter((notice) =>
      notice.title.toLowerCase().includes(needle),
    );
    if (foundNotices.length > 0) {
      out.push({
        id: "notices",
        label: t("searchNotices"),
        total: foundNotices.length,
        hits: foundNotices.slice(0, LIMIT).map((notice) => ({
          kind: "notice" as const,
          key: `notice-${notice.instituteId}-${notice.id}`,
          name: notice.title,
          hint: notice.date,
        })),
      });
    }

    return out;
  }, [query, buildings, locations, instituteTeachers, instituteNotices, t]);

  const flat = useMemo(() => groups.flatMap((group) => group.hits), [groups]);
  // The result list shrinks as the query grows, so the highlighted row is
  // clamped rather than trusted.
  const activeIndex = Math.min(active, Math.max(flat.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-hit="${activeIndex}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex]);

  function openHit(hit: Hit) {
    onOpenChange(false);
    if (hit.kind === "building") {
      void navigate({ to: "/", search: { panel: "building", building: hit.id } });
      return;
    }
    if (hit.kind === "room" || hit.kind === "facility") {
      void navigate({
        to: "/",
        search: {
          panel: "building",
          building: hit.buildingId,
          // Home only accepts a plain room number in the URL, so anything
          // else opens the building without highlighting a room.
          ...(hit.kind === "room" && isRoomCode(hit.code) ? { room: hit.code } : {}),
        },
      });
      return;
    }
    if (hit.kind === "teacher") {
      void navigate({ to: "/teachers", search: { q: query.trim() } });
      return;
    }
    void navigate({ to: "/", search: { panel: "notices" } });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (flat.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % flat.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index - 1 + flat.length) % flat.length);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const hit = flat[activeIndex];
      if (hit) openHit(hit);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The shell's own close button is hidden: the field's clear control
          takes that corner, and Escape or a click outside still closes the
          dialog. Every other direct child of the content is a wrapper. */}
      <DialogContent className="top-[8%] max-h-[80vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl sm:rounded-2xl [&>button]:hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("navSearch")}</DialogTitle>
        </DialogHeader>

        <div className="relative border-b border-border focus-within:border-primary">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={t("navSearchPlaceholder")}
            aria-label={t("navSearch")}
            autoFocus
            // `sm:h-12` as well as `h-12`: the Input's own `sm:h-10` is a
            // variant, so `cn` keeps it and it would otherwise win here.
            className="h-12 rounded-none border-0 bg-transparent pl-11 pr-11 shadow-none focus-visible:outline-none sm:h-12"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActive(0);
              }}
              aria-label={t("searchClear")}
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div ref={listRef} className="shell-scroll max-h-[56vh] min-h-0 overflow-y-auto px-2 py-2">
          {query.trim() === "" ? (
            <div className="px-2 py-10 text-center">
              <Search className="mx-auto size-5 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-2 text-xs text-muted-foreground">{t("searchHint")}</p>
            </div>
          ) : flat.length === 0 ? (
            <div className="px-2 py-10 text-center">
              <SearchX className="mx-auto size-5 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-2 text-xs text-muted-foreground">{t("searchNoResults")}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActive(0);
                }}
                className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-primary-soft px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                {t("searchClear")}
              </button>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.id} className="pb-1">
                <div className="flex items-baseline justify-between gap-2 px-2.5 pb-1 pt-2">
                  <p className="text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {group.label}
                  </p>
                  <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                    {group.total}
                  </span>
                </div>
                <ul className="space-y-0.5">
                  {group.hits.map((hit) => {
                    const index = flat.indexOf(hit);
                    const isActive = index === activeIndex;
                    return (
                      <li key={hit.key}>
                        <button
                          type="button"
                          data-hit={index}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => openHit(hit)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                            isActive ? "bg-primary-soft" : "hover:bg-muted/70",
                          )}
                        >
                          <span
                            className={cn(
                              "grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
                              isActive
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {hitIcon(hit.kind)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              <Highlight text={hit.name} query={query} />
                            </span>
                            {hit.hint ? (
                              <span className="block truncate text-2xs text-muted-foreground">
                                {/* Marked too: a teacher search often matches the
                                    designation, not the name, and the mark is
                                    what explains why the row is in the list. */}
                                <Highlight text={hit.hint} query={query} />
                              </span>
                            ) : null}
                          </span>
                          <CornerDownLeft
                            className={cn(
                              "size-3.5 shrink-0 text-primary transition-opacity",
                              isActive ? "opacity-100" : "opacity-0",
                            )}
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        {/* What the keys do. Only shown where there is room for it. */}
        <div className="hidden items-center gap-4 border-t border-border bg-muted/40 px-4 py-2 text-2xs text-muted-foreground sm:flex">
          <span className="flex items-center gap-1">
            <ArrowUp className="size-3" aria-hidden="true" />
            <ArrowDown className="size-3" aria-hidden="true" />
            {t("searchNavigate")}
          </span>
          <span className="flex items-center gap-1">
            <CornerDownLeft className="size-3" aria-hidden="true" />
            {t("searchSelect")}
          </span>
          <span className="flex items-center gap-1">
            <kbd className="rounded-sm border border-border bg-card px-1 font-sans text-[10px]">
              Esc
            </kbd>
            {t("searchDismiss")}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
