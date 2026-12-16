/**
 * Whether the app is running as an installed PWA.
 *
 * `display-mode: standalone` is a client-only property, so it must never be
 * read during SSR — branching on it while rendering would produce a hydration
 * mismatch. The value is read after mount and published through a subscription
 * so that every consumer sees the same answer.
 *
 * The check is deliberately conservative: an unknown or unsupported browser
 * is treated as "not standalone", because the browser tab always works and
 * only the installed app has the blank-screen risk.
 */

const QUERY = "(display-mode: standalone)";

/** True when the page is running inside an installed app window. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia(QUERY).matches;
  } catch {
    return false;
  }
}

type Listener = (standalone: boolean) => void;

const listeners = new Set<Listener>();
let current: boolean | null = null;
let mediaQuery: MediaQueryList | null = null;

/** Subscribe to standalone-mode changes. Returns an unsubscribe function. */
export function subscribeStandalone(listener: Listener): () => void {
  listeners.add(listener);
  // A late subscriber still gets the current value immediately.
  listener(isStandalone());
  return () => {
    listeners.delete(listener);
  };
}

function publish(value: boolean): void {
  if (current === value) return;
  current = value;
  for (const listener of listeners) listener(value);
}

function ensureMediaQuery(): void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
  if (mediaQuery) return;
  try {
    mediaQuery = window.matchMedia(QUERY);
  } catch {
    return;
  }
  const onChange = (event: MediaQueryListEvent) => publish(event.matches);
  if (typeof mediaQuery.addEventListener === "function") {
    mediaQuery.addEventListener("change", onChange);
  } else if (typeof mediaQuery.addListener === "function") {
    // Safari below 14.
    mediaQuery.addListener(onChange);
  }
}

/**
 * Starts watching for standalone-mode changes.
 *
 * Safe to call more than once; only the first call installs the listener.
 */
export function watchStandalone(): void {
  if (typeof window === "undefined") return;
  ensureMediaQuery();
  publish(isStandalone());
}
