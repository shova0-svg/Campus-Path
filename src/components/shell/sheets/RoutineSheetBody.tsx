import { RoutineView } from "@/components/sohoj/RoutineView";
import type { Teacher } from "@/lib/teachers";
import { parseShift, type StudentProfile } from "@/lib/student";
import type { Day } from "@/lib/routine-day";

interface Props {
  /** The signed-in student's class profile, when there is one. */
  profile: StudentProfile | null;
  /** The institute being viewed. */
  instituteId: string;
  /** Whether the viewer may switch between institutes. */
  isSuper: boolean;
  /** The teachers of the institute, for the routine's teacher column. */
  teachers: Teacher[];
  /** Called when a room in the routine is picked. */
  onSelectRoom?: (room: string) => void;
  /** The day the routine shows, from the URL (`?day=Sun`). */
  selectedDay?: Day;
  /** Called when the student picks another day. */
  onSelectDay?: (day: Day) => void;
}

/**
 * The body of the "today's routine" sheet.
 *
 * It reuses the existing `RoutineView`, so the routine grid, the semester
 * and shift picker and the subject table are unchanged — only the place they
 * live is different.
 *
 * The routine used to be a tab inside the Home page. It has no route of its
 * own, so the tile opens it in a sheet instead.
 */
export function RoutineSheetBody({
  profile,
  instituteId,
  isSuper,
  teachers,
  onSelectRoom,
  selectedDay,
  onSelectDay,
}: Props) {
  return (
    <RoutineView
      profileSemester={profile?.semester ?? null}
      // The stored shift may be a legacy text value such as "Morning"; the
      // shared parser turns it into the number the routine is keyed by.
      profileShift={parseShift(profile?.shift)}
      instituteId={instituteId}
      isSuper={isSuper}
      teachers={teachers}
      {...(onSelectRoom ? { onSelectRoom } : {})}
      {...(selectedDay ? { selectedDay } : {})}
      {...(onSelectDay ? { onSelectDay } : {})}
    />
  );
}
