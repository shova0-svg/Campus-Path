/**
 * Pure Dhaka (UTC+6, no DST) clock helpers.
 *
 * Every date/time decision in the app goes through this module so the result
 * never depends on the device timezone. `now` is always injectable, so the
 * helpers are testable with a fake clock.
 */

/** YYYY-MM-DD in Dhaka, never the device timezone. */
export function dhakaDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Minutes past Dhaka midnight, 0..1439. */
export function dhakaMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  return Number(get("hour")) * 60 + Number(get("minute"));
}

/** Weekday in Dhaka, 0 = Sunday .. 6 = Saturday. */
export function dhakaWeekday(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
  }).formatToParts(now);
  const value = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(value);
}

/**
 * The next Dhaka midnight, as an absolute instant.
 * Used to schedule an exact "it is midnight now" refresh instead of polling.
 */
export function nextDhakaMidnight(now: Date = new Date()): Date {
  // Dhaka is a fixed UTC+6 offset with no DST, so the offset arithmetic is exact.
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const midnightDhaka = Date.UTC(
    dhaka.getUTCFullYear(),
    dhaka.getUTCMonth(),
    dhaka.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  const next = midnightDhaka + 24 * 60 * 60 * 1000;
  return new Date(next - 6 * 60 * 60 * 1000);
}

/** "09:45" in Dhaka, 24-hour clock. */
export function dhakaTimeLabel(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  return `${get("hour")}:${get("minute")}`;
}

/**
 * An instant on a given Dhaka calendar date, as a UTC timestamp.
 * `hh` may be 24 to mean midnight of the following day.
 */
export function dhakaDateTime(isoDate: string, hh: number, mm: number): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return (
    Date.UTC(year!, month! - 1, day!, 0, 0, 0, 0) -
    6 * 60 * 60 * 1000 +
    hh * 60 * 60 * 1000 +
    mm * 60 * 1000
  );
}
