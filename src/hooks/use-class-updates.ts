import { safeGet, safeSet } from "@/lib/storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  classKeyOf,
  isActive,
  sortUpdates,
  type ClassKey,
  type ClassUpdate,
} from "@/lib/class-updates";
import { classUpdatesResource } from "@/lib/repo/classUpdates";
import { useNow } from "@/hooks/use-now";
import { parseShift, type StudentProfile } from "@/lib/student";

const SEEN_KEY = "class-updates-seen-v1";

function readSeen(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(safeGet(SEEN_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function useClassUpdates(profile: StudentProfile | null) {
  const key = useMemo<ClassKey | null>(
    () =>
      profile
        ? {
            instituteId: profile.instituteId,
            department: profile.department,
            semester: profile.semester,
            shift: parseShift(profile.shift),
          }
        : null,
    [profile?.instituteId, profile?.department, profile?.semester, profile?.shift],
  );

  const resource = useMemo(() => (key ? classUpdatesResource(key) : null), [key]);
  const [updates, setUpdates] = useState<ClassUpdate[]>(() => resource?.get() ?? []);
  const [seen, setSeen] = useState<Record<string, string>>(() => readSeen());

  // Re-evaluates every minute, on focus/visibility change and at Dhaka midnight,
  // so an update disappears the moment its date passes — no reload needed.
  const now = useNow(60_000);

  useEffect(() => {
    if (!resource) {
      setUpdates([]);
      return;
    }
    setUpdates(resource.get());
    void resource.refresh();
    return resource.subscribe(setUpdates);
  }, [resource]);

  // Only updates that are still active are shown to students. An update with an
  // event_date stays visible until the end of that date in Asia/Dhaka; one
  // without an event_date lives for 7 days after it was created.
  const sorted = useMemo(
    () => sortUpdates(updates.filter((u) => isActive(u, now))),
    [updates, now],
  );

  const keyString = key ? classKeyOf(key) : "";
  const lastSeen = seen[keyString] ?? "";
  const unreadCount = sorted.filter((u) => u.createdAt > lastSeen).length;

  const markSeen = useCallback(() => {
    if (!keyString) return;
    const next = { ...readSeen(), [keyString]: new Date().toISOString() };
    try {
      safeSet(SEEN_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
    setSeen(next);
  }, [keyString]);

  return { updates: sorted, unreadCount, markSeen, classKey: key };
}
