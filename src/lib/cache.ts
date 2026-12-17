import { offlineStore, readSync, writeSync } from "@/lib/offline-store";
/**
 * Stale-while-revalidate cache for campus data.
 * - Renders instantly from memory/localStorage cache.
 * - Refreshes from Supabase in the background when online.
 * - Serves the last-known cache when offline (no network call).
 * - Falls back to code seeds when both cache and network are empty.
 *
 * Storage is two-tier (see `offline-store`): small values stay in localStorage
 * so they can be read during the first render, large ones move to IndexedDB.
 * The API here is unchanged.
 */

type Listener<T> = (value: T) => void;

const listeners = new Map<string, Set<Listener<unknown>>>();

export interface SWROptions<T> {
  /** Storage key for the cached snapshot. */
  key: string;
  /** window event dispatched after a change (legacy components listen to these). */
  event?: string;
  /** Code seed used when neither cache nor network has data. */
  seed: () => T;
  /** Supabase fetcher; return null/empty to keep the current value. */
  fetcher: () => Promise<T | null>;
  /**
   * Optional prune step applied on read AND on write.
   *
   * Used to drop rows that must never be served from cache — e.g. an expired
   * class update, which must not reappear on an offline device.
   */
  prune?: (value: T) => T;
}

export interface Resource<T> {
  get(): T;
  subscribe(listener: Listener<T>): () => void;
  refresh(): Promise<void>;
  /** Local write (admin edits): updates cache immediately, then revalidates. */
  set(value: T): void;
  /** Clear memory + disk (used in tests). */
  reset(): void;
  /** Epoch milliseconds of the last successful write, or 0 when never synced. */
  lastSynced(): number;
}

export function createResource<T>(options: SWROptions<T>): Resource<T> {
  const { key, event, seed, fetcher, prune } = options;

  const applyPrune = (value: T): T => (prune ? prune(value) : value);

  function get(): T {
    const stored = readSync<T>(key);
    if (stored) return applyPrune(stored.value);
    return applyPrune(seed());
  }

  function lastSynced(): number {
    return readSync<T>(key)?.at ?? 0;
  }

  function notify(value: T): void {
    listeners.get(key)?.forEach((fn) => fn(value));
    if (event && typeof window !== "undefined") {
      window.dispatchEvent(new Event(event));
    }
  }

  function set(value: T): void {
    const next = applyPrune(value);
    writeSync(key, next);
    notify(next);
  }

  function subscribe(listener: Listener<T>): () => void {
    let set_ = listeners.get(key);
    if (!set_) {
      set_ = new Set();
      listeners.set(key, set_);
    }
    set_.add(listener as Listener<unknown>);
    return () => set_?.delete(listener as Listener<unknown>);
  }

  async function refresh(): Promise<void> {
    // `navigator.onLine` is only a cheap short-circuit, not the test. It
    // reports `true` on a captive portal or a Wi-Fi network with no backhaul,
    // so it must never be the thing that decides data is fresh; a real request
    // is, and a failed one is caught below and leaves the cache alone.
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      const next = await fetcher();
      if (next != null) {
        const pruned = applyPrune(next);
        writeSync(key, pruned);
        notify(pruned);
      }
    } catch {
      /* keep last-known cache */
    }
  }

  function reset(): void {
    void offlineStore.remove(key);
  }

  return { get, subscribe, refresh, set, reset, lastSynced };
}
