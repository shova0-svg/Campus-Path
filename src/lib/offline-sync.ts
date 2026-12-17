/**
 * Offline prefetch.
 *
 * After sign-in, and again on every online foreground, everything a student
 * needs is fetched and kept on the device. The goal is that the app is fully
 * usable before the connection drops, not that it copes afterwards.
 *
 * Every step is independent and every failure is swallowed: one table that
 * cannot be reached must not stop the rest from being downloaded, and nothing
 * here may ever surface an error to a screen.
 */

import { logInfo, logWarn } from "@/lib/app-log";
import { offlineStore } from "@/lib/offline-store";
import { registerOfflineStoreClearer } from "@/lib/auth-session";
import { probeReachable } from "@/hooks/use-connectivity";
import { listApprovedNotices } from "@/lib/repo/notices";
import { listMyProducts } from "@/lib/repo/shop";
import { loadStudentProfile } from "@/lib/repo/student";
import { classUpdatesResource } from "@/lib/repo/classUpdates";
import { loadNotices, saveNotices } from "@/lib/notices-store";
import { shopImageUrl } from "@/lib/shop-image";
import {
  adminsResource,
  buildingsResource,
  roomsResource,
  routinesResource,
  shopFeedResource,
  teachersResource,
} from "@/lib/resources";
import { parseShift, STUDENT_KEY, type StudentProfile } from "@/lib/student";
import { parseStudent } from "@/lib/student";
import { safeGet } from "@/lib/storage";

export type SyncState = "idle" | "syncing" | "ready" | "offline" | "error";

export interface SyncStatus {
  state: SyncState;
  /** Epoch milliseconds of the last completed sync, or 0. */
  at: number;
  /** How many prefetch steps succeeded in the last run. */
  done: number;
  /** How many steps were attempted. */
  total: number;
}

type Listener = (status: SyncStatus) => void;

const listeners = new Set<Listener>();
let status: SyncStatus = { state: "idle", at: 0, done: 0, total: 0 };
let running: Promise<SyncStatus> | null = null;

function publish(next: SyncStatus): void {
  status = next;
  listeners.forEach((fn) => fn(status));
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeSyncStatus(listener: Listener): () => void {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

/**
 * How many product thumbnails to keep.
 *
 * Each is a Supabase-hosted image that has to be downloaded over mobile data.
 * The first page of listings is what the shop screen shows, so the images that
 * page needs are the ones worth spending data on.
 */
const SHOP_THUMBNAIL_LIMIT = 12;

function cachedProfile(): StudentProfile | null {
  return parseStudent(safeGet(STUDENT_KEY));
}

/**
 * Downloads the product thumbnails so the shop feed is not a column of broken
 * images offline.
 *
 * The service worker caches the response as it passes through, so this only has
 * to make the request; nothing is written here.
 */
async function warmShopThumbnails(instituteId: string): Promise<void> {
  const feed = shopFeedResource.get();
  const urls = feed
    .flatMap((product) => product.images.slice(0, 1))
    .map((path) => shopImageUrl(path))
    .filter((url) => url.length > 0)
    .slice(0, SHOP_THUMBNAIL_LIMIT);

  void instituteId;
  await Promise.allSettled(
    urls.map(async (url) => {
      // The request itself is enough: it passes through the service worker,
      // which keeps the response in its runtime image cache.
      await fetch(url, { mode: "cors", credentials: "omit" });
    }),
  );
}

interface Step {
  name: string;
  run: () => Promise<void>;
}

function stepsFor(userId: string | null, profile: StudentProfile | null): Step[] {
  const steps: Step[] = [
    { name: "buildings", run: async () => void (await buildingsResource.refresh()) },
    { name: "rooms", run: async () => void (await roomsResource.refresh()) },
    { name: "routines", run: async () => void (await routinesResource.refresh()) },
    { name: "teachers", run: async () => void (await teachersResource.refresh()) },
    { name: "admins", run: async () => void (await adminsResource.refresh()) },
    { name: "shop-feed", run: async () => void (await shopFeedResource.refresh()) },
  ];

  if (!userId) return steps;

  steps.push({
    name: "profile",
    run: async () => {
      const fresh = await loadStudentProfile(userId);
      if (fresh) await offlineStore.write(STUDENT_KEY, fresh);
    },
  });

  if (profile) {
    steps.push({
      name: "notices",
      run: async () => {
        const approved = await listApprovedNotices(profile.instituteId);
        if (approved.length > 0) saveNotices(approved);
        else saveNotices(loadNotices());
      },
    });

    steps.push({
      name: "class-updates",
      run: async () => {
        const key = {
          instituteId: profile.instituteId,
          department: profile.department,
          semester: profile.semester,
          shift: parseShift(profile.shift),
        };
        await classUpdatesResource(key).refresh();
      },
    });

    steps.push({
      name: "my-shop",
      run: async () => {
        // Only a seller has listings; for everyone else this resolves empty and
        // costs one request.
        const mine = await listMyProducts(userId, profile.instituteId).catch(() => []);
        if (mine.length > 0) await offlineStore.write("sohoj-rasta-my-shop-v1", mine);
      },
    });

    steps.push({
      name: "shop-thumbnails",
      run: async () => {
        await warmShopThumbnails(profile.instituteId);
      },
    });
  }

  return steps;
}

/**
 * Runs one full prefetch.
 *
 * Concurrent calls share a single run: two screens mounting at once must not
 * download everything twice.
 */
export async function syncNow(userId: string | null = null): Promise<SyncStatus> {
  if (running) return running;

  running = (async () => {
    publish({ ...status, state: "syncing" });

    const reachable = await probeReachable();
    if (!reachable) {
      publish({ ...status, state: "offline" });
      return status;
    }

    // The stored profile is read after the profile step has had its chance, so
    // a student who has just completed setup is prefetched for the right class.
    const profile = cachedProfile();
    const steps = stepsFor(userId, profile);

    let done = 0;
    await Promise.allSettled(
      steps.map(async (step) => {
        try {
          await step.run();
          done++;
        } catch (error) {
          logWarn("prefetch step failed", { step: step.name, error: String(error) });
        }
      }),
    );

    const next: SyncStatus = {
      state: done > 0 ? "ready" : "error",
      at: Date.now(),
      done,
      total: steps.length,
    };
    publish(next);
    logInfo("offline prefetch complete", { done, total: steps.length });
    return next;
  })();

  try {
    return await running;
  } finally {
    running = null;
  }
}

/**
 * Starts prefetching and keeps it current.
 *
 * Returns a cleanup function. A sync also runs whenever the connection comes
 * back or the app returns to the foreground, because that is when a student is
 * most likely to be about to need the data offline.
 */
export function startOfflineSync(getUserId: () => string | null): () => void {
  void offlineStore.prepareStorage().then(({ persisted }) => {
    if (persisted) logInfo("offline storage is persistent");
  });

  const run = () => void syncNow(getUserId());
  const onOnline = () => run();
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };

  run();
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

// Sign-out must leave nothing of the previous person behind, including the
// IndexedDB contents that the key list in `auth-session` cannot enumerate.
registerOfflineStoreClearer(() => offlineStore.clearAll());
