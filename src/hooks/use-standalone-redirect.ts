import { useEffect } from "react";
import { isStandalone } from "@/lib/pwa-standalone";
import { logInfo } from "@/lib/app-log";

/**
 * Redirects a signed-out visitor to `/auth` when the app is opened as an
 * installed PWA (DESIGN.md §12.5).
 *
 * The check runs **after mount**: `display-mode` is a client-only property, so
 * branching on it during SSR would produce a hydration mismatch (§13). The
 * landing page always renders on the server; the redirect happens afterwards.
 *
 * The redirect uses `onRedirect` — normally the router's `navigate` — rather
 * than `window.location.replace`. A full-page navigation races the router's
 * own initialisation: the browser starts a second load of `/` while the
 * router is still hydrating, the two interleave, and the installed app ends
 * up on a blank page. A client-side navigation reuses the page that is
 * already loading, so there is no flash and no blank screen.
 *
 * @param target  Where to send a signed-out visitor.
 * @param onRedirect  Performs the navigation. Falls back to `location.replace`
 *   only when no client-side router is available.
 */
export function useStandaloneRedirect(
  target = "/auth",
  onRedirect?: (target: string) => void,
): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isStandalone()) return;
    // Already on the target, or on a reset link — leave those alone.
    const { pathname } = window.location;
    if (pathname === target || pathname === "/reset-password") return;

    logInfo("installed app: redirecting to sign-in", { from: pathname, to: target });

    if (onRedirect) {
      onRedirect(target);
      return;
    }
    window.location.replace(target);
  }, [target, onRedirect]);
}
