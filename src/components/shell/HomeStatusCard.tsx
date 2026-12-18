import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  ChevronRight,
  Clock3,
  DoorOpen,
  Footprints,
  MapPin,
  Timer,
} from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { bnNumber, routineCountdown } from "@/lib/routine-countdown";
import { matchRoutine, type StudentProfile } from "@/lib/student";
import { cn } from "@/lib/utils";

interface Props {
  /** The student's saved class profile; null when it is not set up yet. */
  profile: StudentProfile | null;
  /** The time to leave for the next class, when the journey knows it. */
  leaveAt: string | null;
  /** The walking time to the next class, in minutes. */
  walkMinutes: number | null;
  /** Opens the journey sheet, which carries the walking route. */
  onOpenJourney: () => void;
  /**
   * The clock, for tests. Production uses the shared ticking clock; a test
   * injects a fixed instant so each state can be exercised deterministically.
   */
  now?: Date;
  /** Extra classes for the card itself, so a layout can place it in a grid. */
  className?: string;
}

/**
 * The one status card on Home (DESIGN.md §11.1).
 *
 * It shows a single state at a time — running, next, done, no classes today —
 * and opens the journey sheet when tapped. Everything time-dependent is
 * computed after mount, so the server-rendered markup and the first client
 * render match and there is no hydration mismatch.
 */
export function HomeStatusCard({
  profile,
  leaveAt,
  walkMinutes,
  onOpenJourney,
  now: injectedNow,
  className,
}: Props) {
  // The clock ticks once a second so the countdown stays live. The hook is
  // shared, so this reuses the app's single interval. A test injects its own.
  const tick = useNow(1000);
  const now = injectedNow ?? tick;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const routine = useMemo(() => (profile ? matchRoutine(profile) : null), [profile]);

  // The countdown needs the clock, so it is only computed once mounted.
  const state = useMemo(
    () => (mounted && routine ? routineCountdown(routine, now) : null),
    [mounted, routine, now],
  );

  if (!profile || !routine) {
    return (
      <section
        className={cn(
          "rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]",
          className,
        )}
      >
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <CalendarDays className="size-4 text-primary" /> আপনার ক্লাস প্রোফাইল / Your class profile
        </p>
        <p className="mt-2 text-sm font-medium">ক্লাস প্রোফাইল সেট করলে আজকের ক্লাস দেখতে পাবেন</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Add your class profile and Home will show what is running right now.
        </p>
        <Link
          to="/student"
          className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          ক্লাস প্রোফাইল সেট করুন <ChevronRight className="size-4" />
        </Link>
      </section>
    );
  }

  // Before the mount the card shows a fixed-height skeleton, so the layout
  // does not jump and no time-dependent text reaches the server markup.
  if (!state) {
    return (
      <section
        className={cn(
          "rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]",
          className,
        )}
        aria-hidden="true"
      >
        <div className="h-3 w-24 rounded-full bg-muted" />
        <div className="mt-3 h-5 w-3/4 rounded-full bg-muted" />
        <div className="mt-3 h-8 w-2/3 rounded-full bg-muted" />
        <div className="mt-4 h-1.5 w-full rounded-full bg-muted" />
      </section>
    );
  }

  const { kind, current, next } = state;
  // "Leave at" only appears when the journey actually knows it.
  const leaveLabel = next ? leaveAt : null;

  const ariaLabel = current
    ? `Now: ${current.subject.name}, room ${current.block.room}. Open the journey.`
    : next
      ? `Next class: ${next.subject.name}, room ${next.block.room}. Open the journey.`
      : kind === "no-classes"
        ? "No classes today. Open the journey."
        : "All classes are done for today. Open the journey.";

  return (
    <section
      className={cn(
        "rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {/* From a laptop up the card is the full width of the column, so it
          lays its content out as a row: the state on the left, the one
          action on the right. Stacked, a short state — "no classes today" —
          left a wide box with two lines of text and nothing else in it. */}
      <button
        type="button"
        onClick={onOpenJourney}
        aria-label={ariaLabel}
        className="block w-full p-5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.995] lg:flex lg:items-center lg:gap-8 lg:p-6"
      >
        <div className="lg:min-w-0 lg:flex-1">
          {current ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald">
                    এখন চলছে / Now
                  </p>
                  <p className="mt-1 truncate text-lg font-semibold leading-tight lg:text-2xl">
                    {current.subject.name}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                  {current.time12}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                  <DoorOpen className="size-3.5" /> Room {current.block.room}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-soft px-2.5 py-1 text-xs font-semibold text-emerald">
                  <Timer className="size-3.5" />
                  শেষ হতে {bnNumber(Math.floor(state.endsInMs / 60_000))} মিনিট বাকি
                </span>
              </div>

              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald transition-[width] duration-1000"
                  style={{ width: `${Math.round(state.progress * 100)}%` }}
                />
              </div>
            </>
          ) : next ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                    পরের ক্লাস / Next
                  </p>
                  <p className="mt-1 truncate text-lg font-semibold leading-tight lg:text-2xl">
                    {next.subject.name}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                  {next.time12}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                  <DoorOpen className="size-3.5" /> Room {next.block.room}
                </span>
                {/* From a laptop up the time already sits in the pill beside
                    the subject, so repeating it in the chip row says it twice. */}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground lg:hidden">
                  <Clock3 className="size-3.5" /> {next.time12}
                </span>
              </div>

              {leaveLabel && (
                <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-emerald">
                  <Footprints className="size-3.5" /> Leave at {leaveLabel}
                  {walkMinutes !== null && ` · ${walkMinutes} min walk`}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {kind === "no-classes"
                  ? "আজ ক্লাস নেই / No classes today"
                  : "আজকের ক্লাস শেষ / All done"}
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {kind === "no-classes"
                  ? "আজ কোনো ক্লাস নেই — পরের ক্লাসের দিন দেখুন।"
                  : "আজকের সব ক্লাস শেষ হয়ে গেছে।"}
              </p>
            </>
          )}
        </div>

        <p className="mt-4 flex items-center gap-1 text-[11px] font-semibold text-primary lg:mt-0 lg:shrink-0 lg:text-xs">
          <MapPin className="size-3.5" /> ধাপে ধাপে দেখুন / See the walking route
          <ChevronRight className="size-3.5" />
        </p>
      </button>
    </section>
  );
}
