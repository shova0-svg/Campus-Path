import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { ShellContext, type ShellContextValue } from "@/components/shell/shell-context";
import { type BottomTabId } from "@/components/sohoj/BottomTabBar";
import { useAuth } from "@/hooks/use-auth";
import { useAdminRole } from "@/hooks/use-admin-role";
import { useCrRole } from "@/hooks/use-cr-role";
import { openFeedback } from "@/lib/feedback";
import { OPEN_ADMIN_EVENT, OPEN_AI_EVENT } from "@/lib/shell-events";

function activeTabFor(pathname: string): BottomTabId {
  if (pathname.startsWith("/shop")) return "shop";
  if (pathname === "/cr") return "cr";
  if (pathname === "/student" || pathname.startsWith("/settings")) return "profile";
  return "home";
}

/**
 * Provides the app shell to every signed-in route.
 *
 * The shell owns the navigation, so the phone bottom bar only renders below
 * 640px; on tablet and wider the rail or sidebar takes over. This replaces the
 * previous `GlobalTabBar`, which rendered at every width.
 */
export function AppShellProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const adminRole = useAdminRole();
  const crRole = useCrRole();

  // Role data comes from local caches; keep the first render identical to SSR.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const value = useMemo<ShellContextValue>(
    () => ({ activeTab: activeTabFor(pathname) }),
    [pathname],
  );

  const handleTabSelect = useCallback(
    async (id: BottomTabId) => {
      switch (id) {
        case "home":
          await navigate({ to: "/" });
          window.scrollTo({ top: 0, behavior: "smooth" });
          break;
        case "ai":
          // The drawer is mounted at the root, so the event reaches it from any route.
          window.dispatchEvent(new Event(OPEN_AI_EVENT));
          break;
        case "shop":
          await navigate({ to: "/shop" });
          window.scrollTo({ top: 0 });
          break;
        case "cr":
          await navigate({ to: "/cr" });
          window.scrollTo({ top: 0 });
          break;
        case "profile":
          await navigate({ to: "/student" });
          window.scrollTo({ top: 0 });
          break;
        case "admin":
          if (pathname !== "/") await navigate({ to: "/" });
          // Wait for the home route to mount before asking it to open the panel.
          window.setTimeout(() => window.dispatchEvent(new Event(OPEN_ADMIN_EVENT)), 0);
          break;
      }
    },
    [navigate, pathname],
  );

  const handleAction = useCallback(
    async (action: "feedback" | "admin") => {
      if (action === "feedback") {
        openFeedback({ page: pathname });
        return;
      }
      // The admin panel lives on the home screen, so navigate there first and
      // then ask it to open.
      if (pathname !== "/") await navigate({ to: "/" });
      window.setTimeout(() => window.dispatchEvent(new Event(OPEN_ADMIN_EVENT)), 0);
    },
    [navigate, pathname],
  );

  if (!user) {
    // Not signed in: render the route plainly. The auth screen redirects a
    // signed-in user away, so this only shows for the brief loading window.
    return <>{children}</>;
  }

  return (
    <ShellContext.Provider value={value}>
      <AppShell
        activeTab={value.activeTab}
        onTabSelect={handleTabSelect}
        onAction={handleAction}
        isAdmin={mounted && adminRole.isAdmin}
        isCr={mounted && crRole.isCr}
      >
        {children}
      </AppShell>
    </ShellContext.Provider>
  );
}
