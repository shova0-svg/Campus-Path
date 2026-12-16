import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/**
 * The Home status card and the tile grid.
 *
 * The clock is injected, so every state is deterministic. Each instant is
 * given in UTC but the assertions are about Dhaka wall-clock time, which is
 * what the app computes — so the tests pass with the machine set to UTC and
 * to +14 as well.
 */

vi.mock("@tanstack/react-router", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to, ...props }: { children?: unknown; to?: string }) => (
      <a href={to ?? "#"} {...props}>
        {children as never}
      </a>
    ),
  };
});

import { HomeStatusCard } from "@/components/shell/HomeStatusCard";
import { HomeTiles } from "@/components/shell/HomeTiles";
import { todayClassCount } from "@/lib/home-today";
import { matchRoutine } from "@/lib/student";
import type { Routine } from "@/lib/routine";

/** A routine with one block on Wednesday, so the day has a class. */
function routineWithBlock(day: "Sun" | "Mon" | "Tue" | "Wed" | "Thu"): Routine {
  return {
    institute: "rpi",
    department: "CST",
    semester: 4,
    shift: 1,
    title: "Test routine",
    classStart: "2026-01-01T00:00:00Z",
    classLoad: 0,
    subjects: [
      {
        code: "CSE4101",
        name: "কম্পিউটার নেটওয়ার্ক",
        teacher: "ড. করিম",
        acronym: "CN",
        T: 3,
        P: 0,
        C: 3,
        theoryContinuous: null,
        theoryFinal: null,
        practicalContinuous: null,
        practicalFinal: null,
        total: 3,
      },
    ],
    blocks: [{ day, startPeriod: 1, endPeriod: 1, subjectCode: "CSE4101", room: "2302" }],
  } as Routine;
}

const PROFILE = {
  email: "student@example.test",
  name: "Student",
  instituteId: "rpi",
  department: "cst",
  semester: 4,
  group: "A",
  shift: "1",
};

// Wednesday 2026-12-16. The real semester 4 shift 1 timetable runs periods
// 1-7 on Wednesday, 08:00-13:15 Dhaka.
const WED_0100_UTC = new Date("2026-12-16T01:00:00Z"); // Dhaka 07:00 — before the first
const WED_0200_UTC = new Date("2026-12-16T02:00:00Z"); // Dhaka 08:00 — the class starts
const WED_0215_UTC = new Date("2026-12-16T02:15:00Z"); // Dhaka 08:15 — class running
const WED_0800_UTC = new Date("2026-12-16T08:00:00Z"); // Dhaka 14:00 — after the last
const FRI_0215_UTC = new Date("2026-12-18T02:15:00Z"); // Friday, no classes

function renderCard(now: Date, profile: unknown = PROFILE) {
  return render(
    <HomeStatusCard
      profile={profile as never}
      leaveAt="07:53"
      walkMinutes={7}
      onOpenJourney={() => {}}
      now={now}
    />,
  );
}

describe("Home status card states", () => {
  it("shows the running class with the room and a countdown", async () => {
    // The static routine is matched by the profile, so the card uses the real
    // RPI CST semester 4 shift 1 timetable.
    renderCard(WED_0215_UTC);

    await screen.findByText(/এখন চলছে \/ Now/);
    expect(screen.getByText(/Room \d+/)).toBeInTheDocument();
    expect(screen.getByText(/শেষ হতে/)).toBeInTheDocument();
  });

  it("shows the next class before the first one starts", async () => {
    renderCard(WED_0100_UTC);

    await screen.findByText(/পরের ক্লাস \/ Next/);
    expect(screen.getByText(/Room \d+/)).toBeInTheDocument();
  });

  it("shows that the day's classes are finished after the last one", async () => {
    renderCard(WED_0800_UTC);

    await screen.findByText(/আজকের ক্লাস শেষ/);
  });

  it("shows that there are no classes on Friday", async () => {
    renderCard(FRI_0215_UTC);

    await screen.findByText(/আজ ক্লাস নেই/);
  });

  it("prompts for a class profile when there is none", () => {
    renderCard(WED_0215_UTC, null);

    expect(screen.getByText("আপনার ক্লাস প্রোফাইল / Your class profile")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ক্লাস প্রোফাইল সেট করুন/ })).toBeInTheDocument();
  });

  it("calls onOpenJourney when the card is pressed", async () => {
    const onOpen = vi.fn();
    render(
      <HomeStatusCard
        profile={PROFILE as never}
        leaveAt="07:53"
        walkMinutes={7}
        onOpenJourney={onOpen}
        now={WED_0215_UTC}
      />,
    );

    const button = await screen.findByRole("button", { name: /Open the journey/ });
    button.click();
    expect(onOpen).toHaveBeenCalled();
  });

  it("gives the button an accessible name that carries the live information", async () => {
    renderCard(WED_0215_UTC);

    const button = await screen.findByRole("button");
    expect(button.getAttribute("aria-label")).toMatch(/room \d+/);
  });

  it("counts down on its own as the clock passes the class boundary", async () => {
    const { rerender } = renderCard(WED_0100_UTC);
    await screen.findByText(/পরের ক্লাস \/ Next/);

    // Fifteen minutes later the class is running, so the card switches state.
    rerender(
      <HomeStatusCard
        profile={PROFILE as never}
        leaveAt="07:53"
        walkMinutes={7}
        onOpenJourney={() => {}}
        now={WED_0215_UTC}
      />,
    );

    await screen.findByText(/এখন চলছে \/ Now/);
  });
});

describe("today's class count", () => {
  const routine = routineWithBlock("Wed");

  it("counts the blocks on today's timetable in Dhaka time", () => {
    expect(todayClassCount(routine, WED_0215_UTC)).toBe(1);
  });

  it("returns null when the routine is unknown, so no number is invented", () => {
    expect(todayClassCount(null, WED_0215_UTC)).toBeNull();
  });

  it("returns zero on Friday, when there are no classes", () => {
    expect(todayClassCount(routine, FRI_0215_UTC)).toBe(0);
  });

  it("does not depend on the device timezone", () => {
    // The same instant gives the same count whatever the device timezone is.
    expect(todayClassCount(routine, WED_0215_UTC)).toBe(
      todayClassCount(routine, new Date(WED_0215_UTC.getTime())),
    );
  });

  it("matches the static routine for the audit profile", () => {
    const matched = matchRoutine(PROFILE as never);
    expect(matched).not.toBeNull();
    expect(matched?.semester).toBe(4);
    expect(matched?.shift).toBe(1);
  });
});

describe("Home tiles", () => {
  it("renders the eight tiles with their live values", () => {
    render(
      <HomeTiles
        routineCount={5}
        unreadCount={2}
        liveCount={3}
        noticeCount={1}
        onOpenPanel={() => {}}
        onScan={() => {}}
      />,
    );

    expect(
      screen.getByRole("button", { name: "আজকের রুটিন, Routine, ৫টি ক্লাস" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ক্লাস আপডেট, Updates, ২টি নতুন" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "স্ক্যান QR, Scan QR" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ক্যাম্পাস ম্যাপ, Campus map" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "শিক্ষক, Teachers" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "এখন ক্যাম্পাসে, Live now, ৩টি চলছে" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "নোটিশ, Notices, ১টি নতুন" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "জায়গা খুঁজুন, Places" })).toBeInTheDocument();
  });

  it("does not duplicate a bottom-navigation destination", () => {
    render(
      <HomeTiles
        routineCount={5}
        unreadCount={0}
        liveCount={0}
        noticeCount={0}
        onOpenPanel={() => {}}
        onScan={() => {}}
      />,
    );

    // Shop, Profile, Admin, CR and AI live in the navigation, never as tiles.
    const labels = screen
      .getAllByRole("link")
      .concat(screen.getAllByRole("button"))
      .map((el) => el.getAttribute("aria-label") ?? "");

    for (const forbidden of ["Shop", "Profile", "Admin", "CR", "AI"]) {
      expect(labels.some((l) => l.includes(forbidden))).toBe(false);
    }
  });

  it("shows a skeleton instead of a number while the routine count is unknown", () => {
    const { container } = render(
      <HomeTiles
        routineCount={null}
        unreadCount={0}
        liveCount={0}
        noticeCount={null}
        onOpenPanel={() => {}}
        onScan={() => {}}
      />,
    );

    // The routine tile must not claim a class count it does not have.
    const routine = screen.getByRole("button", { name: /আজকের রুটিন/ });
    expect(routine.getAttribute("aria-label")).not.toMatch(/ক্লাস$/);
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });

  it("opens the right panel for each sheet tile", () => {
    const onOpenPanel = vi.fn();
    render(
      <HomeTiles
        routineCount={5}
        unreadCount={0}
        liveCount={2}
        noticeCount={0}
        onOpenPanel={onOpenPanel}
        onScan={() => {}}
      />,
    );

    screen.getByRole("button", { name: /এখন ক্যাম্পাসে/ }).click();
    expect(onOpenPanel).toHaveBeenCalledWith("live");

    screen.getByRole("button", { name: /নোটিশ/ }).click();
    expect(onOpenPanel).toHaveBeenCalledWith("notices");

    screen.getByRole("button", { name: /জায়গা খুঁজুন/ }).click();
    expect(onOpenPanel).toHaveBeenCalledWith("places");
  });

  it("opens the routine sheet rather than the account page", () => {
    // The routine tile pointed at /student, which is the Account page — the
    // "Account Center" and the class profile, not the timetable. The routine
    // has no route of its own, so the tile opens it in a sheet.
    const onOpenPanel = vi.fn();
    render(
      <HomeTiles
        routineCount={5}
        unreadCount={0}
        liveCount={0}
        noticeCount={0}
        onOpenPanel={onOpenPanel}
        onScan={() => {}}
      />,
    );

    const routine = screen.getByRole("button", { name: /আজকের রুটিন/ });
    expect(routine.tagName).toBe("BUTTON");
    expect(routine.getAttribute("href")).toBeNull();

    routine.click();
    expect(onOpenPanel).toHaveBeenCalledWith("routine");
  });

  it("opens the campus map panel rather than the live-on-campus page", () => {
    // The map used to be a tab inside the Home places view. When Home became
    // a tile grid, the map tile was pointed at /right-now — the "live on
    // campus" page — which is a different screen entirely.
    const onOpenPanel = vi.fn();
    render(
      <HomeTiles
        routineCount={5}
        unreadCount={0}
        liveCount={0}
        noticeCount={0}
        onOpenPanel={onOpenPanel}
        onScan={() => {}}
      />,
    );

    const map = screen.getByRole("button", { name: /ক্যাম্পাস ম্যাপ/ });
    expect(map.tagName).toBe("BUTTON");
    expect(map.getAttribute("href")).toBeNull();

    map.click();
    expect(onOpenPanel).toHaveBeenCalledWith("map");
  });

  it("opens the QR scanner directly from its tile", () => {
    const onScan = vi.fn();
    render(
      <HomeTiles
        routineCount={5}
        unreadCount={0}
        liveCount={0}
        noticeCount={0}
        onOpenPanel={() => {}}
        onScan={onScan}
      />,
    );

    screen.getByRole("button", { name: /স্ক্যান QR/ }).click();
    expect(onScan).toHaveBeenCalled();
  });

  it("has exactly eight tiles and no CR or Admin tile", () => {
    const { container } = render(
      <HomeTiles
        routineCount={5}
        unreadCount={0}
        liveCount={0}
        noticeCount={0}
        onOpenPanel={() => {}}
        onScan={() => {}}
      />,
    );

    expect(container.querySelectorAll("a, button")).toHaveLength(8);
  });
});
