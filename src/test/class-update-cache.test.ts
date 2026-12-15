import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createResource } from "@/lib/cache";
import { expiryFor, isActive, type ClassUpdate } from "@/lib/class-updates";

/**
 * The class-updates cache must never hold an expired row, because the cache
 * survives a restart and an offline launch. Pruning happens on read and on
 * write, so an expired item cannot come back from disk.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

// jsdom in this repo has no localStorage backend; use a minimal in-memory one.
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

function dhakaInstant(iso: string, hh = 0, mm = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, 0, 0) - DHAKA_OFFSET_MS);
}

function update(patch: Partial<ClassUpdate> = {}): ClassUpdate {
  const eventDate = patch.eventDate === undefined ? "2026-11-24" : patch.eventDate;
  const createdAt = patch.createdAt ?? "2026-11-23T00:00:00Z";
  const base: ClassUpdate = {
    id: "u1",
    instituteId: "rpi",
    department: "Computer Science & Technology",
    semester: 3,
    shift: 1,
    type: "general",
    title: "Test update",
    urgent: false,
    createdBy: "cr-1",
    createdAt,
    updatedAt: createdAt,
    expiresAt: dbExpiry(eventDate, createdAt),
  };
  return { ...base, ...patch };
}

function dbExpiry(eventDate: string | null, createdAt: string): string {
  return expiryFor(eventDate, createdAt);
}

const KEY = "class-updates-v1:test:prune";

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(dhakaInstant("2026-11-25", 10, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("cache pruning of expired class updates", () => {
  it("drops expired rows when the cache is written", () => {
    const resource = createResource<ClassUpdate[]>({
      key: KEY,
      seed: () => [],
      fetcher: async () => null,
      prune: (list) => list.filter((u) => isActive(u, new Date())),
    });

    resource.set([
      update({ id: "expired", eventDate: "2026-11-24" }),
      update({ id: "live", eventDate: "2026-11-25" }),
    ]);

    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as ClassUpdate[];
    expect(stored.map((u) => u.id)).toEqual(["live"]);
  });

  it("drops expired rows when the cache is read from disk", () => {
    // A snapshot written yesterday, before the item expired.
    window.localStorage.setItem(
      KEY,
      JSON.stringify([
        update({ id: "expired", eventDate: "2026-11-24" }),
        update({ id: "live", eventDate: "2026-11-25" }),
      ]),
    );

    const resource = createResource<ClassUpdate[]>({
      key: KEY,
      seed: () => [],
      fetcher: async () => null,
      prune: (list) => list.filter((u) => isActive(u, new Date())),
    });

    expect(resource.get().map((u) => u.id)).toEqual(["live"]);
  });

  it("prunes a snapshot that expired while the app was closed", () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify([update({ id: "was-live", eventDate: "2026-11-25" })]),
    );

    // The app reopens two days later.
    vi.setSystemTime(dhakaInstant("2026-11-27", 9, 0));

    const resource = createResource<ClassUpdate[]>({
      key: KEY,
      seed: () => [],
      fetcher: async () => null,
      prune: (list) => list.filter((u) => isActive(u, new Date())),
    });

    expect(resource.get()).toEqual([]);
  });
});
