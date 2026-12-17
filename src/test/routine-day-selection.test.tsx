import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoutineView } from "@/components/sohoj/RoutineView";
import { ROUTINES, type Day } from "@/lib/routine";
import { defaultRoutineDay, resolveRoutineDay } from "@/lib/routine-day";
import { validateHomeSearch } from "@/lib/home-panels";

/**
 * The Routine screen's day selection.
 *
 * The screen used to show today's routine no matter which day was tapped: a
 * one-second clock tick reset the selection on every tick. These tests pin the
 * behaviour that matters — the tapped day drives the list, the tick never
 * resets it, the weekend opens on the next class day, and the day survives a
 * reload through the URL.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** Builds an instant whose Dhaka wall clock is the given time. */
function dhaka(iso: string, hh: number, mm: number, ss = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, ss, 0) - DHAKA_OFFSET_MS);
}

/** 2026-11-29 is a Sunday. */
const SUNDAY = "2026-11-29";
/** 2026-12-04 is a Friday. */
const FRIDAY = "2026-12-04";
/** 2026-12-05 is a Saturday. */
const SATURDAY = "2026-12-05";

/** The routine data for a semester, straight from the source of truth. */
function routineFor(semester: number) {
  const routine = ROUTINES.find((r) => r.semester === semester && r.shift === 1);
  if (!routine) throw new Error(`no routine for semester ${semester}`);
  return routine;
}

/** The subject codes of a semester's day, in period order. */
function codesOn(semester: number, day: Day): string[] {
  return routineFor(semester)
    .blocks.filter((b) => b.day === day)
    .sort((a, b) => a.startPeriod - b.startPeriod)
    .map((b) => b.subjectCode);
}

/** The subject codes the screen currently renders, in order. */
function renderedCodes(): string[] {
  return within(dayList())
    .queryAllByText(/^\d{5}$/)
    .map((node) => node.textContent ?? "");
}

/** The room numbers the screen currently renders, in order. */
function renderedRooms(): string[] {
  return within(dayList())
    .getAllByRole("button", { name: /^\d{4}$/ })
    .map((node) => (node.textContent ?? "").trim());
}

/**
 * The phone day list.
 *
 * The screen also renders the full-week table, which carries every day's
 * codes at once, so the day list is picked out by its container.
 */
function dayList(): HTMLElement {
  const list = document.querySelector<HTMLElement>(".space-y-2.p-4.lg\\:hidden");
  if (!list) throw new Error("the day list is not rendered");
  return list;
}

/** Clicks a day tab. */
function pickDay(day: Day) {
  fireEvent.click(screen.getByRole("button", { name: day }));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(dhaka(SUNDAY, 9, 50, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Routine day selection", () => {
  it("shows today's classes on the Sunday tab", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(renderedCodes()).toEqual(codesOn(4, "Sun"));
  });

  it("shows the tapped day's classes, not today's", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(renderedCodes()).toEqual(["28543", "28542", "28541"]);

    pickDay("Thu");
    expect(renderedCodes()).toEqual(["28544", "26841", "25831", "28541", "29041"]);
  });

  it("renders the right room for each block of the tapped day", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    pickDay("Thu");
    expect(renderedRooms()).toEqual(["1302", "2303", "2303", "2303", "2303"]);
  });

  it("keeps the selected day when the clock ticks", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    pickDay("Thu");
    expect(renderedCodes()).toEqual(codesOn(4, "Thu"));

    // Five one-second ticks. The old code reset the selection on every one.
    for (let i = 0; i < 5; i++) {
      act(() => {
        vi.setSystemTime(dhaka(SUNDAY, 9, 50, i + 1));
        vi.advanceTimersByTime(1000);
      });
    }
    expect(renderedCodes()).toEqual(codesOn(4, "Thu"));
  });

  it("keeps the selected day when the clock ticks for a minute", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    pickDay("Mon");

    act(() => {
      vi.setSystemTime(dhaka(SUNDAY, 9, 51, 0));
      vi.advanceTimersByTime(1000);
    });
    expect(renderedCodes()).toEqual(codesOn(4, "Mon"));
  });

  it("shows the Now marker only on today's tab", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getByText("Now")).toBeTruthy();

    pickDay("Thu");
    expect(screen.queryByText("Now")).toBeNull();
    expect(screen.queryByText("Next")).toBeNull();
  });

  it("shows the countdown only on today's tab", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Ends in 25 min/).length).toBeGreaterThan(0);

    pickDay("Thu");
    expect(screen.queryByText(/Ends in/)).toBeNull();
    expect(screen.queryByText(/Starts in/)).toBeNull();
  });

  it("shows a free period as Free", () => {
    // The 4th semester has a gap on Sunday: P1-3 and P4 are the first blocks.
    render(<RoutineView initialSemester={3} initialShift={1} />);
    pickDay("Sun");
    // P1 is free on the 3rd semester's Sunday.
    expect(screen.getAllByText(/Free \/ কোনো ক্লাস নেই/).length).toBeGreaterThan(0);
  });

  it("opens on Sunday on a Friday and says there is no class today", () => {
    vi.setSystemTime(dhaka(FRIDAY, 9, 0, 0));
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getByText(/No classes today/)).toBeTruthy();
    expect(renderedCodes()).toEqual(codesOn(4, "Sun"));
  });

  it("opens on Sunday on a Saturday", () => {
    vi.setSystemTime(dhaka(SATURDAY, 9, 0, 0));
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(renderedCodes()).toEqual(codesOn(4, "Sun"));
  });

  it("reads the day from the URL and reports a change", () => {
    const onSelectDay = vi.fn();
    render(
      <RoutineView
        initialSemester={4}
        initialShift={1}
        selectedDay="Tue"
        onSelectDay={onSelectDay}
      />,
    );
    expect(renderedCodes()).toEqual(codesOn(4, "Tue"));

    pickDay("Wed");
    expect(onSelectDay).toHaveBeenCalledWith("Wed");
  });

  it("follows the URL when the day changes", () => {
    const { rerender } = render(
      <RoutineView initialSemester={4} initialShift={1} selectedDay="Mon" />,
    );
    expect(renderedCodes()).toEqual(codesOn(4, "Mon"));

    rerender(<RoutineView initialSemester={4} initialShift={1} selectedDay="Wed" />);
    expect(renderedCodes()).toEqual(codesOn(4, "Wed"));
  });
});

describe("Routine day selection across semesters", () => {
  it.each([1, 3, 4, 6])("shows each day's own blocks for semester %i", (semester) => {
    render(<RoutineView initialSemester={semester} initialShift={1} />);
    const days: Day[] = ["Sun", "Mon", "Tue", "Wed", "Thu"];
    for (const day of days) {
      pickDay(day);
      expect(renderedCodes()).toEqual(codesOn(semester, day));
    }
  });
});

describe("The routine day helper", () => {
  it("defaults to today's Dhaka day", () => {
    expect(defaultRoutineDay(dhaka(SUNDAY, 9, 0, 0))).toBe("Sun");
    expect(defaultRoutineDay(dhaka("2026-11-30", 9, 0, 0))).toBe("Mon");
    expect(defaultRoutineDay(dhaka("2026-12-01", 9, 0, 0))).toBe("Tue");
    expect(defaultRoutineDay(dhaka("2026-12-02", 9, 0, 0))).toBe("Wed");
    expect(defaultRoutineDay(dhaka("2026-12-03", 9, 0, 0))).toBe("Thu");
  });

  it("falls back to the next class day at the weekend", () => {
    expect(defaultRoutineDay(dhaka(FRIDAY, 9, 0, 0))).toBe("Sun");
    expect(defaultRoutineDay(dhaka(SATURDAY, 9, 0, 0))).toBe("Sun");
  });

  it("ignores an unknown day", () => {
    expect(resolveRoutineDay("Fri", dhaka(SUNDAY, 9, 0, 0))).toBe("Sun");
    expect(resolveRoutineDay("nonsense", dhaka(SUNDAY, 9, 0, 0))).toBe("Sun");
    expect(resolveRoutineDay(undefined, dhaka(SUNDAY, 9, 0, 0))).toBe("Sun");
    expect(resolveRoutineDay("Tue", dhaka(SUNDAY, 9, 0, 0))).toBe("Tue");
  });
});

describe("The home route's day search param", () => {
  it("accepts a class day", () => {
    expect(validateHomeSearch({ day: "Thu" })).toEqual({ day: "Thu" });
  });

  it("ignores an unknown day", () => {
    expect(validateHomeSearch({ day: "Fri" })).toEqual({});
    expect(validateHomeSearch({ day: "nonsense" })).toEqual({});
    expect(validateHomeSearch({ day: 42 })).toEqual({});
  });

  it("keeps the panel and the day together", () => {
    expect(validateHomeSearch({ panel: "routine", day: "Mon" })).toEqual({
      panel: "routine",
      day: "Mon",
    });
  });
});

describe("The routine day in another device timezone", () => {
  const original = process.env["TZ"];

  afterEach(() => {
    if (original === undefined) delete process.env["TZ"];
    else process.env["TZ"] = original;
  });

  it("uses the Dhaka day when the device is on UTC", () => {
    process.env["TZ"] = "UTC";
    // 2026-11-30 03:00 UTC is already Monday in Dhaka (UTC+6).
    vi.setSystemTime(new Date("2026-11-30T03:00:00Z"));
    expect(defaultRoutineDay()).toBe("Mon");
  });

  it("uses the Dhaka day when the device is on UTC+14", () => {
    process.env["TZ"] = "Pacific/Kiritimati";
    // 2026-11-29 23:00 UTC is already Monday in Dhaka (UTC+6), even though
    // the device is already on Tuesday locally.
    vi.setSystemTime(new Date("2026-11-29T23:00:00Z"));
    expect(defaultRoutineDay()).toBe("Mon");
  });

  it("keeps the tapped day in another device timezone", () => {
    process.env["TZ"] = "Pacific/Kiritimati";
    vi.setSystemTime(new Date("2026-11-29T03:00:00Z"));
    render(<RoutineView initialSemester={4} initialShift={1} />);
    pickDay("Wed");
    expect(renderedCodes()).toEqual(codesOn(4, "Wed"));
  });
});
