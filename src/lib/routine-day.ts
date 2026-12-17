/**
 * The selected routine day.
 *
 * The Routine screen shows one day at a time. The selection lives in the URL
 * (`?day=Sun`) so a reload, a Back gesture and a shared link all keep the
 * same day, and it is validated: only the five class days are accepted, so a
 * stray value never reaches the screen.
 *
 * The day a student lands on is today in Dhaka (UTC+6) — never the device
 * timezone. On Friday and Saturday there are no classes, so the screen opens
 * on the next class day (Sunday) and says so.
 */

import { DAYS, dhakaNow, type Day } from "@/lib/routine";

export type { Day } from "@/lib/routine";

const DAY_SET = new Set<string>(DAYS);

/** Whether a string names one of the five class days. */
export function isRoutineDay(value: unknown): value is Day {
  return typeof value === "string" && DAY_SET.has(value);
}

/**
 * The day the Routine screen opens on.
 *
 * Friday and Saturday are the weekend, so the next class day is Sunday.
 */
export function defaultRoutineDay(now: Date = new Date()): Day {
  return dhakaNow(now).day ?? "Sun";
}

/**
 * The day the screen should show for a given selection.
 *
 * An invalid or missing selection falls back to the default day, so a bad
 * `?day=` value is ignored rather than blanking the screen.
 */
export function resolveRoutineDay(selected: unknown, now: Date = new Date()): Day {
  return isRoutineDay(selected) ? selected : defaultRoutineDay(now);
}
