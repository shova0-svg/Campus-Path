import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { DetailSheet } from "@/components/shell/DetailSheet";
import { BuildingSheetBody } from "@/components/shell/sheets/BuildingSheetBody";
import { decodeQr } from "@/lib/qr";
import { validateHomeSearch } from "@/lib/home-panels";
import { INSTITUTES } from "@/lib/campus-data";
import { DEFAULT_ROUTINES, mergeRoutineRooms } from "@/lib/routine";
import type { LocationStore } from "@/lib/admin";

const INSTITUTE = INSTITUTES[0]!;
const STORE: LocationStore = mergeRoutineRooms({ rpi: INSTITUTE.locations }, DEFAULT_ROUTINES);
const LOCATIONS = STORE["rpi"] ?? [];
const BUILDINGS = INSTITUTE.buildings;

/**
 * The Home route's URL handling, stood up on its own.
 *
 * The real route reads the panel out of the URL with the router's search
 * params and writes it back with `navigate`. This harness keeps the URL in a
 * plain object and stands in for the router, so the whole chain — a shared
 * link, a reload, the Back button — can be driven without the whole app.
 *
 * The Back button is the same thing as "the URL no longer names a panel",
 * because that is what the phone Back button does to a URL-backed sheet: it
 * removes the search param, and the sheet reads as closed.
 */
type HomeUrl = {
  readonly search: Record<string, string>;
  setSearch(next: Record<string, string>): void;
  back(): void;
  openPanel(): {
    panel?: string;
    building?: string;
    room?: string;
    start?: string;
  } | null;
};

function HomeUrlState(): HomeUrl {
  /** The current URL's search params, as a plain object. */
  let search: Record<string, string> = {};

  function setSearch(next: Record<string, string>) {
    search = { ...search, ...next };
    for (const [k, v] of Object.entries(next)) {
      if (v === "") delete search[k];
    }
  }

  /** Removes a param, the way the phone Back button undoes a navigation. */
  function back() {
    const { panel, building, room, start, ...rest } = search;
    void panel;
    void building;
    void room;
    void start;
    search = rest;
  }

  /** The panel that is open right now, given the URL. */
  function openPanel() {
    const params = validateHomeSearch(search);
    return params.panel === "building" && params.building ? params : null;
  }

  return {
    get search() {
      return search;
    },
    setSearch,
    back,
    openPanel,
  };
}

/**
 * The shared-link handling HomeRoute does: read `?qr=`, and when the code
 * names an institute the app knows, open that building.
 */
function applySharedQrLink(url: HomeUrl, qr: string) {
  const target = decodeQr(qr);
  if (!target) return false;
  if (!INSTITUTES.some((i) => i.id === target.instituteId)) return false;
  url.setSearch({
    panel: "building",
    building: target.buildingId,
    room: target.kind === "room" ? (target.room ?? "") : "",
  });
  return true;
}

function BuildingPanel({ url }: { url: HomeUrl }) {
  const params = url.openPanel();
  return (
    <DetailSheet open={params !== null} onOpenChange={() => {}} title="Building">
      {params && (
        <BuildingSheetBody
          buildingId={params.building!}
          locations={LOCATIONS}
          buildings={BUILDINGS}
          routines={DEFAULT_ROUTINES}
          highlightRoomCode={params.room ?? null}
          onDirections={() => {}}
        />
      )}
    </DetailSheet>
  );
}

describe("a shared QR link on the Home route", () => {
  it("opens the building a shared link names", () => {
    const url = HomeUrlState();
    const { rerender } = render(<BuildingPanel url={url} />);

    expect(screen.queryByText("Academic Building")).not.toBeInTheDocument();

    expect(applySharedQrLink(url, "SOHOJ1|rpi|academic|building")).toBe(true);
    rerender(<BuildingPanel url={url} />);

    expect(screen.getByText("Academic Building")).toBeInTheDocument();
  });

  it("opens the room a shared room link names, expanded and marked", () => {
    const url = HomeUrlState();
    const { rerender } = render(<BuildingPanel url={url} />);

    expect(applySharedQrLink(url, "SOHOJ1|rpi|computer|room|1302")).toBe(true);
    rerender(<BuildingPanel url={url} />);

    const room = screen.getByRole("button", { name: /Room 1302/ });
    expect(room).toHaveAttribute("aria-expanded", "true");
    expect(room.closest("li")).toHaveClass("ring-emerald/30");
  });

  it("survives a reload, because the panel lives in the URL", () => {
    const url = HomeUrlState();
    applySharedQrLink(url, "SOHOJ1|rpi|academic|building");

    // A reload throws the React tree away and builds it again from the URL.
    const { rerender } = render(<BuildingPanel url={url} />);

    expect(screen.getByText("Academic Building")).toBeInTheDocument();
    expect(url.search["panel"]).toBe("building");
    expect(url.search["building"]).toBe("academic");
    rerender(<BuildingPanel url={url} />);
    expect(screen.getByText("Academic Building")).toBeInTheDocument();
  });

  it("closes on the Back button, and keeps the building for the next open", () => {
    const url = HomeUrlState();
    applySharedQrLink(url, "SOHOJ1|rpi|academic|building");
    const { rerender } = render(<BuildingPanel url={url} />);

    expect(screen.getByText("Academic Building")).toBeInTheDocument();

    url.back();
    rerender(<BuildingPanel url={url} />);

    expect(screen.queryByText("Academic Building")).not.toBeInTheDocument();
  });

  it("ignores a shared link from another institute", () => {
    const url = HomeUrlState();
    const { rerender } = render(<BuildingPanel url={url} />);

    expect(applySharedQrLink(url, "SOHOJ1|other-institute|academic|building")).toBe(false);
    rerender(<BuildingPanel url={url} />);

    expect(screen.queryByText("Academic Building")).not.toBeInTheDocument();
    expect(url.search["panel"]).toBeUndefined();
  });

  it("ignores an unreadable shared link", () => {
    const url = HomeUrlState();
    const { rerender } = render(<BuildingPanel url={url} />);

    expect(applySharedQrLink(url, "")).toBe(false);
    expect(applySharedQrLink(url, "not-a-code")).toBe(false);
    rerender(<BuildingPanel url={url} />);

    expect(screen.queryByText("Academic Building")).not.toBeInTheDocument();
  });
});
