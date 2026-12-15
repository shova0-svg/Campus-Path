import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoutineView } from "@/components/sohoj/RoutineView";

/**
 * The Routine screen's live countdown.
 *
 * The screen is rendered with a fake clock so the "now" is controllable, and
 * the assertions check what the student actually sees.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** 2026-11-29 is a Sunday; the 4th semester has classes on it. */
function dhaka(iso: string, hh: number, mm: number, ss = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, ss, 0) - DHAKA_OFFSET_MS);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(dhaka("2026-11-29", 9, 50, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Routine screen countdown", () => {
  it("shows the running class and how long it has left", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Ends in 25 min/)).toBeTruthy();
    expect(screen.getByText(/শেষ 10:15 AM/)).toBeTruthy();
  });

  it("counts down every second while the class is running", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Ends in 25 min/)).toBeTruthy();

    // One minute later the class has 23 minutes left.
    act(() => {
      vi.setSystemTime(dhaka("2026-11-29", 9, 51, 0));
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getAllByText(/Ends in 23 min/)).toBeTruthy();
  });
  it("shows minutes and seconds under five minutes", () => {
    vi.setSystemTime(dhaka("2026-11-29", 10, 11, 28));
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Ends in 3:32/)).toBeTruthy();
  });

  it("flips to the next class by itself when the class ends", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Ends in 25 min/)).toBeTruthy();

    // 10:15:00 — the 28543 class is over and 28542 has started.
    act(() => {
      vi.setSystemTime(dhaka("2026-11-29", 10, 15, 0));
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getAllByText(/Ends in 44 min/)).toBeTruthy();
  });

  it("says the day is over after the last class", () => {
    vi.setSystemTime(dhaka("2026-11-29", 13, 15, 0));
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getByText(/আজকের ক্লাস শেষ/)).toBeTruthy();
  });

  it("shows the next class and when it starts", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Starts in 25 min/)).toBeTruthy();
  });

  it("says the first class starts in 35 minutes when the first period is free", () => {
    vi.setSystemTime(dhaka("2026-11-29", 8, 10, 0));
    render(<RoutineView initialSemester={3} initialShift={1} />);
    expect(screen.getAllByText(/Starts in 35 min/)).toBeTruthy();
    expect(screen.getAllByText(/প্রথম ক্লাস শুরু হতে/)).toBeTruthy();
  });

  it("shows no countdown on Friday", () => {
    vi.setSystemTime(dhaka("2026-12-04", 9, 0, 0));
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.queryByText(/Ends in/)).toBeNull();
    expect(screen.getByText(/No classes today/)).toBeTruthy();
  });

  it("corrects itself after the tab was hidden for minutes", () => {
    render(<RoutineView initialSemester={4} initialShift={1} />);
    expect(screen.getAllByText(/Ends in 25 min/)).toBeTruthy();

    // The tab was hidden for ten minutes; the clock jumped forward.
    act(() => {
      vi.setSystemTime(dhaka("2026-11-29", 10, 0, 0));
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getAllByText(/Ends in 14 min/)).toBeTruthy();
  });
});
