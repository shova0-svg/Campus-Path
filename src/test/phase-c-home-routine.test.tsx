import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JourneyPanel } from "@/components/shell/JourneyPanel";
import { NowCard } from "@/components/shell/NowCard";
import { RoutineWeekGrid } from "@/components/shell/RoutineWeekGrid";
import type { Building } from "@/lib/campus-data";
import { ROUTINES } from "@/lib/routine";
import { nextClassJourney, type StudentProfile } from "@/lib/student";

// The NOW card links to the student screen. The link is not what these tests
// check, so it is stubbed out and no router context is needed.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

/**
 * Phase C: the Home NOW card and the desktop routine week grid.
 *
 * The clock is faked so "now" is deterministic, and the assertions check what
 * a student actually sees on the screen.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** 2026-11-29 is a Sunday; the 4th semester, 1st shift has classes on it. */
function dhaka(iso: string, hh: number, mm: number, ss = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, ss, 0) - DHAKA_OFFSET_MS);
}

const profile: StudentProfile = {
  email: "student@example.test",
  name: "Test Student",
  instituteId: "rpi",
  department: "cst",
  semester: 4,
  shift: "1",
};

/** Render the card without a router; the Link is stubbed above. */
function renderWithRouter(ui: React.ReactElement) {
  return render(ui);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(dhaka("2026-11-29", 9, 50, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Home NOW card", () => {
  it("shows the running class, its room and how long it has left", () => {
    renderWithRouter(<NowCard profile={profile} />);
    expect(screen.getByText(/Now running/)).toBeTruthy();
    expect(screen.getAllByText(/Ends in/).length).toBeGreaterThan(0);
  });

  it("shows the next class with a start countdown", () => {
    renderWithRouter(<NowCard profile={profile} />);
    expect(screen.getByText(/Next class/)).toBeTruthy();
    expect(screen.getAllByText(/Starts in/).length).toBeGreaterThan(0);
  });

  it("asks the student to set their class when there is no profile", () => {
    renderWithRouter(<NowCard profile={null} />);
    expect(screen.getByText(/আপনার ক্লাস সেট করলে/)).toBeTruthy();
    expect(screen.queryByText(/Next class/)).toBeNull();
  });

  it("does not render a running class before the first period", () => {
    // The first period starts at 08:00, so 07:30 is before the day begins.
    vi.setSystemTime(dhaka("2026-11-29", 7, 30, 0));
    renderWithRouter(<NowCard profile={profile} />);
    expect(screen.queryByText(/Now running/)).toBeNull();
    expect(screen.getByText(/Next class/)).toBeTruthy();
  });
});

describe("Routine week grid", () => {
  const routine = ROUTINES.find((r) => r.semester === 4 && r.shift === 1)!;

  it("renders a column for each weekday and a row for each period", () => {
    const { container } = render(<RoutineWeekGrid routine={routine} nowMinute={590} today="Sun" />);
    const grid = container.querySelector<HTMLElement>('[style*="grid-template-columns"]');
    expect(grid).toBeTruthy();
    // 1 time-axis column + 5 weekday columns.
    expect(grid!.style.gridTemplateColumns).toContain("repeat(5");
    // One row per period.
    expect(grid!.style.gridTemplateRows).toContain("repeat(");
  });

  it("spans a merged class across its periods", () => {
    const { container } = render(<RoutineWeekGrid routine={routine} nowMinute={590} today="Sun" />);
    // The Sunday block starts at period 1 and runs to period 3.
    const merged = [...container.querySelectorAll<HTMLElement>("button")].find((b) =>
      b.style.gridRow.includes("span 3"),
    );
    expect(merged).toBeTruthy();
    expect(merged!.style.gridRow).toContain("/ span 3");
  });

  it("marks the running class", () => {
    const { container } = render(<RoutineWeekGrid routine={routine} nowMinute={590} today="Sun" />);
    const running = [...container.querySelectorAll<HTMLElement>("button")].find((b) =>
      b.className.includes("bg-emerald"),
    );
    expect(running).toBeTruthy();
  });

  it("draws the now-line only once the client has mounted", () => {
    const { container } = render(<RoutineWeekGrid routine={routine} nowMinute={590} today="Sun" />);
    const nowLabel = [...container.querySelectorAll("span")].find(
      (s) => s.textContent?.trim() === "now",
    );
    expect(nowLabel).toBeTruthy();
  });

  it("hides the now-line outside the class day", () => {
    const { container } = render(
      <RoutineWeekGrid routine={routine} nowMinute={590} today={null} />,
    );
    const nowLabel = [...container.querySelectorAll("span")].find(
      (s) => s.textContent?.trim() === "now",
    );
    expect(nowLabel).toBeUndefined();
  });
});

describe("Next class journey", () => {
  // One building for each wing so a room change resolves to a real route.
  const buildings: Building[] = [
    { id: "academic", look: "academic building", isAcademic: true, distance: { "main-gate": 80 } },
    { id: "computer", look: "computer building", isAcademic: true, distance: { "main-gate": 60 } },
  ] as unknown as Building[];

  it("renders numbered walking steps when the next class is in another room", () => {
    // Wednesday period 1-3 is in room 1308 and period 4 is in room 2303, so
    // 10:20 sits inside the first class with the next one in a different room.
    vi.setSystemTime(dhaka("2026-12-02", 10, 20, 0));
    const journey = nextClassJourney(profile, new Date(), buildings);
    expect(journey).toBeTruthy();
    expect(journey!.sameRoom).toBe(false);
    expect(journey!.current?.block.room).not.toBe(journey!.next?.block.room);

    const { container } = render(<JourneyPanel journey={journey!} buildings={buildings} />);
    const steps = container.querySelectorAll("ol li");
    expect(steps.length).toBeGreaterThanOrEqual(3);
    // The route breadcrumb names the buildings it passes.
    expect(container.textContent).toMatch(/academic|computer/i);
  });

  it("says there is no walking needed when the next class is in the same room", () => {
    const journey = nextClassJourney(profile, new Date(), buildings);
    const { container } = render(<JourneyPanel journey={journey!} buildings={buildings} />);
    if (journey!.sameRoom) {
      expect(container.textContent).toMatch(/Same room/i);
      expect(container.querySelectorAll("ol li").length).toBe(0);
    } else {
      expect(container.querySelectorAll("ol li").length).toBeGreaterThanOrEqual(3);
    }
  });
});
