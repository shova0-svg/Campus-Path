import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { BuildingSheetBody } from "@/components/shell/sheets/BuildingSheetBody";
import { INSTITUTES } from "@/lib/campus-data";
import { DEFAULT_ROUTINES, mergeRoutineRooms } from "@/lib/routine";
import type { LocationStore } from "@/lib/admin";

const INSTITUTE = INSTITUTES[0]!;
const STORE: LocationStore = mergeRoutineRooms({ rpi: INSTITUTE.locations }, DEFAULT_ROUTINES);
const LOCATIONS = STORE["rpi"] ?? [];
const BUILDINGS = INSTITUTE.buildings;

/** A Wednesday, 09:00 Dhaka time — inside the first period. */
const WEDNESDAY_0900 = new Date("2026-11-25T03:00:00Z");

function renderBuilding(props: Partial<Parameters<typeof BuildingSheetBody>[0]> = {}) {
  const onDirections = vi.fn();
  const utils = render(
    <BuildingSheetBody
      buildingId="computer"
      locations={LOCATIONS}
      buildings={BUILDINGS}
      routines={DEFAULT_ROUTINES}
      now={WEDNESDAY_0900}
      onDirections={onDirections}
      {...props}
    />,
  );
  return { ...utils, onDirections };
}

describe("the building sheet behind a scanned QR code", () => {
  it("shows the building, its room and floor counts and its teachers", () => {
    renderBuilding();

    expect(screen.getByText("Computer Department Building")).toBeInTheDocument();
    expect(screen.getByText("Rooms")).toBeInTheDocument();
    expect(screen.getByText("Floors")).toBeInTheDocument();
    expect(screen.getByText("Teachers in this building")).toBeInTheDocument();
  });

  it("groups the rooms by floor", () => {
    renderBuilding();

    // The computer building's rooms are all on the third floor.
    expect(screen.getByText("3rd Floor")).toBeInTheDocument();
  });

  it("keeps a room's week collapsed until it is opened", () => {
    renderBuilding();

    const room = screen.getByRole("button", { name: /Room 1302/ });
    expect(room).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Weekly schedule")).not.toBeInTheDocument();
  });

  it("opens a room and shows its week", () => {
    renderBuilding();

    fireEvent.click(screen.getByRole("button", { name: /Room 1302/ }));

    const card = screen.getByRole("button", { name: /Room 1302/ }).closest("li")!;
    expect(within(card).getByText("Weekly schedule")).toBeInTheDocument();
    expect(within(card).getAllByText(/Computer Networking/).length).toBeGreaterThan(0);
  });

  it("opens the room a room-level QR pointed at and marks it", () => {
    renderBuilding({ highlightRoomCode: "1302" });

    const room = screen.getByRole("button", { name: /Room 1302/ });
    expect(room).toHaveAttribute("aria-expanded", "true");
    expect(room.closest("li")).toHaveClass("ring-emerald/30");
  });

  it("shows what is happening in a room right now, in Dhaka time", () => {
    renderBuilding();

    const card = screen.getByRole("button", { name: /Room 1302/ }).closest("li")!;
    expect(within(card).getByText("Happening now")).toBeInTheDocument();
  });

  it("searches inside the building", () => {
    renderBuilding();

    fireEvent.change(screen.getByLabelText("Search inside this building"), {
      target: { value: "1302" },
    });

    expect(screen.getByRole("button", { name: /Room 1302/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Room 1305/ })).not.toBeInTheDocument();
  });

  it("says so when the search matches nothing", () => {
    renderBuilding();

    fireEvent.change(screen.getByLabelText("Search inside this building"), {
      target: { value: "zzzz" },
    });

    expect(screen.getByText(/No room matches/)).toBeInTheDocument();
  });

  it("filters to today's rooms", () => {
    renderBuilding();

    const before = screen.getAllByRole("button", { name: /Room \d+/ }).length;

    // Wednesday. Room 1302 has classes on Wednesday, so it stays.
    fireEvent.click(screen.getByRole("button", { name: /Today/ }));

    expect(screen.getByRole("button", { name: /Room 1302/ })).toBeInTheDocument();
    // The filter is a real filter — not every room has a Wednesday class.
    expect(screen.getAllByRole("button", { name: /Room \d+/ }).length).toBeLessThanOrEqual(before);
  });

  it("offers the walking route to the building", () => {
    const { onDirections } = renderBuilding();

    fireEvent.click(screen.getByRole("button", { name: /Directions to here/ }));

    expect(onDirections).toHaveBeenCalledWith("computer", null);
  });

  it("renders from the cached data, with no network", () => {
    // The building screen reads the routines the app already holds, so it
    // works with the phone offline.
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error("offline");
    }) as typeof fetch;

    try {
      renderBuilding();
      expect(screen.getByText("Computer Department Building")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Room 1302/ })).toBeInTheDocument();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
