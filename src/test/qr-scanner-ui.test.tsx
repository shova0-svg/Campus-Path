import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { QrScannerDialog } from "@/components/sohoj/QrScannerDialog";

/**
 * The scanner shows a result for a moment before it hands it over, so the
 * tests wait for the handover rather than for the "found" state.
 */
function openScanner() {
  const onDetected = vi.fn();
  const onOpenChange = vi.fn();
  const utils = render(
    <QrScannerDialog open onOpenChange={onOpenChange} onDetected={onDetected} />,
  );
  return { ...utils, onDetected, onOpenChange };
}

/** Types a code the way a student would and checks it. */
function typeCode(code: string) {
  fireEvent.click(screen.getByRole("button", { name: /Type code/ }));
  fireEvent.change(screen.getByPlaceholderText("SOHOJ1|rpi|academic|building"), {
    target: { value: code },
  });
  fireEvent.click(screen.getByRole("button", { name: /Check code/ }));
}

describe("the QR scanner", () => {
  it("hands a building code over and closes", async () => {
    const { onDetected, onOpenChange } = openScanner();

    typeCode("SOHOJ1|rpi|academic|building");

    await waitFor(() => expect(onDetected).toHaveBeenCalledTimes(1));
    expect(onDetected).toHaveBeenCalledWith({
      instituteId: "rpi",
      buildingId: "academic",
      kind: "building",
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("hands a room code over with the room", async () => {
    const { onDetected } = openScanner();

    typeCode("SOHOJ1|rpi|academic|room|1302");

    await waitFor(() => expect(onDetected).toHaveBeenCalledTimes(1));
    expect(onDetected).toHaveBeenCalledWith({
      instituteId: "rpi",
      buildingId: "academic",
      kind: "room",
      room: "1302",
    });
  });

  it("hands a checkpoint code over", async () => {
    const { onDetected } = openScanner();

    typeCode("rpi-academic");

    await waitFor(() => expect(onDetected).toHaveBeenCalledTimes(1));
    expect(onDetected).toHaveBeenCalledWith({
      instituteId: "rpi",
      buildingId: "academic",
      kind: "building",
    });
  });

  it("shows a friendly error for a code it cannot read, and does not hand it over", async () => {
    const { onDetected } = openScanner();

    typeCode("not a qr code");

    await waitFor(() =>
      expect(screen.getByText(/Admin panel-e bangar QR check koro/)).toBeInTheDocument(),
    );
    expect(onDetected).not.toHaveBeenCalled();
  });

  it("shows a friendly error for an empty code, and does not hand it over", async () => {
    const { onDetected } = openScanner();

    typeCode("");

    await waitFor(() =>
      expect(screen.getByText(/Admin panel-e bangar QR check koro/)).toBeInTheDocument(),
    );
    expect(onDetected).not.toHaveBeenCalled();
  });

  it("reads a shared link that carries the code", async () => {
    const { onDetected } = openScanner();

    typeCode("https://sohoj-rasta.app/?qr=SOHOJ1%7Crpi%7Ccomputer%7Cbuilding");

    await waitFor(() => expect(onDetected).toHaveBeenCalledTimes(1));
    expect(onDetected).toHaveBeenCalledWith({
      instituteId: "rpi",
      buildingId: "computer",
      kind: "building",
    });
  });
});
