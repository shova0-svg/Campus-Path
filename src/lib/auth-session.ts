import { safeGet, safeRemove, safeSet } from "@/lib/storage";

/**
 * The identity kept on the device so the app can open with no internet.
 *
 * Only what the UI needs to render a signed-in shell: the id, the email and the
 * display name. No tokens, no roles — those live in the Supabase session, which
 * is cleared by its own sign-out.
 */
export type CachedUser = { id: string; email: string; name: string };

const CACHE_KEY = "sohoj-rasta-auth-cache";

export function readCachedUser(): CachedUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = safeGet(CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Partial<CachedUser>;
    if (typeof value.id !== "string" || !value.id) return null;
    return {
      id: value.id,
      email: typeof value.email === "string" ? value.email : "",
      name: typeof value.name === "string" ? value.name : "",
    };
  } catch {
    return null;
  }
}

export function writeCachedUser(user: { id: string; email?: string | null; name?: string }): void {
  try {
    safeSet(
      CACHE_KEY,
      JSON.stringify({
        id: user.id,
        email: user.email ?? "",
        name: user.name ?? "",
      } satisfies CachedUser),
    );
  } catch {
    // Storage blocked or full. The app still works while online; it just cannot
    // recognise this user on a later offline start.
  }
}

export function clearCachedUser(): void {
  safeRemove(CACHE_KEY);
}

/**
 * Every key that holds data belonging to one person.
 *
 * Sign-out must remove all of them. A phone is often shared, and a cached
 * profile, routine or shop feed left behind would let the next person see the
 * previous one's class, their listings and their account state.
 *
 * Device-level preferences (theme, language, notification sound) are not here:
 * they describe the device, not the person, and throwing them away would make
 * the next user inherit a strange-looking app.
 */
export const PERSONAL_STORAGE_KEYS = [
  // Identity.
  "sohoj-rasta-auth-cache",
  "sohoj-rasta-student-v1",
  // Class and routine data.
  "sohoj-rasta-routines-v4",
  "sohoj-rasta-buildings-v2",
  "sohoj-rasta-locations-v3",
  "sohoj-rasta-teachers-v2",
  "sohoj-rasta-admins-v1",
  "sohoj-rasta-shop-feed-v1",
  "sohoj-rasta-my-shop-v1",
  "sohoj-notices-v1",
  "sohoj-notice-sources-v1",
  "class-updates-seen-v1",
  // When each cache was last written; harmless alone, but it describes what
  // this person had on the device.
  "sohoj-rasta-sync-times",
  // This user's own activity.
  "shop-recently-viewed-v1",
  "sohoj-rasta-route-choice-v1",
  "routine-view-v2",
  "sohoj-rasta-push-endpoint",
  "sohoj-rasta-last-push",
] as const;

/**
 * Prefixes of keys that are built at runtime and cannot be listed by name.
 *
 * The class-update cache is keyed per class — `class-updates-v1:<institute>:<dept>:<sem>:<shift>` —
 * so there is one key per class a student has opened. A fixed list would miss
 * every one of them, and the previous student's updates would still be on the
 * device for the next person to read.
 */
export const PERSONAL_STORAGE_PREFIXES = ["class-updates-v1:"] as const;

/**
 * The Supabase session key for this project.
 *
 * The client stores its session under `sb-<project-ref>-auth-token`, and the
 * project ref is the first label of the Supabase URL. The session holds the
 * access and refresh tokens, so it is the most personal thing on the device.
 */
function supabaseSessionKey(): string | null {
  const url =
    (typeof import.meta !== "undefined"
      ? (import.meta.env["VITE_SUPABASE_URL"] as string | undefined)
      : undefined) ?? "";
  const ref = url.match(/^https?:\/\/([^.]+)\./)?.[1];
  return ref ? `sb-${ref}-auth-token` : null;
}

/**
 * Removes everything personal from local storage and asks the service worker to
 * drop the images it cached for this user.
 *
 * Called on sign-out, and it must complete even when the network is down: the
 * point of clearing is that the next person on this phone sees nothing of the
 * last one, and that is exactly the situation where the network is unavailable.
 */
export function clearPersonalData(): void {
  if (typeof window === "undefined") return;
  for (const key of PERSONAL_STORAGE_KEYS) safeRemove(key);

  // Keys built at runtime have to be found by scanning, because their names
  // depend on which class the student opened.
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (PERSONAL_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) safeRemove(key);
    }
  } catch {
    // Storage unreadable; the fixed keys above were still removed.
  }

  const sessionKey = supabaseSessionKey();
  if (sessionKey) safeRemove(sessionKey);
  // IndexedDB is where the offline data store lives; it is wiped by the store
  // module, which owns the database name.
  void clearOfflineStore();
}

/** Set by the offline store once it exists, so this module need not know its schema. */
let offlineStoreClearer: (() => Promise<void>) | null = null;

export function registerOfflineStoreClearer(clear: () => Promise<void>): void {
  offlineStoreClearer = clear;
}

async function clearOfflineStore(): Promise<void> {
  try {
    await offlineStoreClearer?.();
  } catch {
    // A store that cannot be cleared is reported by the store itself; it must
    // not stop the rest of the sign-out cleanup.
  }
}
