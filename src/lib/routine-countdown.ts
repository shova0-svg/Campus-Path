import {
  blocksForDay,
  dhakaNow,
  format12,
  type Day,
  type ResolvedBlock,
  type Routine,
} from "@/lib/routine";

/**
 * Live "class ends in ..." logic for the Routine screen.
 *
 * Everything is computed from an injected `now`, always in Asia/Dhaka, so the
 * result never depends on the device timezone. A merged block (P1-3) is ONE
 * class: it starts with its first period and ends with its last.
 */

export type RoutineStatusKind =
  "running" | "between" | "before-first" | "after-last" | "no-classes";

export interface CountdownState {
  kind: RoutineStatusKind;
  /** The class that is running right now, if any. */
  current: ResolvedBlock | null;
  /** The next class to start, if any. */
  next: ResolvedBlock | null;
  /** Milliseconds until the current class ends (0 when not running). */
  endsInMs: number;
  /** Milliseconds until the next class starts (0 when there is none). */
  startsInMs: number;
  /** Fraction of the current class already elapsed, 0..1. */
  progress: number;
}

const MS_PER_MINUTE = 60_000;

/** Dhaka minutes since midnight for a resolved block's start/end. */
function toMs(minuteOfDay: number, now: Date): number {
  // The block times are Dhaka wall-clock minutes; anchor them to today's date.
  const day = dhakaNow(now).day;
  const anchor = day ? dayAnchorMs(day, now) : dayAnchorMs("Sun", now);
  return anchor + minuteOfDay * MS_PER_MINUTE;
}

/** One formatter for the module — see the note in `routine.ts`. */
const DHAKA_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The absolute instant of 00:00 Dhaka on the given weekday.
 *
 * The routine weekday is the Dhaka weekday of `now`, so the anchor is simply
 * the start of the current Dhaka day.
 */
function dayAnchorMs(_day: Day, now: Date): number {
  const parts = DHAKA_DATE.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  return Date.UTC(year, month - 1, day, 0, 0, 0, 0) - 6 * 60 * 60 * 1000;
}

/**
 * The live state of today's routine.
 *
 * @param routine the routine being displayed
 * @param now     the injected clock
 */
export function routineCountdown(routine: Routine, now: Date = new Date()): CountdownState {
  const { day, minute } = dhakaNow(now);
  if (!day) {
    // Friday or Saturday: no classes, no countdown.
    return {
      kind: "no-classes",
      current: null,
      next: null,
      endsInMs: 0,
      startsInMs: 0,
      progress: 0,
    };
  }

  const blocks = blocksForDay(routine, day);
  if (blocks.length === 0) {
    return {
      kind: "no-classes",
      current: null,
      next: null,
      endsInMs: 0,
      startsInMs: 0,
      progress: 0,
    };
  }

  const current = blocks.find((b) => minute >= b.startMinute && minute < b.endMinute) ?? null;
  const next = blocks.find((b) => b.startMinute >= (current ? current.endMinute : minute)) ?? null;

  const nowMs = now.getTime();

  if (current) {
    const startMs = toMs(current.startMinute, now);
    const endMs = toMs(current.endMinute, now);
    const total = endMs - startMs;
    const elapsed = nowMs - startMs;
    return {
      kind: "running",
      current,
      next,
      endsInMs: Math.max(0, endMs - nowMs),
      startsInMs: next ? Math.max(0, toMs(next.startMinute, now) - nowMs) : 0,
      progress: total > 0 ? Math.min(1, Math.max(0, elapsed / total)) : 0,
    };
  }

  if (next) {
    return {
      kind: minute < blocks[0]!.startMinute ? "before-first" : "between",
      current: null,
      next,
      endsInMs: 0,
      startsInMs: Math.max(0, toMs(next.startMinute, now) - nowMs),
      progress: 0,
    };
  }

  return {
    kind: "after-last",
    current: null,
    next: null,
    endsInMs: 0,
    startsInMs: 0,
    progress: 0,
  };
}

/* ---------------- Formatting ---------------- */

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

/** Bangla digits, matching the rest of the app's bilingual style. */
export function bnNumber(value: number | string): string {
  return String(value)
    .split("")
    .map((d) => BN_DIGITS[Number(d)] ?? d)
    .join("");
}

/**
 * "23 min" / "4:32" / "45s" — the compact remaining-time label.
 *
 * Under 5 minutes the seconds are shown, under 1 minute only seconds.
 */
export function remainingLabel(ms: number): { primary: string; seconds: number } {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  if (totalSeconds < 60) {
    return { primary: `${totalSeconds}s`, seconds: totalSeconds };
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 5) {
    return { primary: `${minutes}:${String(seconds).padStart(2, "0")}`, seconds: totalSeconds };
  }
  return { primary: `${minutes} min`, seconds: totalSeconds };
}

/** The bilingual "Ends in" / "Starts in" line for a countdown. */
export function countdownText(ms: number, kind: "ends" | "starts"): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  // The Bangla half carries the numbers only; the unit is spelled out.
  const bnNumberPart =
    totalSeconds < 60
      ? bnNumber(totalSeconds)
      : totalSeconds < 5 * 60
        ? `${bnNumber(Math.floor(totalSeconds / 60))}:${bnNumber(totalSeconds % 60)}`
        : bnNumber(Math.floor(totalSeconds / 60));
  const { primary } = remainingLabel(ms);
  if (kind === "ends") {
    return `ক্লাস শেষ হতে ${bnNumberPart} বাকি / Ends in ${primary}`;
  }
  return `শুরু হবে ${bnNumberPart} পরে / Starts in ${primary}`;
}

/** The end time of a class, e.g. "শেষ 10:15 AM". */
export function endsAtLabel(block: ResolvedBlock): string {
  return `শেষ ${format12(block.endMinute)}`;
}
