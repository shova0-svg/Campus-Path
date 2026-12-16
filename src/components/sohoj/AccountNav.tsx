import { Link, useRouterState } from "@tanstack/react-router";
import { ACCOUNT_NAV_ITEMS, type AccountNavItem } from "@/components/sohoj/account-nav-items";
import { cn } from "@/lib/utils";

/**
 * The settings list shown beside the selected panel on a laptop and wider
 * (DESIGN.md §11.7).
 *
 * The same items are the phone's full list, so the two stay in step.
 */
export function AccountNav({
  items = ACCOUNT_NAV_ITEMS,
  className,
}: {
  items?: AccountNavItem[];
  className?: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav aria-label="Settings" className={cn("space-y-1", className)}>
      {items.map((item) => {
        const active = pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
              active
                ? "bg-primary-soft font-semibold text-primary"
                : "text-foreground hover:bg-muted/70",
            )}
          >
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg",
                active ? "bg-primary text-primary-foreground" : "bg-primary-soft text-primary",
              )}
            >
              {item.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{item.label}</span>
              {item.hint ? (
                <span className="block truncate text-[11px] text-muted-foreground">
                  {item.hint}
                </span>
              ) : null}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
