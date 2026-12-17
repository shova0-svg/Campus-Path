/**
 * The Home detail panels.
 *
 * The open sheet lives in the URL as a `?panel=` search param, so the phone
 * Back button closes the sheet instead of leaving Home, and a panel can be
 * shared or reloaded. Only the known panels are accepted — any other value is
 * ignored, so a stray or hostile value never reaches a sheet.
 */

import { isRoutineDay, type Day } from "@/lib/routine-day";

export const PANEL_IDS = [
  "journey",
  "live",
  "notices",
  "places",
  "map",
  "routine",
  "building",
  "route",
] as const;

export type PanelId = (typeof PANEL_IDS)[number];

const PANEL_SET = new Set<string>(PANEL_IDS);

/** Whether a string names one of the Home detail panels. */
export function isPanelId(value: unknown): value is PanelId {
  return typeof value === "string" && PANEL_SET.has(value);
}

/**
 * The building a building panel shows.
 *
 * The building id is a plain slug such as "academic", so only letters,
 * digits and dashes are accepted. Anything else is dropped, so a hostile
 * value never reaches a lookup.
 */
export function isBuildingId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]*$/i.test(value);
}

/**
 * The room a building panel highlights.
 *
 * A room code is a plain number such as "1302", so only digits and short
 * dashes are accepted. Anything else is dropped, so a hostile value never
 * reaches a lookup.
 */
export function isRoomCode(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{1,4}[a-z]?$/i.test(value);
}

/**
 * The checkpoint a route starts from.
 *
 * A checkpoint id is a slug such as "rpi-academic", so only letters, digits
 * and dashes are accepted.
 */
export function isStartId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]*$/i.test(value);
}

/**
 * The search params the home route accepts.
 *
 * An unknown `panel` value is dropped rather than passed through.
 */
export function validateHomeSearch(search: Record<string, unknown>): {
  panel?: PanelId;
  building?: string;
  room?: string;
  start?: string;
  day?: Day;
} {
  const panel = search["panel"];
  const building = search["building"];
  const room = search["room"];
  const start = search["start"];
  const day = search["day"];
  const next: {
    panel?: PanelId;
    building?: string;
    room?: string;
    start?: string;
    day?: Day;
  } = {};
  if (isPanelId(panel)) next.panel = panel;
  if (isBuildingId(building)) next.building = building;
  if (isRoomCode(room)) next.room = room;
  if (isStartId(start)) next.start = start;
  // An unknown day is dropped, so the screen falls back to today instead of
  // rendering an empty schedule.
  if (isRoutineDay(day)) next.day = day;
  return next;
}
