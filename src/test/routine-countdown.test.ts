import { describe, expect, it } from "vitest";
import {
  countdownText,
  remainingLabel,
  routineCountdown,
  endsAtLabel,
} from "@/lib/routine-countdown";
import { ROUTINE_3, ROUTINE_4, blocksForDay } from "@/lib/routine";

/**
 * The Routine countdown, checked against the real routine data with an
 * injected Asia/Dhaka clock.
 *
 * The instants are written as UTC offsets from Dhaka midnight
 * (2026-11-29 is a Sunday), so the expectation never depends on the device
 * timezone.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** An instant given as a Dhaka wall-clock time on the given Dhaka date. */
function dhaka(iso: string, hh: number, mm: number, ss = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, ss, 0) - DHAKA_OFFSET_MS);
}

const SUNDAY = "2026-11-29"; // a Sunday
const THURSDAY = "2026-12-03";

describe("CST 4th semester, Sunday", () => {
  it("runs 28543 from 08:00 to 10:15 (three merged periods are one class)", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 8, 0, 0));
    expect(state.kind).toBe("running");
    expect(state.current?.subject.code).toBe("28543");
    expect(state.current?.startMinute).toBe(8 * 60);
    expect(state.current?.endMinute).toBe(10 * 60 + 15);
  });

  it("shows 25 minutes left at 09:50", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 9, 50, 0));
    expect(state.kind).toBe("running");
    expect(state.current?.subject.code).toBe("28543");
    expect(state.endsInMs).toBe(25 * 60_000);
    expect(remainingLabel(state.endsInMs).primary).toBe("25 min");
  });

  it("flips to the 28542 class exactly at 10:15:00", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 10, 15, 0));
    expect(state.kind).toBe("running");
    expect(state.current?.subject.code).toBe("28542");
    expect(state.current?.startMinute).toBe(10 * 60 + 15);
    expect(state.current?.endMinute).toBe(11 * 60);
  });

  it("shows 40 minutes left at 10:20", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 10, 20, 0));
    expect(state.current?.subject.code).toBe("28542");
    expect(state.endsInMs).toBe(40 * 60_000);
    expect(remainingLabel(state.endsInMs).primary).toBe("40 min");
  });

  it("flips to 28541 (P5-7) exactly at 11:00", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 11, 0, 0));
    expect(state.kind).toBe("running");
    expect(state.current?.subject.code).toBe("28541");
    expect(state.current?.startMinute).toBe(11 * 60);
    expect(state.current?.endMinute).toBe(13 * 60 + 15);
  });

  it("shows the day is over at 13:15", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 13, 15, 0));
    expect(state.kind).toBe("after-last");
    expect(state.current).toBeNull();
    expect(state.next).toBeNull();
  });

  it("is still running one second before the class ends", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 10, 14, 59));
    expect(state.kind).toBe("running");
    expect(state.current?.subject.code).toBe("28543");
    expect(state.endsInMs).toBe(1000);
  });

  it("shows only seconds under one minute", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 10, 14, 30));
    expect(state.endsInMs).toBe(30_000);
    expect(remainingLabel(state.endsInMs).primary).toBe("30s");
  });

  it("shows minutes and seconds under five minutes", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 10, 11, 28));
    expect(state.endsInMs).toBe(3 * 60_000 + 32_000);
    expect(remainingLabel(state.endsInMs).primary).toBe("3:32");
  });

  it("reports the progress as elapsed over total", () => {
    const start = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 8, 0, 0));
    expect(start.progress).toBe(0);
    const half = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 9, 7, 30));
    expect(half.progress).toBeCloseTo(0.5, 3);
    const end = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 10, 14, 59));
    expect(end.progress).toBeGreaterThan(0.99);
    expect(end.progress).toBeLessThanOrEqual(1);
  });

  it("shows the end time of the running class", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 9, 50, 0));
    expect(endsAtLabel(state.current!)).toBe("শেষ 10:15 AM");
  });

  it("shows the next class and when it starts", () => {
    const state = routineCountdown(ROUTINE_4, dhaka(SUNDAY, 9, 50, 0));
    expect(state.next?.subject.code).toBe("28542");
    expect(state.startsInMs).toBe(25 * 60_000);
    expect(countdownText(state.startsInMs, "starts")).toBe("শুরু হবে ২৫ পরে / Starts in 25 min");
  });
});

describe("CST 3rd semester, Sunday (free first period)", () => {
  it("has no class in P1", () => {
    const blocks = blocksForDay(ROUTINE_3, "Sun");
    expect(blocks[0]?.startMinute).toBe(8 * 60 + 45);
  });

  it("says the first class starts in 35 minutes at 08:10", () => {
    const state = routineCountdown(ROUTINE_3, dhaka(SUNDAY, 8, 10, 0));
    expect(state.kind).toBe("before-first");
    expect(state.current).toBeNull();
    expect(state.startsInMs).toBe(35 * 60_000);
    expect(countdownText(state.startsInMs, "starts")).toBe("শুরু হবে ৩৫ পরে / Starts in 35 min");
  });

  it("says there is no class now and the next one is in 35 minutes", () => {
    const state = routineCountdown(ROUTINE_3, dhaka(SUNDAY, 8, 10, 0));
    expect(state.next?.subject.code).toBe("28531");
    expect(state.next?.startMinute).toBe(8 * 60 + 45);
  });
});

describe("CST 3rd semester, Thursday", () => {
  it("runs 26831 in P7 and ends at 13:15", () => {
    const state = routineCountdown(ROUTINE_3, dhaka(THURSDAY, 12, 30, 0));
    expect(state.kind).toBe("running");
    expect(state.current?.subject.code).toBe("26831");
    expect(state.current?.endMinute).toBe(13 * 60 + 15);
    expect(endsAtLabel(state.current!)).toBe("শেষ 1:15 PM");
  });

  it("is over at 13:15", () => {
    const state = routineCountdown(ROUTINE_3, dhaka(THURSDAY, 13, 15, 0));
    expect(state.kind).toBe("after-last");
  });
});

describe("Friday and Saturday", () => {
  it("has no countdown on Friday", () => {
    const state = routineCountdown(ROUTINE_4, dhaka("2026-12-04", 9, 0, 0));
    expect(state.kind).toBe("no-classes");
    expect(state.current).toBeNull();
    expect(state.next).toBeNull();
    expect(state.endsInMs).toBe(0);
  });

  it("has no countdown on Saturday", () => {
    const state = routineCountdown(ROUTINE_4, dhaka("2026-12-05", 9, 0, 0));
    expect(state.kind).toBe("no-classes");
  });
});

describe("remaining time formatting", () => {
  it("shows whole minutes at five minutes and above", () => {
    expect(remainingLabel(5 * 60_000).primary).toBe("5 min");
    expect(remainingLabel(59 * 60_000).primary).toBe("59 min");
  });

  it("shows minutes and seconds between one and five minutes", () => {
    expect(remainingLabel(4 * 60_000 + 32_000).primary).toBe("4:32");
    expect(remainingLabel(60_000).primary).toBe("1:00");
  });

  it("shows only seconds under a minute", () => {
    expect(remainingLabel(59_000).primary).toBe("59s");
    expect(remainingLabel(0).primary).toBe("0s");
  });

  it("never goes negative", () => {
    expect(remainingLabel(-5000).primary).toBe("0s");
  });
});
