import { toast } from "sonner";
import { logError, logInfo, logWarn } from "@/lib/app-log";

/** Set once per document so a failed chunk can never cause a reload loop. */
const CHUNK_RELOAD_FLAG = "campus-path-chunk-reload";

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(CHUNK_RELOAD_FLAG) === "1";
  } catch {
    return false;
  }
}

function writeFlag(): void {
  try {
    sessionStorage.setItem(CHUNK_RELOAD_FLAG, "1");
  } catch {
    // Private mode with storage disabled: the reload still happens, it just
    // cannot be guarded. A loop is then possible in theory and is why the
    // flag is cleared on a successful load below.
  }
}

function clearFlag(): void {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_FLAG);
  } catch {
    // Nothing to clear.
  }
}

/**
 * Registers the offline service worker in production builds only.
 *
 * Every outcome is logged. A service worker that fails to install leaves the
 * app without offline support and without any visible sign of it, so the
 * failure has to be reported rather than swallowed.
 */
export function registerServiceWorker(): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (!("serviceWorker" in navigator)) {
    logWarn("service worker unsupported — offline mode unavailable");
    return;
  }
  if (!import.meta.env.PROD) return;

  const register = () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        logInfo("service worker registered", {
          scope: registration.scope,
          active: registration.active?.state ?? null,
          waiting: registration.waiting?.state ?? null,
        });

        // A worker that is already waiting when the page loads means an update
        // finished installing before this document existed. It still has to be
        // offered, or the student keeps the old version until they close the
        // app twice.
        if (registration.waiting) offerUpdate(registration);

        // A new worker waiting behind an old one means the cached app shell
        // is stale. Surface it so the state is visible instead of mystery.
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            logInfo("service worker state", installing.state);
            // `installed` with an active worker already in place is the one
            // state that means "a new version is ready". On a first install
            // there is no active worker and nothing to offer.
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              offerUpdate(registration);
            }
          });
        });
      })
      .catch((error: unknown) => {
        logError("service worker registration failed", error);
      });
  };

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/**
 * Offers a waiting update without blocking anything.
 *
 * The new worker is already installed and has its own complete cache, so
 * waiting costs nothing: the student keeps using the version they have, and
 * the new one takes over when they tap the toast or next launch the app.
 */
function offerUpdate(registration: ServiceWorkerRegistration): void {
  const waiting = registration.waiting;
  if (!waiting) return;

  toast("Update available · আপডেট এসেছে", {
    description: "Refresh to get the new version · নতুন সংস্করণ পেতে রিফ্রেশ করুন",
    duration: Infinity,
    action: {
      label: "Refresh · রিফ্রেশ",
      onClick: () => {
        waiting.postMessage({ type: "SKIP_WAITING" });
        // `reloadOnControllerChange` does the reload once the new worker has
        // taken over, so the document never runs a mix of two versions.
      },
    },
  });
}

/**
 * Reloads the page once, when a new service worker takes over.
 *
 * The reload is only correct when the page was already controlled by the
 * *previous* worker — that is the case where the open document is running
 * code from the old bundle. On the very first activation there is no
 * previous worker, the document is already the current one, and reloading
 * only produces a visible flash for no benefit. That first-activation flash
 * was one of the causes of the blank screen in the installed app.
 */
export function reloadOnControllerChange(): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (!("serviceWorker" in navigator)) return;

  let reloading = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    logInfo("service worker took control", { hadController });
    if (!hadController) {
      // First activation: the page is already current. Reloading here would
      // blank the screen and re-run the whole boot for nothing.
      return;
    }
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}

/**
 * Recovers from a dynamic import that cannot be fetched.
 *
 * A deploy renames every hashed chunk. A document that is still running the
 * old version will ask for a filename the new build no longer serves, and the
 * route it was opening dies on a chunk error. Reloading once picks up the new
 * service worker and the new chunk names.
 *
 * The reload happens at most once per document. If the chunk is still missing
 * after that, the problem is not a stale version and reloading again would
 * only loop, so the error is left to surface normally.
 */
export function reloadOnChunkError(): void {
  if (typeof window === "undefined") return;

  const flagIsSet = readFlag();
  if (!flagIsSet) writeFlag();

  window.addEventListener("vite:preloadError", (event) => {
    logError("chunk failed to load", (event as Event & { payload?: unknown }).payload);
    if (readFlag()) {
      // Already reloaded once in this tab and the chunk is still missing.
      logWarn("chunk still missing after one reload — not reloading again");
      return;
    }
    writeFlag();
    window.location.reload();
  });

  // A document that got this far has loaded its entry chunk, so whatever
  // reload guard was set for the previous document is no longer needed.
  window.addEventListener("load", () => {
    if (!flagIsSet) clearFlag();
  });
}

/** Tells the service worker to drop the caches that hold this user's data. */
export function clearPersonalCaches(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const controller = navigator.serviceWorker.controller;
  controller?.postMessage({ type: "CLEAR_PERSONAL" });
}
