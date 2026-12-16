import { Link, useNavigate } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { usePreferences } from "@/hooks/use-preferences";
import { NAV_GROUPS, isNavItemActive, isNavItemVisible, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface Props {
  /** `full` on desktop, `rail` (icons only) on tablet, `hidden` on phone. */
  variant: "full" | "rail";
  collapsed: boolean;
  onToggleCollapse: () => void;
  isAdmin: boolean;
  isCr: boolean;
  /** Route path of the current screen, used to mark the active item. */
  pathname: string;
  /** Handles the items that trigger an action instead of navigating. */
  onAction: (action: "feedback" | "admin") => void;
}

/**
 * The desktop/tablet navigation.
 *
 * On tablet it is a compact icon rail; on desktop it can collapse to that
 * rail so the content column keeps its width. The collapsed state is the
 * caller's to remember.
 */
export function AppSidebar({
  variant,
  collapsed,
  onToggleCollapse,
  isAdmin,
  isCr,
  pathname,
  onAction,
}: Props) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const roles = { isAdmin, isCr };
  const isRail = variant === "rail" || collapsed;

  function isActive(item: NavItem): boolean {
    return isNavItemActive(item, pathname);
  }

  return (
    <nav
      aria-label={t("navMainLabel")}
      className={cn(
        "flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        isRail ? "w-[72px]" : "w-60",
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-sidebar-border",
          isRail ? "justify-center px-2" : "gap-2.5 px-5",
        )}
      >
        {/* The logo is a home link, not a navigation entry. A router <Link>
            would add `aria-current="page"` here as well, marking two links as
            current, so this one navigates explicitly instead. */}
        <a
          href="/"
          className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring"
          // In the full sidebar the wordmark and the tagline are visible, so the
          // accessible name is the content itself. In the icon-only rail there
          // is no visible text to name the link, so it needs an explicit label.
          aria-label={isRail ? "Campus Path" : undefined}
          onClick={(event) => {
            // Let the router handle plain left-clicks so it keeps its own
            // navigation semantics (preload, scroll restoration).
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            void navigate({ to: "/" });
          }}
        >
          {/* In the full sidebar the wordmark text below already names the
              link, so the icon must be decorative. In the icon-only rail it
              is the only name source, so it keeps its alt text. */}
          <Logo variant="icon" size={30} decorative={!isRail} />
          {!isRail && (
            <span className="flex min-w-0 flex-col leading-none">
              <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight">
                Campus <span className="font-bold text-[#F6D98A]">Path</span>
              </span>
              <span className="font-bangla mt-0.5 truncate text-[10px] text-sidebar-foreground/60">
                ক্যাম্পাসে নিজের পথ খুঁজে নিন
              </span>
            </span>
          )}
        </a>
      </div>

      <div className="shell-scroll flex-1 py-3">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => isNavItemVisible(item, roles));
          if (items.length === 0) return null;
          return (
            <div key={group.labelKey ?? "group"} className="mb-1">
              {group.labelKey && !isRail && (
                <p className="px-5 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-sidebar-foreground/45">
                  {t(group.labelKey)}
                </p>
              )}
              <ul className={cn(isRail ? "space-y-1 px-2" : "space-y-0.5 px-3")}>
                {items.map((item) => {
                  const active = isActive(item);
                  const Icon = item.icon;
                  const itemClass = cn(
                    "flex w-full items-center rounded-lg text-sm font-medium transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
                    isRail ? "h-11 w-11 justify-center" : "h-10 gap-3 px-3",
                    active
                      ? "bg-sidebar-accent font-semibold text-sidebar-foreground"
                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                  );
                  const content = (
                    <>
                      <Icon
                        className={cn("size-[18px] shrink-0", active && "text-[#F6D98A]")}
                        aria-hidden="true"
                      />
                      {!isRail && <span className="truncate">{t(item.labelKey)}</span>}
                    </>
                  );

                  // Feedback opens a dialog; Admin opens the panel on the home
                  // screen. Neither navigates.
                  const action = item.action;
                  if (action) {
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onAction(action)}
                          title={isRail ? t(item.labelKey) : undefined}
                          className={itemClass}
                        >
                          {content}
                        </button>
                      </li>
                    );
                  }

                  if (!item.to) return null;

                  return (
                    <li key={item.id}>
                      <Link
                        to={item.to}
                        aria-current={active ? "page" : undefined}
                        title={isRail ? t(item.labelKey) : undefined}
                        className={itemClass}
                      >
                        {content}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {variant === "full" && (
        <div className="shrink-0 border-t border-sidebar-border p-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? t("navExpandSidebar") : t("navCollapseSidebar")}
            aria-expanded={!collapsed}
            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-[18px] shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-[18px] shrink-0" aria-hidden="true" />
            )}
            {!collapsed && <span>{t("navCollapseSidebar")}</span>}
          </button>
        </div>
      )}
    </nav>
  );
}
