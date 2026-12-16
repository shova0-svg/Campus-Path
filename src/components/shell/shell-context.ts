import { createContext } from "react";
import type { BottomTabId } from "@/components/sohoj/BottomTabBar";

export interface ShellContextValue {
  /** The tab the phone bottom bar should highlight. */
  activeTab: BottomTabId;
}

export const ShellContext = createContext<ShellContextValue | null>(null);
