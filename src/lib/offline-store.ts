/**
 * The offline data store.
 *
 * Two tiers behind one API:
 *   - localStorage for small values, read synchronously during a render
 *   - IndexedDB for anything large or growing
 *
 * The split exists because the two have opposite strengths. A render cannot
 * await IndexedDB, so anything read on the first paint has to be synchronous;
 * but the routines, rooms, teachers and notices together outgrow localStorage's
 * ~5 MB ceiling, and a single full write there fails the whole value.
 *
 * The localStorage format is the bare value, exactly as it has always been.
 * Changing it would orphan the cache of every install that already exists, so
 * the write time is kept alongside it in a separate key instead of wrapping the
 * value in an envelope.
 */

import {
  idbClear,
  idbDelete,
  idbGet,
  idbKeys as idbListKeys,
  idbSet,
  isQuotaError,
  requestPersistentStorage,
  storageEstimate,
} from "@/lib/idb";
import { safeGet, safeRemove, safeSet } from "@/lib/storage";
import { logWarn } from "@/lib/app-log";

/**
 * Above this a value goes to IndexedDB.
 *
 * localStorage stores UTF-16, so 2 MB of JSON costs about 4 MB of quota. Under
 * this threshold a value is cheap enough to keep in localStorage, where it can
 * be read during the first render.
 */
const IDB_THRESHOLD_BYTES = 2 * 1024 * 1024;

/** Write times for every key, so "Last synced" can be shown without the value. */
const SYNC_TIMES_KEY = "sohoj-rasta-sync-times";

export interface StoredValue<T> {
  value: T;
  /** Epoch milliseconds the value was written. Drives "Last synced". */
  at: number;
}

const memory = new Map<string, StoredValue<unknown>>();
/** Keys known to live in IndexedDB, so a read knows where to look. */
const idbKeys = new Set<string>();
let quotaWarned = false;

function sizeOf(value: unknown): number {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return 0;
  }
}

function belongsInIdb(key: string, value: unknown): boolean {
  return sizeOf(value) > IDB_THRESHOLD_BYTES || idbKeys.has(key);
}

function readTimes(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = safeGet(SYNC_TIMES_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeTime(key: string, at: number): void {
  if (typeof window === "undefined") return;
  try {
    safeSet(SYNC_TIMES_KEY, JSON.stringify({ ...readTimes(), [key]: at }));
  } catch {
    // The value is still stored; only the "Last synced" label is lost.
  }
}

function readLocal<T>(key: string): StoredValue<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = safeGet(key);
    if (!raw) return null;
    return { value: JSON.parse(raw) as T, at: readTimes()[key] ?? 0 };
  } catch {
    return null;
  }
}

/**
 * Reads a value synchronously from memory or localStorage.
 *
 * Returns `undefined` when the value is in neither synchronous tier. A value
 * that lives only in IndexedDB is loaded by `hydrate()` before screens read it.
 */
export function readSync<T>(key: string): StoredValue<T> | undefined {
  const hit = memory.get(key);
  if (hit) return hit as StoredValue<T>;
  const local = readLocal<T>(key);
  if (local) {
    memory.set(key, local);
    return local;
  }
  return undefined;
}

/** Writes a value, choosing the tier by size, and mirrors it into memory. */
export async function write<T>(key: string, value: T, now: number = Date.now()): Promise<void> {
  const entry: StoredValue<T> = { value, at: now };
  memory.set(key, entry);
  writeTime(key, now);

  if (belongsInIdb(key, value)) {
    try {
      await idbSet(key, entry);
      idbKeys.add(key);
      // localStorage must not keep a stale copy of a value that moved tiers.
      safeRemove(key);
      return;
    } catch (error) {
      if (isQuotaError(error) && !quotaWarned) {
        quotaWarned = true;
        logWarn("offline store is full — keeping data in memory only", { key });
      }
      // Fall through to localStorage: a smaller store still beats none.
    }
  }

  try {
    safeSet(key, JSON.stringify(value));
    idbKeys.delete(key);
  } catch {
    // localStorage refused the write (full or blocked). The value is still in
    // memory for this session, so the screen works; it just will not survive a
    // restart.
  }
}

/** Synchronous write for callers that cannot await, such as an event handler. */
export function writeSync<T>(key: string, value: T, now: number = Date.now()): void {
  void write(key, value, now);
}

/** Loads every IndexedDB value into memory so later reads can be synchronous. */
export async function hydrate(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const keys = await idbListKeys();
    for (const key of keys) {
      const entry = await idbGet<StoredValue<unknown>>(key);
      if (entry && typeof entry === "object" && "value" in entry) {
        memory.set(key, entry);
        idbKeys.add(key);
      }
    }
  } catch {
    // A store that cannot be read leaves the app on its localStorage tier,
    // which is the behaviour it had before IndexedDB existed.
  }
}

export async function remove(key: string): Promise<void> {
  memory.delete(key);
  idbKeys.delete(key);
  safeRemove(key);
  try {
    const times = readTimes();
    if (key in times) {
      delete times[key];
      safeSet(SYNC_TIMES_KEY, JSON.stringify(times));
    }
  } catch {
    // The value is gone; only its timestamp may linger.
  }
  try {
    await idbDelete(key);
  } catch {
    // Nothing to delete.
  }
}

/**
 * Removes everything.
 *
 * Sign-out has to leave nothing of the previous person behind, and a shared
 * phone is the case this exists for.
 */
export async function clearAll(): Promise<void> {
  memory.clear();
  idbKeys.clear();
  safeRemove(SYNC_TIMES_KEY);
  try {
    await idbClear();
  } catch {
    // Reported by the caller's own path; clearing must not throw on sign-out.
  }
}

/** Asks the browser to keep the data, and reports how much room is left. */
export async function prepareStorage(): Promise<{
  persisted: boolean;
  usage?: number | undefined;
  quota?: number | undefined;
}> {
  const persisted = await requestPersistentStorage();
  const { usage, quota } = await storageEstimate();
  return { persisted, usage, quota };
}

export const offlineStore = {
  readSync,
  write,
  writeSync,
  hydrate,
  remove,
  clearAll,
  prepareStorage,
};
