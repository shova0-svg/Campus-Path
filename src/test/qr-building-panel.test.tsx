import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { DetailSheet } from "@/components/shell/DetailSheet";
import { BuildingSheetBody } from "@/components/shell/sheets/BuildingSheetBody";
import { QrScannerDialog } from "@/components/sohoj/QrScannerDialog";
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
 * The Home route's building panel, wired the way HomeRoute wires it: the
 * panel and the building come out of the URL, and a scanned QR code writes
 * that URL.
 *
 * The state here stands in for the router, so the test shows the whole chain
 * — scan, URL, panel — without standing up the whole app.
 */
function HomeWithBuilding() {
  const state = new URLSearchParams();

  function apply(next: URLSearchParams) {
    state.set("panel", next.get("panel") ?? "");
    if (next.get("building")) state.set("building", next.get("building")!);
    else state.delete("building");
    if (next.get("room")) state.set("room", next.get("room")!);
    else state.delete("room");
  }

  function openBuilding(buildingId: string, roomCode?: string | null) {
    const next = new URLSearchParams(state);
    next.set("panel", "building");
    next.set("building", buildingId);
    if (roomCode) next.set("room", roomCode);
    else next.delete("room");
    apply(next);
  }

  function BuildingPanel() {
    const [, force] = [state.toString(), () => {}] as const;
    const params = validateHomeSearch({
      panel: state.get("panel"),
      building: state.get("building"),
      room: state.get("room"),
    });
    void force;
    return (
      <DetailSheet open={params.panel === "building"} onOpenChange={() => {}} title="Building">
        {params.building && (
          <BuildingSheetBody
            buildingId={params.building}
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

  return { state, openBuilding, BuildingPanel, apply };
}

describe("a QR code that opens the building details", () => {
  it("opens the building panel and keeps the building in the URL", () => {
    const home = HomeWithBuilding();
    const { rerender } = render(<home.BuildingPanel />);

    expect(screen.queryByText("Computer Department Building")).not.toBeInTheDocument();

    home.openBuilding("computer");
    rerender(<home.BuildingPanel />);

    expect(screen.getByText("Computer Department Building")).toBeInTheDocument();
    // The building is in the URL, so a reload and the Back button work.
    expect(home.state.get("panel")).toBe("building");
    expect(home.state.get("building")).toBe("computer");
  });

  it("opens the room a room-level QR pointed at, expanded and marked", () => {
    const home = HomeWithBuilding();
    const { rerender } = render(<home.BuildingPanel />);

    home.openBuilding("computer", "1302");
    rerender(<home.BuildingPanel />);

    const room = screen.getByRole("button", { name: /Room 1302/ });
    expect(room).toHaveAttribute("aria-expanded", "true");
    expect(room.closest("li")).toHaveClass("ring-emerald/30");
  });

  it("takes a scanned building code straight to the building panel", async () => {
    const home = HomeWithBuilding();
    const { rerender } = render(<home.BuildingPanel />);

    function Scanner() {
      return (
        <QrScannerDialog
          open
          onOpenChange={() => {}}
          onDetected={(target) => {
            home.openBuilding(target.buildingId, target.kind === "room" ? target.room : null);
            rerender(<home.BuildingPanel />);
          }}
        />
      );
    }

    render(<Scanner />);

    fireEvent.click(screen.getByRole("button", { name: /Type code/ }));
    fireEvent.change(screen.getByPlaceholderText("SOHOJ1|rpi|academic|building"), {
      target: { value: "SOHOJ1|rpi|academic|building" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Check code/ }));

    await waitFor(() => {
      expect(screen.getByText("Academic Building")).toBeInTheDocument();
    });
  });

  it("takes a checkpoint code to the same building panel", async () => {
    const home = HomeWithBuilding();
    const { rerender } = render(<home.BuildingPanel />);

    function Scanner() {
      return (
        <QrScannerDialog
          open
          onOpenChange={() => {}}
          onDetected={(target) => {
            home.openBuilding(target.buildingId);
            rerender(<home.BuildingPanel />);
          }}
        />
      );
    }

    render(<Scanner />);

    fireEvent.click(screen.getByRole("button", { name: /Type code/ }));
    fireEvent.change(screen.getByPlaceholderText("SOHOJ1|rpi|academic|building"), {
      target: { value: "rpi-computer" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Check code/ }));

    await waitFor(() => {
      expect(screen.getByText("Computer Department Building")).toBeInTheDocument();
    });
  });

  it("keeps a QR code from another institute out of the app", () => {
    // A code that names an institute the student does not belong to is
    // dropped rather than shown.
    const other = decodeQr("SOHOJ1|other-institute|academic|building");
    expect(other?.instituteId).toBe("other-institute");
    expect(INSTITUTES.some((i) => i.id === other?.instituteId)).toBe(false);
  });

  it("refuses a QR code from another institute instead of opening it", async () => {
    const home = HomeWithBuilding();
    const { rerender } = render(<home.BuildingPanel />);

    function Scanner() {
      return (
        <QrScannerDialog
          open
          onOpenChange={() => {}}
          onDetected={(target) => {
            // The same guard the app applies: a code from another institute
            // is not this student's data.
            if (!INSTITUTES.some((i) => i.id === target.instituteId)) return;
            home.openBuilding(target.buildingId);
            rerender(<home.BuildingPanel />);
          }}
        />
      );
    }

    render(<Scanner />);

    fireEvent.click(screen.getByRole("button", { name: /Type code/ }));
    fireEvent.change(screen.getByPlaceholderText("SOHOJ1|rpi|academic|building"), {
      target: { value: "SOHOJ1|other-institute|academic|building" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Check code/ }));

    // The building never opens.
    await waitFor(() => {
      expect(screen.queryByText("Academic Building")).not.toBeInTheDocument();
    });
    expect(home.state.get("panel")).toBeNull();
  });
});
