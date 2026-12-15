import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bell,
  Clock3,
  DoorOpen,
  Footprints,
  MapPin,
  MoveUp,
  Sparkles,
  Timer,
} from "lucide-react";
import { useNow } from "@/hooks/use-now";
import {
  buildRoute,
  type Building,
  type CampusLocation,
  type RouteStep,
  type StartPoint,
} from "@/lib/campus-data";
import { countdownText, remainingLabel } from "@/lib/routine-countdown";
import { makeRoutineRoom } from "@/lib/routine";
import type { Journey } from "@/lib/student";
import { cn } from "@/lib/utils";

interface Props {
  journey: Journey;
  /** Campus buildings, used to work out the walking steps. */
  buildings: Building[];
  /** The start point the walking route begins from. */
  startPoint?: StartPoint;
  /** Room locations, so an admin-written direction set can be used. */
  locations?: CampusLocation[];
}

/**
 * The Next Class Journey (DESIGN.md §11.3).
 *
 * A phone gets the stacked layout: subject, room, leave-at, then the walking
 * steps. A laptop and wider get two columns — the route steps as a numbered
 * vertical timeline on the left, and a sticky summary card on the right with
 * the subject, teacher, room, leave-at and distance.
 */
export function JourneyPanel({ journey, buildings, startPoint, locations }: Props) {
  const { current, next } = journey;

  // The countdown ticks once a second so the remaining time stays live.
  const now = useNow(1000);

  // The countdown depends on the clock, so it only renders once the client has
  // mounted; the server and the first client render then match.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The walking route to the next classroom.
  const route = useMemo(() => {
    if (!next || journey.sameRoom) return null;
    const building = buildings.find((b) => b.id === buildingId(next.block.room));
    const loc =
      locations?.find((l) => l.id === `room-${next.block.room}`) ??
      makeRoutineRoom(next.block.room, journey.routine.institute);
    const start =
      startPoint ??
      ({
        id: "main-gate",
        name: "Main Gate",
        nameBn: "প্রধান ফটক",
      } as StartPoint);
    try {
      return buildRoute(start, loc, buildings);
    } catch {
      // A malformed campus record must not take the journey down.
      return building
        ? { breadcrumb: [start.name], steps: [], walkingSteps: 0, minutes: journey.walkingMinutes }
        : null;
    }
  }, [
    next,
    journey.sameRoom,
    journey.routine.institute,
    journey.walkingMinutes,
    buildings,
    locations,
    startPoint,
  ]);

  // The time left before the next class starts. It is derived from the clock
  // on every tick rather than stored, so it always counts down live.
  const countdown = useMemo(() => {
    if (!next) return null;
    if (dhakaMinutes(now) === null) return null;
    return { ms: nextStartsInMs(now, next.startMinute) };
  }, [now, next]);

  return (
    <section className="animate-rise overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
      <div className="bg-hero px-5 py-5 text-primary-foreground">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald">
          <Sparkles className="size-3.5" /> Next Class Journey
        </p>
        <p className="font-bangla mt-1 text-xs text-primary-foreground/75">
          {journey.day} · {journey.routine.title}
        </p>
      </div>

      {/* The two-column desktop layout: steps on the left, summary on the
          right. On a phone the summary comes first and the steps follow. */}
      <div className="grid gap-0 2xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* The walking steps */}
        <div className="p-5 2xl:border-r 2xl:border-border">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Walking route / হাঁটার পথ</h3>
            {route && route.steps.length > 0 && (
              <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                {route.walkingSteps} steps · {route.minutes} min
              </span>
            )}
          </div>

          {journey.sameRoom ? (
            <p className="mt-3 rounded-2xl bg-emerald-soft p-4 text-sm text-emerald">
              একই রুম — হাঁটতে হবে না / Same room, no walking needed.
            </p>
          ) : route && route.steps.length > 0 ? (
            <ol className="mt-4 space-y-0">
              {route.steps.map((step, index) => (
                <StepItem key={`${step.kind}-${index}`} step={step} index={index} />
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">এই রুমের জন্য নির্দিষ্ট দিকনির্দেশ নেই।</p>
          )}

          {route && route.breadcrumb.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
              {route.breadcrumb.map((crumb, i) => (
                <span key={`${crumb}-${i}`} className="flex items-center gap-1">
                  {i > 0 && <ArrowRight className="size-3 shrink-0" />}
                  <span className="rounded-full bg-muted px-2 py-0.5 font-medium">{crumb}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* The summary */}
        <div className="border-t border-border bg-muted/25 p-5 2xl:border-t-0">
          <div className="2xl:sticky 2xl:top-4">
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Next class
              </p>
              <p className="mt-1 truncate text-base font-semibold">
                {next ? next.subject.name : "No more classes today"}
              </p>
              {next && (
                <>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {next.subject.teacher}
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <MapPin className="size-4 shrink-0" /> Room {next.block.room}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{next.time12}</p>
                </>
              )}
            </div>

            {next && (
              <div className="mt-3 rounded-2xl border border-emerald/25 bg-emerald-soft p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald">
                  <Timer className="size-3.5" /> Leave at
                </p>
                <p className="font-display mt-1 text-3xl font-bold text-emerald">
                  {journey.leaveAt ?? "--:--"}
                </p>
                {!journey.sameRoom && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald">
                    <Footprints className="size-3.5" /> {journey.walkingMinutes} min walk
                  </p>
                )}
                {mounted && countdown && countdown.ms > 0 && (
                  <p className="mt-2 border-t border-emerald/20 pt-2 text-[11px] font-medium text-emerald">
                    {countdownText(countdown.ms, "starts")}
                  </p>
                )}
              </div>
            )}

            {current && (
              <div className="mt-3 rounded-2xl border border-border bg-card p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Clock3 className="size-3.5" /> Current class ends
                </p>
                <p className="mt-1 truncate text-sm font-semibold">{current.subject.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {current.subject.teacher} · Room {current.block.room}
                </p>
                <p className="font-display mt-1.5 text-2xl font-bold text-primary">
                  {journey.currentEndsAt ?? "--:--"}
                </p>
              </div>
            )}

            <p className="mt-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <Bell className="size-3" /> Based on your routine + campus map distances
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** One step of the walking route, as a numbered timeline entry. */
function StepItem({ step, index }: { step: RouteStep; index: number }) {
  const Icon = step.kind === "stairs" ? MoveUp : step.kind === "arrive" ? DoorOpen : Footprints;
  return (
    <li className="flex gap-3">
      <div className="flex shrink-0 flex-col items-center">
        <span className="grid size-7 place-items-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">
          {index + 1}
        </span>
        {index < 99 && <span className="w-px flex-1 bg-border" />}
      </div>
      <div className="min-w-0 pb-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
          <Icon className="size-3.5" /> {step.title}
        </p>
        <p className="font-bangla text-[11px] text-muted-foreground">{step.titleBn}</p>
        <p className="mt-0.5 text-sm leading-snug">{step.detail}</p>
      </div>
    </li>
  );
}

/** The building a routine room belongs to. */
function buildingId(room: string): string {
  const n = Number(room.replace(/[^0-9]/g, ""));
  if (!Number.isFinite(n)) return "academic";
  if (room.startsWith("4")) return "civil";
  if (room.startsWith("5")) return "electrical";
  if (room.startsWith("13")) return "computer";
  if ((n >= 2101 && n <= 2107) || (n >= 2201 && n <= 2206) || (n >= 2301 && n <= 2306)) {
    return "non-departmental";
  }
  return "academic";
}

/** Dhaka wall-clock minutes since midnight, or null when the day is unknown. */
function dhakaMinutes(now: Date): number | null {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

/**
 * Milliseconds until a given Dhaka wall-clock minute.
 *
 * The target is anchored to the current Dhaka day, so the countdown counts
 * down to the next class on today's timetable.
 */
function nextStartsInMs(now: Date, targetMinute: number): number {
  const current = dhakaMinutes(now);
  if (current === null) return 0;
  let delta = targetMinute - current;
  // The class is tomorrow rather than today.
  if (delta < -12 * 60) delta += 24 * 60;
  return Math.max(0, delta * 60_000);
}
