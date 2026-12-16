import { JourneyPanel } from "@/components/shell/JourneyPanel";
import { NowCard } from "@/components/shell/NowCard";
import type { Building } from "@/lib/campus-data";
import type { Journey, StudentProfile } from "@/lib/student";

interface Props {
  /** The student's saved class profile, or null when it is not set up. */
  profile: StudentProfile | null;
  /** The student's next-class journey, or null when there is no routine. */
  journey: Journey | null;
  /** Campus buildings, used to work out the walking route. */
  buildings: Building[];
}

/**
 * The body of the journey sheet.
 *
 * It reuses the existing `NowCard` and `JourneyPanel`, so the content and
 * their logic are unchanged — only the place they live is different.
 */
export function JourneySheetBody({ profile, journey, buildings }: Props) {
  return (
    <div className="space-y-4 pt-1">
      <NowCard profile={profile} />
      {journey && <JourneyPanel journey={journey} buildings={buildings} />}
    </div>
  );
}
