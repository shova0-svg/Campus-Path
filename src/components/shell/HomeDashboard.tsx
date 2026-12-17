import { Link } from "@tanstack/react-router";
import { BellRing, ChevronRight } from "lucide-react";
import { JourneyPanel } from "@/components/shell/JourneyPanel";
import { LiveCampusList } from "@/components/shell/LiveCampusList";
import { NowCard } from "@/components/shell/NowCard";
import { QuickActions } from "@/components/shell/QuickActions";
import { TodayTimeline } from "@/components/shell/TodayTimeline";
import type { Building } from "@/lib/campus-data";
import type { ClassUpdate } from "@/lib/class-updates";
import type { RoutineEntry } from "@/lib/routine";
import type { Journey, StudentProfile } from "@/lib/student";

interface Props {
  /** The student's saved class profile, or null when it has not been set up. */
  profile: StudentProfile | null;
  /** The student's next-class journey, or null when there is no routine. */
  journey: Journey | null;
  /** Campus buildings, used to work out the walking route. */
  buildings: Building[];
  /** Classes running on campus right now. */
  live: RoutineEntry[];
  /** The student's class updates. */
  updates: ClassUpdate[];
  /** How many updates have not been read yet. */
  unreadCount: number;
  /** The full institute routines, used for today's timeline fallback. */
  /** Opens the journey sheet, which carries the walking route. */
  onOpenJourney: () => void;
}

/**
 * The signed-in Home dashboard (DESIGN.md §11.1).
 *
 * On a phone this is a single stack: NOW, journey, today's routine, updates,
 * the live list and the quick actions. On a laptop and wider it becomes a
 * two-column grid — the primary column carries the NOW card, the journey, the
 * routine timeline and the quick actions, while the side column carries the
 * class updates, the live-campus list and the quick actions.
 */
export function HomeDashboard({
  profile,
  journey,
  buildings,
  live,
  updates,
  unreadCount,
  onOpenJourney,
}: Props) {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
      {/* The primary column. `min-w-0` lets the horizontally scrolling routine
          strip shrink instead of forcing the grid track wider than the screen. */}
      <div className="min-w-0 space-y-5">
        <NowCard profile={profile} onOpenJourney={onOpenJourney} />

        {journey && <JourneyPanel journey={journey} buildings={buildings} />}

        <TodayTimeline routine={journey?.routine ?? null} />

        {/* The quick actions sit in the primary column on a phone and move to
            the side column on a laptop, so they are rendered once each. */}
        <div className="xl:hidden">
          <QuickActions />
        </div>
      </div>

      {/* The side column. */}
      <div className="min-w-0 space-y-5">
        <section className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <BellRing className="size-4 text-primary" /> ক্লাস আপডেট / Class updates
            </h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">
                {unreadCount} new
              </span>
            )}
          </div>

          {updates.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              নতুন কোনো আপডেট নেই / No new updates.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {updates.slice(0, 3).map((u) => (
                <li key={u.id} className="flex items-start gap-2 text-xs">
                  <span
                    className={`mt-0.5 size-2 shrink-0 rounded-full ${u.urgent ? "bg-destructive" : "bg-primary"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{u.title}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <Link
            to="/updates"
            className="mt-3 flex items-center gap-0.5 text-[11px] font-semibold text-primary hover:underline"
          >
            সব দেখুন / See all <ChevronRight className="size-3.5" />
          </Link>
        </section>

        <LiveCampusList live={live} />

        <div className="hidden xl:block">
          <QuickActions />
        </div>
      </div>
    </div>
  );
}
