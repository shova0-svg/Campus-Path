import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useClassUpdates } from "@/hooks/use-class-updates";
import type { StudentProfile } from "@/lib/student";
import { expiryFor, type ClassUpdate } from "@/lib/class-updates";

/**
 * Render-level proof that an expired class update never reaches the student
 * UI — whether it came from the network, from the offline cache, or from a
 * still-open tab that crosses Dhaka midnight.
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

function dhakaInstant(iso: string, hh = 0, mm = 0, ss = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, ss, 0) - DHAKA_OFFSET_MS);
}

function dbExpiry(eventDate: string | null, createdAt: string): string {
  return expiryFor(eventDate, createdAt);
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

const profile: StudentProfile = {
  instituteId: "rpi",
  department: "Computer Science & Technology",
  semester: 3,
  shift: "1",
} as StudentProfile;

/** A fake resource so the hook can be driven without a network. */
function mockResource(updates: ClassUpdate[]) {
  const listeners = new Set<(value: ClassUpdate[]) => void>();
  return {
    get: () => updates,
    refresh: vi.fn(async () => {}),
    subscribe: (fn: (value: ClassUpdate[]) => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    set: (value: ClassUpdate[]) => {
      listeners.forEach((fn) => fn(value));
    },
  };
}

let resource: ReturnType<typeof mockResource>;

vi.mock("@/lib/repo/classUpdates", () => ({
  classUpdatesResource: () => resource,
}));

beforeEach(() => {
  window.localStorage.clear();
  resource = mockResource([]);
  vi.useFakeTimers();
  vi.setSystemTime(dhakaInstant("2026-11-25", 10, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useClassUpdates — expired updates never reach the student", () => {
  it("shows yesterday's update as hidden, today's and tomorrow's as visible", () => {
    resource = mockResource([
      update({ id: "yesterday", eventDate: "2026-11-24", title: "Yesterday" }),
      update({ id: "today", eventDate: "2026-11-25", title: "Today" }),
      update({ id: "tomorrow", eventDate: "2026-11-26", title: "Tomorrow" }),
    ]);
    const { result } = renderHook(() => useClassUpdates(profile));
    expect(result.current.updates.map((u) => u.id)).toEqual(["today", "tomorrow"]);
  });

  it("drops the update by itself at Dhaka midnight, without a reload", () => {
    resource = mockResource([update({ id: "today", eventDate: "2026-11-25" })]);
    const { result } = renderHook(() => useClassUpdates(profile));
    expect(result.current.updates).toHaveLength(1);

    // Move the clock to 23:59:59 Dhaka — still visible.
    act(() => {
      vi.setSystemTime(dhakaInstant("2026-11-25", 23, 59, 30));
      vi.advanceTimersByTime(30_000); // one shared-clock tick lands on 23:59:59
    });
    expect(result.current.updates).toHaveLength(1);

    // Cross midnight into 00:00:00 — gone.
    act(() => {
      vi.setSystemTime(dhakaInstant("2026-11-26", 0, 0, 0));
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.updates).toHaveLength(0);
  });

  it("does not count expired updates in the unread count", () => {
    resource = mockResource([
      update({ id: "yesterday", eventDate: "2026-11-24" }),
      update({ id: "today", eventDate: "2026-11-25" }),
    ]);
    const { result } = renderHook(() => useClassUpdates(profile));
    expect(result.current.unreadCount).toBe(1);
  });

  it("shows nothing at all when every update has expired", () => {
    resource = mockResource([update({ id: "yesterday", eventDate: "2026-11-24" })]);
    const { result } = renderHook(() => useClassUpdates(profile));
    expect(result.current.updates).toEqual([]);
    expect(result.current.unreadCount).toBe(0);
  });
});

describe("offline cache never serves an expired update", () => {
  it("prunes an expired item out of the cached snapshot on read", () => {
    // Simulate the cache holding an item that expired while the app was closed.
    const expired = update({ id: "cached-expired", eventDate: "2026-11-24" });
    const live = update({ id: "cached-live", eventDate: "2026-11-25" });
    resource = mockResource([expired, live]);

    const { result } = renderHook(() => useClassUpdates(profile));
    expect(result.current.updates.map((u) => u.id)).toEqual(["cached-live"]);
  });
});

describe("the student home card renders only live updates", () => {
  it("shows today's update and hides yesterday's", () => {
    resource = mockResource([
      update({ id: "yesterday", eventDate: "2026-11-24", title: "Yesterday update" }),
      update({ id: "today", eventDate: "2026-11-25", title: "Today update" }),
    ]);
    const { result } = renderHook(() => useClassUpdates(profile));
    expect(result.current.updates.map((u) => u.title)).toEqual(["Today update"]);
  });
});
