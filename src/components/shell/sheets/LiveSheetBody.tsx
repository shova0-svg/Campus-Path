import { LiveCampusList } from "@/components/shell/LiveCampusList";
import type { RoutineEntry } from "@/lib/routine";

interface Props {
  /** The classes running on campus right now. */
  live: RoutineEntry[];
}

/**
 * The body of the "live on campus" sheet.
 *
 * It reuses the existing `LiveCampusList`, so the content and its logic are
 * unchanged — only the place it lives is different.
 */
export function LiveSheetBody({ live }: Props) {
  return <LiveCampusList live={live} />;
}
