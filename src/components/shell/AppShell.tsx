import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { AppSidebar } from "@/components/shell/AppSidebar";
import { AppTopBar } from "@/components/shell/AppTopBar";
import { AskCampusAi } from "@/components/sohoj/AskCampusAi";
import { BottomTabBar, type BottomTabId } from "@/components/sohoj/BottomTabBar";
import { usePreferences } from "@/hooks/use-preferences";
import { useShellViewport } from "@/hooks/use-shell-viewport";
import { currentShopInstitute } from "@/lib/shop-scope";
import { safeGet, safeSet } from "@/lib/storage";

const SIDEBAR_COLLAPSED_KEY = "campus-path-sidebar-collapsed-v1";

/**
 * The search results dialog, loaded on the first search rather than with the
 * shell: it pulls the teacher directory and the campus resources, which most
 * sessions never need.
 */
const GlobalSearch = lazy(() =>
  import("@/components/shell/GlobalSearch").then((m) => ({ default: m.GlobalSearch })),
);

interface Props {
  children: ReactNode;
  /** The active phone bottom-tab item. */
  activeTab: BottomTabId;
  /** Called when the phone bottom bar selects a tab. */
  onTabSelect: (id: BottomTabId) => void;
  /** Whether the signed-in user is an institute admin. */
  isAdmin: boolean;
  /** Whether the signed-in user is a class representative. */
  isCr: boolean;
  /** Handles the nav items that trigger an action instead of navigating. */
  onAction: (action: "feedback" | "admin") => void;
}

/**
 * The application shell (DESIGN.md §7.4).
 *
 * - Phone: the content fills the screen and the bottom tab bar floats over it.
 * - Tablet: a compact icon rail on the left plus a slim top bar.
 * - Laptop and wider: a collapsible sidebar plus a full top bar, with the
 *   content column centred inside a container that never stretches.
 *
 * The layout is decided after mount so the server-rendered markup and the
 * first client render are identical.
 */
export function AppShell({ children, activeTab, onTabSelect, isAdmin, isCr, onAction }: Props) {
  const { mode, ready } = useShellViewport();
  const { t } = usePreferences();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // The collapsed state is only known after mount, so the server-rendered
  // markup and the first client render stay identical.
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    setCollapsed(safeGet(SIDEBAR_COLLAPSED_KEY) === "1");
  }, []);

  // ⌘K / Ctrl+K opens the search from anywhere. It is ignored while a field
  // has focus, where the browser's own shortcuts and plain typing matter more.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      setSearchOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      safeSet(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  }

  const showSidebar = ready && mode === "laptop";
  const showRail = ready && mode === "tablet";
  const showBottomBar = ready && mode === "phone";
  const showTopBar = ready && mode !== "phone";
  // The docked panel only fits from laptop up. At tablet width the 72px rail plus a
  // 24rem panel would leave under 200px for the page, so the sheet is used there
  // instead — the top bar's trigger still has something listening, just not a column.
  const showDocked = ready && mode === "laptop";

  return (
    <div className="flex min-h-dvh bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        {t("navSkipToContent")}
      </a>

      {showSidebar && (
        <div className="sticky top-0 h-dvh shrink-0">
          <AppSidebar
            variant="full"
            collapsed={collapsed}
            onToggleCollapse={toggleCollapsed}
            isAdmin={isAdmin}
            isCr={isCr}
            pathname={pathname}
            onAction={onAction}
          />
        </div>
      )}

      {showRail && (
        <div className="sticky top-0 h-dvh shrink-0">
          <AppSidebar
            variant="rail"
            collapsed={false}
            onToggleCollapse={toggleCollapsed}
            isAdmin={isAdmin}
            isCr={isCr}
            pathname={pathname}
            onAction={onAction}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {showTopBar && (
          <AppTopBar compact={mode === "tablet"} onSearchClick={() => setSearchOpen(true)} />
        )}

        <div className="flex min-w-0 flex-1">
          <main
            id="main-content"
            // The skip link targets this element by fragment. Without an
            // explicit tabindex the browser cannot move focus to it, and the
            // skip link silently does nothing.
            tabIndex={-1}
            className="min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0"
          >
            {children}
          </main>

          {/* One instance, not two. The sheet portals to <body>, so this spot in the flex
              row costs nothing on phone and tablet, and the panel needs to be here to be
              a column. Splitting it into a sheet instance and a docked instance would
              unmount one and mount the other whenever the viewport crossed 1024px —
              rotating an iPad or resizing a window would throw the conversation away. */}
          <AskCampusAi instituteId={currentShopInstitute()} docked={showDocked} />
        </div>
      </div>

      {showBottomBar && (
        <BottomTabBar active={activeTab} isAdmin={isAdmin} isCr={isCr} onSelect={onTabSelect} />
      )}

      {/* Mounted only while it is open, so the dialog never ships its data
          reads to a session that never searches. */}
      {searchOpen ? (
        <Suspense fallback={null}>
          <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
        </Suspense>
      ) : null}
    </div>
  );
}
