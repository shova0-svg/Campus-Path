import { logError, logInfo, logWarn } from "@/lib/app-log";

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

        // A new worker waiting behind an old one means the cached app shell
        // is stale. Surface it so the state is visible instead of mystery.
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            logInfo("service worker state", installing.state);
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
