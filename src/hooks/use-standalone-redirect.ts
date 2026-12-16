import { useEffect } from "react";

/**
 * Redirects a signed-out visitor to `/auth` when the app is opened as an
 * installed PWA (DESIGN.md §12.5).
 *
 * The check runs **after mount**: `display-mode` is a client-only property, so
 * branching on it during SSR would produce a hydration mismatch (§13). The
 * landing page always renders on the server; the redirect happens afterwards.
 */
export function useStandaloneRedirect(target = "/auth"): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (typeof window.matchMedia !== "function") return;
    if (!window.matchMedia("(display-mode: standalone)").matches) return;
    // Already on the target, or on a reset link — leave those alone.
    const { pathname } = window.location;
    if (pathname === target || pathname === "/reset-password") return;
    window.location.replace(target);
  }, [target]);
}
