import { describe, expect, it } from "vitest";
import { buildingQrPayload, decodeQr, qrFileName, roomQrPayload } from "@/lib/qr";

describe("reading a QR code", () => {
  it("reads a building code", () => {
    expect(decodeQr("SOHOJ1|rpi|academic|building")).toEqual({
      instituteId: "rpi",
      buildingId: "academic",
      kind: "building",
    });
  });

  it("reads a room code", () => {
    expect(decodeQr("SOHOJ1|rpi|computer|room|1302")).toEqual({
      instituteId: "rpi",
      buildingId: "computer",
      kind: "room",
      room: "1302",
    });
  });

  it("reads a checkpoint id like rpi-academic", () => {
    // The printed checkpoint codes are the plain building id, so a sticker
    // that carries only "rpi-academic" has to open the same building.
    expect(decodeQr("rpi-academic")).toEqual({
      instituteId: "rpi",
      buildingId: "academic",
      kind: "building",
    });
    expect(decodeQr("rpi-computer")).toEqual({
      instituteId: "rpi",
      buildingId: "computer",
      kind: "building",
    });
  });

  it("reads a checkpoint id for another institute", () => {
    expect(decodeQr("dpi-admin")).toEqual({
      instituteId: "dpi",
      buildingId: "admin",
      kind: "building",
    });
  });

  it("reads a shared link that carries the code", () => {
    expect(decodeQr("https://sohoj-rasta.app/?qr=SOHOJ1%7Crpi%7Clibrary%7Cbuilding")).toEqual({
      instituteId: "rpi",
      buildingId: "library",
      kind: "building",
    });
  });

  it("rejects an unknown code", () => {
    expect(decodeQr("hello world")).toBeNull();
    expect(decodeQr("SOHOJ2|rpi|academic|building")).toBeNull();
    expect(decodeQr("SOHOJ1|rpi|academic|basement")).toBeNull();
  });

  it("rejects an empty code", () => {
    expect(decodeQr("")).toBeNull();
    expect(decodeQr(null)).toBeNull();
    expect(decodeQr(undefined)).toBeNull();
    expect(decodeQr("   ")).toBeNull();
  });

  it("rejects a code that is missing a part", () => {
    expect(decodeQr("SOHOJ1|rpi")).toBeNull();
    expect(decodeQr("SOHOJ1||academic|building")).toBeNull();
    expect(decodeQr("SOHOJ1|rpi||building")).toBeNull();
    // A room code with no room number is not a room.
    expect(decodeQr("SOHOJ1|rpi|computer|room")).toBeNull();
  });

  it("keeps the institute of another campus, so the app can say it is not yours", () => {
    const other = decodeQr("SOHOJ1|dpi|academic|building");
    expect(other?.instituteId).toBe("dpi");
  });

  it("makes the payloads the app prints", () => {
    expect(buildingQrPayload("rpi", "academic")).toBe("SOHOJ1|rpi|academic|building");
    expect(roomQrPayload("rpi", "computer", "1302")).toBe("SOHOJ1|rpi|computer|room|1302");
  });

  it("names the file for the code", () => {
    expect(qrFileName({ instituteId: "rpi", buildingId: "academic", kind: "building" })).toBe(
      "sohoj-rpi-academic.png",
    );
    expect(
      qrFileName({ instituteId: "rpi", buildingId: "computer", kind: "room", room: "1302" }),
    ).toBe("sohoj-rpi-room-1302.png");
  });
});
