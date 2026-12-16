import { Bell, CalendarClock, Info, Moon, Pencil } from "lucide-react";
import type { ReactNode } from "react";

export interface AccountNavItem {
  /** The route path this item opens. */
  to: string;
  icon: ReactNode;
  label: string;
  /** A short line under the label. */
  hint?: string;
}

/** The settings rows, in the order they appear in the Account Center. */
export const ACCOUNT_NAV_ITEMS: AccountNavItem[] = [
  { to: "/settings/profile", icon: <Pencil className="size-4" />, label: "Edit profile" },
  { to: "/settings/class", icon: <CalendarClock className="size-4" />, label: "Class info" },
  { to: "/settings/notifications", icon: <Bell className="size-4" />, label: "Notifications" },
  { to: "/settings/appearance", icon: <Moon className="size-4" />, label: "Appearance" },
  { to: "/settings/about", icon: <Info className="size-4" />, label: "About" },
];
