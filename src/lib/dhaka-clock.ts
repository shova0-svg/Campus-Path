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
