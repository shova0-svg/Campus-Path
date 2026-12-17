import { Clock3, DoorOpen, Footprints, MapPin, Timer } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { countdownText, routineCountdown } from "@/lib/routine-countdown";
import { matchRoutine, type StudentProfile } from "@/lib/student";

interface Props {
  /** The student's saved class profile; null when it has not been set up yet. */
  profile: StudentProfile | null;
  /**
   * Opens the walking route.
   *
   * On Home this opens the journey sheet (`?panel=journey`). Inside the
   * journey sheet itself there is nothing left to open, so the action is
   * hidden there.
   */
  onOpenJourney?: () => void;
}

/**
 * The NOW card on Home (DESIGN.md §11.1).
 *
 * The primary card of the home screen: what is running right now, what comes
 * next, and how long is left. It reads the live clock, so the countdown only
 * ticks on the client and never causes an SSR/hydration mismatch.
 */
export function NowCard({ profile, onOpenJourney }: Props) {
  const now = useNow(1000);
  const routine = profile ? matchRoutine(profile) : null;

  if (!profile || !routine) {
    return (
      <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="bg-hero px-5 py-5 text-primary-foreground">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald">
            <Clock3 className="size-3.5" /> Right now
          </p>
          <p className="font-bangla mt-1 text-xs text-primary-foreground/75">এখন কী চলছে</p>
        </div>
        <p className="p-5 text-sm text-muted-foreground">
          আপনার ক্লাস সেট করলে এখন কোন ক্লাস চলছে তা এখানে দেখা যাবে।
        </p>
      </section>
    );
  }

  const state = routineCountdown(routine, now);

  return (
    <section className="animate-rise overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
      <div className="bg-hero px-5 py-5 text-primary-foreground">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald">
          <Clock3 className="size-3.5" /> Right now
        </p>
        <p className="font-bangla mt-1 text-xs text-primary-foreground/75">এখন কী চলছে</p>
      </div>

      <div className="divide-y divide-border">
        {state.current ? (
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald">
                  এখন চলছে / Now running
                </p>
                <p className="mt-1 truncate text-lg font-semibold leading-tight">
                  {state.current.subject.name}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {state.current.subject.teacher}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-soft px-2.5 py-1 text-[10px] font-bold text-emerald">
                {state.current.time12}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                <DoorOpen className="size-3.5" /> Room {state.current.block.room}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                <Timer className="size-3.5" />
                {countdownText(state.endsInMs, "ends")}
              </span>
            </div>

            {/* Progress through the running class. */}
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald transition-[width] duration-1000"
                style={{ width: `${Math.round(state.progress * 100)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {state.kind === "no-classes"
                ? "আজ কোনো ক্লাস নেই / No classes today"
                : "এখন ক্লাস নেই / No class right now"}
            </p>
            {state.next && (
              <p className="mt-1.5 text-sm text-muted-foreground">
                পরের ক্লাস{" "}
                <span className="font-semibold text-foreground">{state.next.subject.name}</span> —{" "}
                {state.next.time12}
              </p>
            )}
          </div>
        )}

        {state.next && (
          <div className="bg-primary-soft/40 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                  পরবর্তী ক্লাস / Next class
                </p>
                <p className="mt-1 truncate text-base font-semibold leading-tight">
                  {state.next.subject.name}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {state.next.subject.teacher}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-primary">
                {state.next.time12}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-primary">
                <MapPin className="size-3.5" /> Room {state.next.block.room}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-primary">
                <Footprints className="size-3.5" /> {countdownText(state.startsInMs, "starts")}
              </span>
            </div>
          </div>
        )}
      </div>

      {onOpenJourney ? (
        <button
          type="button"
          onClick={onOpenJourney}
          className="flex w-full items-center justify-between gap-2 border-t border-border bg-muted/30 px-5 py-3 text-left text-xs font-semibold text-primary hover:bg-muted/50"
        >
          ধাপে ধাপে দেখুন / See the walking route
        </button>
      ) : null}
    </section>
  );
}
