import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronRight, DoorOpen } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { blocksForDay, dhakaNow, format12, type ResolvedBlock, type Routine } from "@/lib/routine";
import { cn } from "@/lib/utils";

interface Props {
  /** The student's matched routine, or null when it has not been set up. */
  routine: Routine | null;
  /** Link target for the full routine screen. */
  moreHref?: string;
}

/**
 * Today's routine as a horizontal timeline (DESIGN.md §11.1).
 *
 * The Home screen shows only today, so this is a compact strip of the day's
 * classes with the current one marked. The full week lives on the Routine
 * screen.
 */
export function TodayTimeline({ routine, moreHref = "/?view=routine" }: Props) {
  const now = useNow(30_000);
  const { day, minute } = dhakaNow(now);

  const blocks = useMemo<ResolvedBlock[]>(() => {
    if (!routine || !day) return [];
    return blocksForDay(routine, day);
  }, [routine, day]);

  if (!routine || blocks.length === 0) {
    return null;
  }

  const running = blocks.find((b) => minute >= b.startMinute && minute < b.endMinute) ?? null;

  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <CalendarDays className="size-4 shrink-0 text-primary" />
            <span className="truncate">আজকের রুটিন / Today's routine</span>
          </h2>
          <p className="font-bangla mt-0.5 truncate text-[11px] text-muted-foreground">
            {blocks.length}টি ক্লাস · {routine.title}
          </p>
        </div>
        <Link
          to={moreHref}
          className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
        >
          সব দেখুন <ChevronRight className="size-3.5" />
        </Link>
      </div>

      <ol className="flex gap-2 overflow-x-auto px-5 pb-5 [scrollbar-width:none]">
        {blocks.map((b) => {
          const isRunning = running?.block === b.block;
          const isPast = minute >= b.endMinute;
          return (
            <li
              key={`${b.block.day}-${b.block.startPeriod}-${b.block.subjectCode}`}
              className="shrink-0"
            >
              <Link
                to={moreHref}
                className={cn(
                  "flex w-36 flex-col gap-1 rounded-2xl border p-3 transition-colors",
                  isRunning
                    ? "border-emerald bg-emerald-soft"
                    : isPast
                      ? "border-border bg-muted/40 opacity-70"
                      : "border-border bg-card hover:border-primary/40",
                )}
              >
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wide",
                    isRunning ? "text-emerald" : "text-muted-foreground",
                  )}
                >
                  {isRunning ? "এখন চলছে" : format12(b.startMinute)}
                </span>
                <span className="truncate text-xs font-semibold">{b.subject.name}</span>
                <span className="flex items-center gap-1 truncate text-[10px] text-muted-foreground">
                  <DoorOpen className="size-3 shrink-0" /> {b.block.room}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
