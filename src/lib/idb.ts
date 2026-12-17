/**
 * A very small IndexedDB wrapper.
 *
 * The offline data store outgrows localStorage: the routines, rooms, teachers
 * and notices together are a few megabytes, and localStorage caps out around
 * 5 MB of UTF-16 while failing the whole write when it is full. IndexedDB has
 * a much larger budget and can be asked to persist.
 *
 * Hand-written rather than pulled from npm: the app needs `get`, `set`,
 * `delete`, `keys` and `clear`, and a dependency for that would be more
 * surface than the feature.
 */

const DB_NAME = "campus-path-offline";
const DB_VERSION = 1;
const STORE = "kv";

/** Cached open connection. `null` after a failure so it is not retried forever. */
let dbPromise: Promise<IDBDatabase> | null = null;
let unavailable = false;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    request.onblocked = () => reject(new Error("IndexedDB open blocked"));
  });
  dbPromise = opening;
  return opening.catch((error: unknown) => {
    // One failure is enough to stop trying: a browser with IndexedDB disabled
    // would otherwise pay this cost on every read.
    unavailable = true;
    dbPromise = null;
    throw error;
  });
}

/** Whether IndexedDB can be used at all in this browser. */
export function idbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && !unavailable;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let request: IDBRequest<T>;
        try {
          const tx = db.transaction(STORE, mode);
          request = work(tx.objectStore(STORE));
          tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
          tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
        } catch (error) {
          reject(error);
          return;
        }
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
      }),
  );
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  if (!idbAvailable()) return undefined;
  return run<T | undefined>("readonly", (store) => store.get(key) as IDBRequest<T | undefined>);
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  if (!idbAvailable()) throw new Error("IndexedDB is not available");
  await run("readwrite", (store) => store.put(value, key) as IDBRequest<IDBValidKey>);
}

export async function idbDelete(key: string): Promise<void> {
  if (!idbAvailable()) return;
  await run("readwrite", (store) => store.delete(key) as IDBRequest<undefined>);
}

export async function idbKeys(): Promise<string[]> {
  if (!idbAvailable()) return [];
  const keys = await run<IDBValidKey[]>("readonly", (store) => store.getAllKeys());
  return keys.map(String);
}

/** Removes every entry. Used on sign-out, where nothing personal may remain. */
export async function idbClear(): Promise<void> {
  if (!idbAvailable()) return;
  await run("readwrite", (store) => store.clear() as IDBRequest<undefined>);
}

/** True when an error is the browser refusing a write for lack of space. */
export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = (error as { name?: string }).name;
  const code = (error as { code?: number }).code;
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === 22 ||
    code === 1014
  );
}

/**
 * Asks the browser to keep this origin's storage instead of evicting it when
 * the device runs low.
 *
 * Without it the offline data can disappear at exactly the moment it is
 * needed — a student on a nearly full phone. The browser is free to refuse, so
 * this never rejects.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** Remaining storage, when the browser will say. Both values may be undefined. */
export async function storageEstimate(): Promise<{
  usage?: number | undefined;
  quota?: number | undefined;
}> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return {};
  try {
    const { usage, quota } = await navigator.storage.estimate();
    return { usage, quota };
  } catch {
    return {};
  }
}
