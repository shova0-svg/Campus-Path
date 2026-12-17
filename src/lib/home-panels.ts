/**
 * The Home detail panels.
 *
 * The open sheet lives in the URL as a `?panel=` search param, so the phone
 * Back button closes the sheet instead of leaving Home, and a panel can be
 * shared or reloaded. Only the known panels are accepted — any other value is
 * ignored, so a stray or hostile value never reaches a sheet.
 */

import { isRoutineDay, type Day } from "@/lib/routine-day";

export const PANEL_IDS = ["journey", "live", "notices", "places", "map", "routine"] as const;

export type PanelId = (typeof PANEL_IDS)[number];

const PANEL_SET = new Set<string>(PANEL_IDS);

/** Whether a string names one of the Home detail panels. */
export function isPanelId(value: unknown): value is PanelId {
  return typeof value === "string" && PANEL_SET.has(value);
}

/**
 * The search params the home route accepts.
 *
 * An unknown `panel` value is dropped rather than passed through.
 */
export function validateHomeSearch(search: Record<string, unknown>): {
  panel?: PanelId;
  day?: Day;
} {
  const panel = search["panel"];
  const day = search["day"];
  const next: { panel?: PanelId; day?: Day } = {};
  if (isPanelId(panel)) next.panel = panel;
  // An unknown day is dropped, so the screen falls back to today instead of
  // rendering an empty schedule.
  if (isRoutineDay(day)) next.day = day;
  return next;
}
