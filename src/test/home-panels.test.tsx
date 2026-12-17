import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/**
 * The Home panel routing and the alert strip.
 *
 * The open sheet lives in the URL as a `?panel=` search param, so the phone
 * Back button closes the sheet and a panel can be shared. Only the known
 * panels are accepted.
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

import { HomeAlertStrip } from "@/components/shell/HomeAlertStrip";
import { isPanelId, PANEL_IDS, validateHomeSearch } from "@/lib/home-panels";
import { summarizeForBanner, type ClassUpdate } from "@/lib/class-updates";

describe("the ?panel= search param", () => {
  it("accepts the known panels", () => {
    expect(PANEL_IDS).toEqual([
      "journey",
      "live",
      "notices",
      "places",
      "map",
      "routine",
      "building",
      "route",
    ]);
    for (const panel of PANEL_IDS) {
      expect(validateHomeSearch({ panel })).toEqual({ panel });
    }
  });

  it("ignores an unknown value", () => {
    expect(validateHomeSearch({ panel: "admin" })).toEqual({});
    expect(validateHomeSearch({ panel: "../../etc/passwd" })).toEqual({});
    expect(validateHomeSearch({ panel: "" })).toEqual({});
  });

  it("ignores a value that is not a string", () => {
    expect(validateHomeSearch({ panel: 42 })).toEqual({});
    expect(validateHomeSearch({ panel: ["live"] })).toEqual({});
    expect(validateHomeSearch({ panel: { toString: "live" } })).toEqual({});
  });

  it("leaves the other search params alone", () => {
    expect(validateHomeSearch({ qr: "SOHOJ1|rpi|academic|building" })).toEqual({});
  });

  it("accepts the building a QR code points at", () => {
    expect(validateHomeSearch({ panel: "building", building: "academic" })).toEqual({
      panel: "building",
      building: "academic",
    });
    expect(validateHomeSearch({ panel: "building", building: "academic", room: "1302" })).toEqual({
      panel: "building",
      building: "academic",
      room: "1302",
    });
  });

  it("drops a building or room that is not a plain id", () => {
    expect(validateHomeSearch({ panel: "building", building: "../../etc/passwd" })).toEqual({
      panel: "building",
    });
    expect(validateHomeSearch({ panel: "building", building: "academic", room: "a b" })).toEqual({
      panel: "building",
      building: "academic",
    });
  });

  it("names only the known panels", () => {
    expect(isPanelId("live")).toBe(true);
    expect(isPanelId("map")).toBe(true);
    expect(isPanelId("routine")).toBe(true);
    expect(isPanelId("admin")).toBe(false);
    expect(isPanelId(undefined)).toBe(false);
  });
});

describe("the alert strip", () => {
  /** A class update with the fields the banner needs. */
  function update(overrides: Partial<ClassUpdate> = {}): ClassUpdate {
    return {
      id: "u1",
      instituteId: "rpi",
      department: "cst",
      semester: 4,
      shift: 1,
      title: "কম্পিউটার ল্যাব বন্ধ",
      body: "রক্ষণাবেক্ষণের কাজ",
      type: "class_off",
      urgent: true,
      eventDate: "2026-12-16",
      createdAt: "2026-12-16T00:00:00Z",
      ...overrides,
    } as ClassUpdate;
  }

  it("renders nothing when there is no relevant update", () => {
    const { container } = render(<HomeAlertStrip banner={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("shows a class-off update for today", () => {
    const banner = summarizeForBanner([update()], new Date("2026-12-16T06:00:00Z"));
    expect(banner).not.toBeNull();

    render(<HomeAlertStrip banner={banner} />);
    expect(screen.getByText(/আজ:/)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/updates");
  });

  it("shows an urgent update for tomorrow as well", () => {
    const banner = summarizeForBanner(
      [update({ eventDate: "2026-12-17" })],
      new Date("2026-12-16T06:00:00Z"),
    );
    expect(banner).not.toBeNull();

    render(<HomeAlertStrip banner={banner} />);
    expect(screen.getByText(/কাল:/)).toBeInTheDocument();
  });

  it("disappears once the update's date has passed", () => {
    // The update was for the 16th; on the 18th it is no longer relevant.
    const banner = summarizeForBanner(
      [update({ eventDate: "2026-12-16" })],
      new Date("2026-12-18T06:00:00Z"),
    );
    expect(banner).toBeNull();

    const { container } = render(<HomeAlertStrip banner={banner} />);
    expect(container.firstChild).toBeNull();
  });

  it("ignores an update that is neither today nor tomorrow", () => {
    const banner = summarizeForBanner(
      [update({ eventDate: "2026-12-25" })],
      new Date("2026-12-16T06:00:00Z"),
    );
    expect(banner).toBeNull();
  });
});
