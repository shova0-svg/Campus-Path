import { createContext, useContext } from "react";
import type { BottomTabId } from "@/components/sohoj/BottomTabBar";

export interface ShellContextValue {
  /** The tab the phone bottom bar should highlight. */
  activeTab: BottomTabId;
}

export const ShellContext = createContext<ShellContextValue | null>(null);

/** Reads the active bottom-tab id. */
export function useShell(): ShellContextValue {
  return useContext(ShellContext) ?? { activeTab: "home" };
}
