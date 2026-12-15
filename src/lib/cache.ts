import { safeGet, safeSet, safeRemove } from "@/lib/storage";
/**
 * Stale-while-revalidate cache for campus data.
 * - Renders instantly from memory/localStorage cache.
 * - Refreshes from Supabase in the background when online.
 * - Serves the last-known cache when offline (no network call).
 * - Falls back to code seeds when both cache and network are empty.
 */

type Listener<T> = (value: T) => void;

const memory = new Map<string, unknown>();
const listeners = new Map<string, Set<Listener<unknown>>>();

function readDisk<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = safeGet(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeDisk<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    safeSet(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
}

export interface SWROptions<T> {
  /** localStorage key for the cached snapshot. */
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
}

export function createResource<T>(options: SWROptions<T>): Resource<T> {
  const { key, event, seed, fetcher, prune } = options;

  const applyPrune = (value: T): T => (prune ? prune(value) : value);

  function get(): T {
    if (memory.has(key)) return applyPrune(memory.get(key) as T);
    const cached = readDisk<T>(key);
    const value = applyPrune(cached ?? seed());
    memory.set(key, value);
    return value;
  }

  function notify(value: T): void {
    listeners.get(key)?.forEach((fn) => fn(value));
    if (event && typeof window !== "undefined") {
      window.dispatchEvent(new Event(event));
    }
  }

  function set(value: T): void {
    const next = applyPrune(value);
    memory.set(key, next);
    writeDisk(key, next);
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
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const next = await fetcher();
      if (next != null) {
        const pruned = applyPrune(next);
        memory.set(key, pruned);
        writeDisk(key, pruned);
        notify(pruned);
      }
    } catch {
      /* keep last-known cache */
    }
  }

  function reset(): void {
    memory.delete(key);
    if (typeof window !== "undefined") safeRemove(key);
  }

  return { get, subscribe, refresh, set, reset };
}
