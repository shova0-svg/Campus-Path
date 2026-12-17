import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { PlacesSheetBody } from "@/components/shell/sheets/PlacesSheetBody";
import { ROUTE_CHOICE_KEY } from "@/lib/route-selection";
import { INSTITUTES } from "@/lib/campus-data";
import { DEFAULT_ROUTINES, mergeRoutineRooms } from "@/lib/routine";
import type { LocationStore } from "@/lib/admin";

const INSTITUTE = INSTITUTES[0]!;
const STORE: LocationStore = mergeRoutineRooms({ rpi: INSTITUTE.locations }, DEFAULT_ROUTINES);
const LOCATIONS = STORE["rpi"] ?? [];
const BUILDINGS = INSTITUTE.buildings;

// jsdom in this repo has no localStorage backend; use a minimal in-memory one
// so the "the last choice is remembered" behaviour can be exercised.
const disk = new Map<string, string>();
if (!window.localStorage) {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => void disk.set(k, v),
      removeItem: (k: string) => void disk.delete(k),
      clear: () => disk.clear(),
      key: (i: number) => [...disk.keys()][i] ?? null,
      get length() {
        return disk.size;
      },
    },
  });
}

function renderPlaces(props: Partial<Parameters<typeof PlacesSheetBody>[0]> = {}) {
  const onScan = vi.fn();
  const utils = render(
    <PlacesSheetBody buildings={BUILDINGS} locations={LOCATIONS} onScan={onScan} {...props} />,
  );
  return { ...utils, onScan };
}

/** The button that shows the route. */
function showRouteButton() {
  return screen.getByRole("button", { name: /Show route/ }) as HTMLButtonElement;
}

/** The open list of places. */
function picker() {
  return screen.getByTestId("place-picker");
}

/** Picks a room by its number, from the open list. */
function pickRoom(roomNumber: string) {
  fireEvent.change(screen.getByLabelText("Search for a place"), {
    target: { value: roomNumber },
  });
  fireEvent.click(within(picker()).getByText(`Room ${roomNumber}`));
}

describe("the Places screen", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("asks both where you are and where you want to go", () => {
    renderPlaces();

    expect(screen.getByText(/Where are you now\?/)).toBeInTheDocument();
    expect(screen.getByText(/Where do you want to go\?/)).toBeInTheDocument();
    expect(screen.getByText("আপনি এখন কোথায়?")).toBeInTheDocument();
    expect(screen.getByText("কোথায় যাবেন?")).toBeInTheDocument();
  });

  it("offers both ways of setting the start: a scan and a list", () => {
    const { onScan } = renderPlaces();

    fireEvent.click(screen.getByRole("button", { name: /Scan QR/ }));
    expect(onScan).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    expect(screen.getByLabelText("Search for a place")).toBeInTheDocument();
    expect(within(picker()).getByText("Main Gate")).toBeInTheDocument();
  });

  it("cannot show a route until both ends are set", () => {
    renderPlaces();

    expect(showRouteButton()).toBeDisabled();
  });

  it("shows the route once a start and a destination are chosen", async () => {
    renderPlaces();

    // The start: the Main Gate, picked by hand.
    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    fireEvent.click(within(picker()).getByText("Main Gate"));

    // The destination: a room, searched for by number.
    fireEvent.click(screen.getByRole("button", { name: /Choose a destination/ }));
    pickRoom("1302");

    await waitFor(() => expect(showRouteButton()).toBeEnabled());
    fireEvent.click(showRouteButton());

    expect(screen.getByText(/steps/)).toBeInTheDocument();
    expect(screen.getByText(/min/)).toBeInTheDocument();
    // The step-by-step list is numbered.
    expect(screen.getByText("Walk")).toBeInTheDocument();
    expect(screen.getByText("Enter")).toBeInTheDocument();
    expect(screen.getByText("Arrive")).toBeInTheDocument();
  });

  it("says so when the student is already at the destination", async () => {
    renderPlaces();

    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    fireEvent.click(within(picker()).getByText("Main Gate"));

    fireEvent.click(screen.getByRole("button", { name: /Choose a destination/ }));
    pickRoom("1302");

    // Now point the start at the same room.
    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    pickRoom("1302");

    await waitFor(() => expect(screen.getByText(/You are already here/)).toBeInTheDocument());
    expect(showRouteButton()).toBeDisabled();
  });

  it("swaps the start and the destination", async () => {
    renderPlaces();

    // A room is a place, so it can be either end of the route.
    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    pickRoom("1302");

    fireEvent.click(screen.getByRole("button", { name: /Choose a destination/ }));
    fireEvent.change(screen.getByLabelText("Search for a place"), {
      target: { value: "canteen" },
    });
    fireEvent.click(within(picker()).getByText(/Student Canteen/));

    await waitFor(() => expect(showRouteButton()).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: /Swap/ }));

    // The two ends have traded places.
    expect(screen.getByText(/Student Canteen/)).toBeInTheDocument();
    expect(screen.getByText("Room 1302")).toBeInTheDocument();
  });

  it("will not swap a landmark away, because it is not a place", () => {
    renderPlaces();

    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    fireEvent.click(within(picker()).getByText("Main Gate"));

    fireEvent.click(screen.getByRole("button", { name: /Choose a destination/ }));
    fireEvent.change(screen.getByLabelText("Search for a place"), {
      target: { value: "1302" },
    });
    fireEvent.click(within(picker()).getByText("Room 1302"));

    // The Main Gate has nowhere to be routed to, so the swap is off.
    expect(screen.getByRole("button", { name: /Swap/ })).toBeDisabled();
  });

  it("takes a destination from a building QR code", async () => {
    renderPlaces({ destinationBuildingId: "computer" });

    await waitFor(() =>
      expect(screen.getByText("Computer Department Building")).toBeInTheDocument(),
    );
  });

  it("remembers the last choice", async () => {
    const { unmount } = renderPlaces();

    fireEvent.click(screen.getByRole("button", { name: /Pick a place/ }));
    fireEvent.click(within(picker()).getByText("Main Gate"));

    await waitFor(() => expect(window.localStorage.length).toBeGreaterThan(0));
    const stored = window.localStorage.getItem(ROUTE_CHOICE_KEY);
    expect(stored).toContain("Main Gate");

    unmount();

    // A fresh mount comes back with the remembered start.
    renderPlaces();
    await waitFor(() => expect(screen.getByText("Main Gate")).toBeInTheDocument());
  });

  it("groups the destinations by kind", () => {
    renderPlaces();

    fireEvent.click(screen.getByRole("button", { name: /Choose a destination/ }));

    expect(within(picker()).getByText("Buildings")).toBeInTheDocument();
    expect(within(picker()).getByText("Rooms")).toBeInTheDocument();
    expect(within(picker()).getByText("Facilities")).toBeInTheDocument();
  });
});
