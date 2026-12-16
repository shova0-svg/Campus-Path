import {
  ClipboardCheck,
  House,
  MapPinned,
  MessageSquare,
  Settings,
  ShieldCheck,
  Store,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { TranslationKey } from "@/lib/i18n";

/**
 * One navigation model for every breakpoint (DESIGN.md §8).
 *
 * The phone bottom bar shows a short list; the tablet rail and the desktop
 * sidebar show the same items with their labels, so a destination is always
 * in the same place regardless of screen size.
 */

export interface NavItem {
  id: string;
  /** Route to navigate to. Omitted for items that trigger an action. */
  to?: string;
  /** Opens the feedback dialog instead of navigating. */
  action?: "feedback" | "admin";
  labelKey: TranslationKey;
  icon: typeof House;
  /** Only shown to admins. */
  adminOnly?: boolean;
  /** Only shown to class representatives (and admins). */
  crOnly?: boolean;
  /** Shown in the phone bottom bar. */
  inBottomBar?: boolean;
}

export interface NavGroup {
  /** Group heading; omitted on the phone. */
  labelKey?: TranslationKey;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "navMain",
    items: [
      { id: "home", to: "/", labelKey: "navHome", icon: House, inBottomBar: true },
      { id: "teachers", to: "/teachers", labelKey: "navTeachers", icon: UsersRound },
      { id: "right-now", to: "/right-now", labelKey: "navRightNow", icon: MapPinned },
    ],
  },
  {
    labelKey: "navUpdates",
    items: [
      { id: "updates", to: "/updates", labelKey: "navUpdates", icon: ClipboardCheck },
      { id: "cr", to: "/cr", labelKey: "navCr", icon: ClipboardCheck, crOnly: true },
    ],
  },
  {
    labelKey: "navShop",
    items: [{ id: "shop", to: "/shop", labelKey: "navShop", icon: Store, inBottomBar: true }],
  },
  {
    labelKey: "navYou",
    items: [
      { id: "profile", to: "/student", labelKey: "navProfile", icon: UserRound, inBottomBar: true },
      { id: "settings", to: "/settings", labelKey: "navSettings", icon: Settings },
      {
        id: "feedback",
        labelKey: "navFeedback",
        icon: MessageSquare,
        action: "feedback",
      },
    ],
  },
  {
    labelKey: "navAdmin",
    items: [
      {
        id: "admin",
        labelKey: "navAdmin",
        icon: ShieldCheck,
        action: "admin",
        adminOnly: true,
      },
    ],
  },
];

/** Flat list of every navigation item, used by the bottom bar. */
export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/**
 * The phone bottom bar.
 *
 * Feedback is deliberately left out: it opens a dialog rather than going
 * anywhere, and the bar now carries the AI drawer instead. It stays reachable
 * from the sidebar, the account centre and the error screens.
 */
export const BOTTOM_BAR_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => item.inBottomBar);

export function isNavItemVisible(
  item: NavItem,
  roles: { isAdmin: boolean; isCr: boolean },
): boolean {
  if (item.adminOnly && !roles.isAdmin) return false;
  if (item.crOnly && !roles.isCr && !roles.isAdmin) return false;
  return true;
}

/**
 * Whether a navigation item represents the current route.
 *
 * Two items can point at the same route ("Profile" and "Routine" both live on
 * /student). Only the item the user most likely meant is highlighted, so the
 * active state is never ambiguous.
 *
 * "Profile" owns /student and "Settings" owns the whole /settings tree, so
 * exactly one item is ever highlighted and Profile never competes with
 * Settings. Route items match on the path and any path below it.
 */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.id === "admin") return false;
  if (!item.to) return false;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}
