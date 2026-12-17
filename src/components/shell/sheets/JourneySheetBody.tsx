import { JourneyPanel } from "@/components/shell/JourneyPanel";
import { NowCard } from "@/components/shell/NowCard";
import type { Building } from "@/lib/campus-data";
import type { Journey, StudentProfile } from "@/lib/student";
import { useCallback, useRef } from "react";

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
  // The walking route lives in the journey panel below. The action in the
  // "now" card scrolls to it, so the button always lands the student on the
  // step-by-step route instead of leaving the sheet.
  const routeRef = useRef<HTMLDivElement>(null);
  const scrollToRoute = useCallback(() => {
    routeRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="space-y-4 pt-1">
      <NowCard profile={profile} onOpenJourney={scrollToRoute} />
      {journey && (
        <div ref={routeRef}>
          <JourneyPanel journey={journey} buildings={buildings} />
        </div>
      )}
    </div>
  );
}
