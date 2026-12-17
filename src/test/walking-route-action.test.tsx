import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NowCard } from "@/components/shell/NowCard";
import { JourneySheetBody } from "@/components/shell/sheets/JourneySheetBody";
import type { Building } from "@/lib/campus-data";
import { nextClassJourney, type StudentProfile } from "@/lib/student";

/**
 * The "See the walking route" action.
 *
 * It used to be a link to `/student`, which is the Account screen, so tapping
 * it left the journey and showed the profile instead of the walking route.
 * These tests pin the behaviour: the action never points at the account
 * route, and it opens the route instead.
 */

// The router is stubbed so a `Link` would render a plain anchor. Any link to
// the account route would then be visible in the DOM and caught by the tests.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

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

/** One building for each wing so a room change resolves to a real route. */
const buildings: Building[] = [
  { id: "academic", look: "academic building", isAcademic: true, distance: { "main-gate": 80 } },
  { id: "computer", look: "computer building", isAcademic: true, distance: { "main-gate": 60 } },
] as unknown as Building[];

/** Every link the screen rendered, by its href. */
function linkHrefs(): string[] {
  return [...document.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(dhaka("2026-11-29", 9, 50, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("The walking-route action", () => {
  it("never links to the account route", () => {
    render(<NowCard profile={profile} onOpenJourney={() => {}} />);
    expect(linkHrefs()).not.toContain("/student");
    expect(linkHrefs()).not.toContain("/account");
  });

  it("opens the route instead of navigating away", () => {
    const onOpenJourney = vi.fn();
    render(<NowCard profile={profile} onOpenJourney={onOpenJourney} />);

    const action = screen.getByText(/See the walking route/);
    action.click();
    expect(onOpenJourney).toHaveBeenCalledTimes(1);
    // The action is a button, not a link, so no navigation happened.
    expect(linkHrefs()).not.toContain("/student");
  });

  it("has no route action when there is no route to open", () => {
    render(<NowCard profile={profile} />);
    expect(screen.queryByText(/See the walking route/)).toBeNull();
    expect(linkHrefs()).not.toContain("/student");
  });

  it("keeps the route panel inside the journey sheet", () => {
    // Wednesday period 1-3 is in room 1308 and period 4 is in room 2303, so
    // 10:20 sits inside the first class with the next one in another room.
    vi.setSystemTime(dhaka("2026-12-02", 10, 20, 0));
    const journey = nextClassJourney(profile, new Date(), buildings);
    const { container } = render(
      <JourneySheetBody profile={profile} journey={journey} buildings={buildings} />,
    );

    // The walking route is on the screen.
    expect(container.querySelectorAll("ol li").length).toBeGreaterThanOrEqual(3);
    // And nothing links to the account route.
    expect(linkHrefs()).not.toContain("/student");
  });

  it("offers the route action inside the journey sheet", () => {
    vi.setSystemTime(dhaka("2026-12-02", 10, 20, 0));
    const journey = nextClassJourney(profile, new Date(), buildings);
    render(<JourneySheetBody profile={profile} journey={journey} buildings={buildings} />);
    expect(screen.getByText(/See the walking route/)).toBeTruthy();
  });
});
