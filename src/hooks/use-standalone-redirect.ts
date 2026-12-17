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
 * @param options.signedIn  When true, the visitor is already signed in, so
 *   they are left where they are. Sending a signed-in user to the sign-in
 *   screen would sign them out of the app they just opened.
 * @param options.authPending  When true, the auth state is not known yet, so
 *   no redirect happens. Redirecting before the session is read would send a
 *   signed-in user to the sign-in screen, because the user looks signed out
 *   for as long as the session is being loaded.
 */
export function useStandaloneRedirect(
  target = "/auth",
  onRedirect?: (target: string) => void,
  options?: { signedIn?: boolean; authPending?: boolean },
): void {
  const signedIn = options?.signedIn ?? false;
  const authPending = options?.authPending ?? false;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isStandalone()) return;
    // Wait until the session has been read. Until then every visitor looks
    // signed out, and redirecting now would bounce a signed-in user out of
    // the app.
    if (authPending) return;
    // A signed-in visitor belongs in the app, not on the sign-in screen.
    if (signedIn) return;
    // Already on the target, or on a reset link — leave those alone.
    const { pathname } = window.location;
    if (pathname === target || pathname === "/reset-password") return;

    logInfo("installed app: redirecting to sign-in", { from: pathname, to: target });

    if (onRedirect) {
      onRedirect(target);
      return;
    }
    window.location.replace(target);
  }, [target, onRedirect, signedIn, authPending]);
}
