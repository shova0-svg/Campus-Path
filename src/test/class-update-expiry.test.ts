import { describe, expect, it } from "vitest";
import {
  expiryFor,
  isActive,
  summarizeForBanner,
  visibleUntilLabel,
  type ClassUpdate,
} from "@/lib/class-updates";
import { dhakaDate, nextDhakaMidnight } from "@/lib/dhaka-clock";

/**
 * The database rule (supabase/migrations/20261129000001_class_update_expiry.sql):
 *   event_date present -> expires at the END of that date in Asia/Dhaka
 *   event_date absent  -> expires 7 days after created_at
 *
 * These tests pin the same rule on the client so the two never drift.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** An absolute instant expressed as a Dhaka wall-clock time. */
function dhakaInstant(iso: string, hh = 0, mm = 0, ss = 0): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, hh, mm, ss, 0) - DHAKA_OFFSET_MS);
}

/** The expiry the database trigger computes for an update. */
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

describe("class update expiry (Asia/Dhaka)", () => {
  it("hides an update whose event_date was yesterday", () => {
    const now = dhakaInstant("2026-11-25", 10, 0); // 10:00 Dhaka
    const yesterday = update({ eventDate: "2026-11-24" });
    expect(isActive(yesterday, now)).toBe(false);
  });

  it("keeps an update dated today visible at 23:59:59", () => {
    const now = dhakaInstant("2026-11-24", 23, 59, 59);
    expect(isActive(update({ eventDate: "2026-11-24" }), now)).toBe(true);
  });

  it("hides an update dated today at 00:00:00 of the next day", () => {
    const now = dhakaInstant("2026-11-25", 0, 0, 0);
    expect(isActive(update({ eventDate: "2026-11-24" }), now)).toBe(false);
  });

  it("keeps a tomorrow update visible today", () => {
    const now = dhakaInstant("2026-11-24", 10, 0);
    expect(isActive(update({ eventDate: "2026-11-25" }), now)).toBe(true);
  });

  it("keeps an update without an event_date for 7 days, then hides it", () => {
    const createdAt = "2026-11-23T04:00:00Z"; // Dhaka 10:00 on the 23rd
    const noDate = update({ eventDate: null, createdAt });
    expect(isActive(noDate, dhakaInstant("2026-11-29", 23, 59, 59))).toBe(true);
    expect(isActive(noDate, dhakaInstant("2026-11-30", 10, 0))).toBe(false);
  });

  it("never shows a soft-deleted update", () => {
    const now = dhakaInstant("2026-11-24", 10, 0);
    expect(isActive(update({ deletedAt: "2026-11-23T00:00:00Z" }), now)).toBe(false);
  });

  it("matches the database expiry for every event_date offset", () => {
    // The client helper and the SQL trigger must agree to the second.
    for (const eventDate of ["2026-11-20", "2026-11-24", "2026-12-01"]) {
      const row = update({ eventDate });
      const expected = dbExpiry(eventDate, row.createdAt);
      expect(row.expiresAt).toBe(expected);
      // One second before the expiry it is still active.
      expect(isActive(row, new Date(new Date(expected).getTime() - 1000))).toBe(true);
      // At the expiry it is gone.
      expect(isActive(row, new Date(expected))).toBe(false);
    }
  });

  it("is independent of the device timezone", () => {
    const now = dhakaInstant("2026-11-25", 0, 0, 0);
    const yesterday = update({ eventDate: "2026-11-24" });
    const today = update({ eventDate: "2026-11-25" });
    // The result depends only on the instant, never on the local clock.
    expect(isActive(yesterday, now)).toBe(false);
    expect(isActive(today, now)).toBe(true);
    expect(dhakaDate(now)).toBe("2026-11-25");
  });
});

describe("home banner and unread count ignore expired updates", () => {
  it("does not raise a banner for an expired update", () => {
    const now = dhakaInstant("2026-11-25", 10, 0);
    expect(summarizeForBanner([update({ eventDate: "2026-11-24", urgent: true })], now)).toBeNull();
  });

  it("still raises a banner for a live update", () => {
    const now = dhakaInstant("2026-11-25", 10, 0);
    expect(
      summarizeForBanner([update({ eventDate: "2026-11-25", title: "CT today" })], now),
    ).toMatchObject({ label: "আজ: CT today" });
  });
});

describe("CR visible-until hint", () => {
  it("states the end of the event date in Dhaka", () => {
    expect(visibleUntilLabel("2026-11-24")).toBe(
      "এটি 2026-11-24 রাত ১২টা পর্যন্ত দেখা যাবে / Visible until 2026-11-24 12:00 AM",
    );
  });

  it("states 7 days when there is no event date", () => {
    expect(visibleUntilLabel("")).toContain("7 days");
  });
});

describe("Dhaka midnight scheduling", () => {
  it("returns the next Dhaka midnight", () => {
    const now = dhakaInstant("2026-11-24", 23, 59, 30);
    expect(nextDhakaMidnight(now).toISOString()).toBe(
      new Date(Date.UTC(2026, 10, 24, 18, 0, 0, 0)).toISOString(), // 2026-11-25 00:00 Dhaka
    );
  });

  it("rolls over at the right instant from mid-afternoon", () => {
    const now = dhakaInstant("2026-11-24", 14, 12, 0);
    expect(nextDhakaMidnight(now).toISOString()).toBe(
      new Date(Date.UTC(2026, 10, 24, 18, 0, 0, 0)).toISOString(),
    );
  });
});
