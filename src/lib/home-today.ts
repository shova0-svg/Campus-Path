import { blocksForDay, type Day, type Routine } from "@/lib/routine";

/**
 * How many classes are on today's timetable.
 *
 * The count is computed in Dhaka time, so it never depends on the device
 * timezone. It returns null when the routine is unknown, so a tile can show a
 * skeleton rather than a made-up number.
 */
export function todayClassCount(routine: Routine | null, now: Date): number | null {
  if (!routine) return null;
  const day = dhakaDayOf(now);
  if (!day) return 0;
  return blocksForDay(routine, day).length;
}

/** One formatter for the module — see the note in `routine.ts`. */
const DHAKA_WEEKDAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Dhaka",
  weekday: "short",
});

/** The Dhaka weekday of an instant, or null on Friday and Saturday. */
export function dhakaDayOf(now: Date): Day | null {
  const parts = DHAKA_WEEKDAY.formatToParts(now);
  const raw = parts.find((p) => p.type === "weekday")?.value ?? "";
  const map: Record<string, Day> = {
    Sun: "Sun",
    Mon: "Mon",
    Tue: "Tue",
    Wed: "Wed",
    Thu: "Thu",
  };
  return map[raw] ?? null;
}
