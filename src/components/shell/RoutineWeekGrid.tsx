import { useEffect, useMemo, useState } from "react";
import { DoorOpen } from "lucide-react";
import {
  DAYS,
  PERIODS,
  PERIOD_TIMES,
  format12,
  periodMinutes,
  resolveBlock,
  type Block,
  type Day,
  type Routine,
  type Shift,
} from "@/lib/routine";
import { cn } from "@/lib/utils";

interface Props {
  routine: Routine;
  /** Dhaka wall-clock minute of "now", or null when it is not known yet. */
  nowMinute: number | null;
  /** The Dhaka weekday of "now", used to highlight today's column. */
  today: Day | null;
  /** Called when a class cell is activated. */
  onSelectBlock?: (block: Block) => void;
}

/** The height of one period row, in pixels. */
const ROW_HEIGHT = 54;

/**
 * The desktop week grid (DESIGN.md §11.2).
 *
 * Days are columns and time is the vertical axis, so a class block sits at
 * its real position and a "now" line can run across the whole grid. The day
 * list stays available on a phone, where a seven-column grid would be
 * unreadable.
 *
 * The body is a CSS grid with one row per period, so a merged block (P1-3 is
 * one class) spans its rows instead of leaving gaps.
 *
 * Every time-dependent value comes from the `nowMinute` prop, and the now
 * line only appears once the client has mounted, so the server-rendered
 * markup and the first client render match (DESIGN.md §13).
 */
export function RoutineWeekGrid({ routine, nowMinute, today, onSelectBlock }: Props) {
  const shift = routine.shift as Shift;

  // The now-line depends on the clock, so it only appears once the client
  // has mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The time axis covers every period of the shift, so the grid is a true
  // time chart rather than a table of equal rows.
  const axis = useMemo(
    () =>
      PERIODS.map((period) => ({
        period,
        start: periodMinutes(period, false, shift),
        end: periodMinutes(period, true, shift),
      })),
    [shift],
  );

  const axisStart = axis[0]!.start;
  const axisEnd = axis[axis.length - 1]!.end;
  const span = Math.max(1, axisEnd - axisStart);

  // The now-line only shows while the day is actually in progress.
  const showNowLine =
    mounted &&
    nowMinute !== null &&
    today !== null &&
    nowMinute >= axisStart &&
    nowMinute <= axisEnd;

  const minutesToPercent = (minute: number) => ((minute - axisStart) / span) * 100;

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Week grid / সাপ্তাহিক গ্রিড</h2>
          <p className="font-bangla text-xs text-muted-foreground">
            সময় অনুযায়ী সাজানো সপ্তাহ — আজকের দিন হাইলাইট করা
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          {PERIOD_TIMES[shift][1].split("-")[0]} – {PERIOD_TIMES[shift][7].split("-")[1]}
        </span>
      </div>

      <div className="shell-scroll overflow-x-auto">
        <div className="relative min-w-[900px]">
          {/* Column headers */}
          <div className="sticky top-0 z-20 flex border-b border-border bg-card/95 backdrop-blur">
            <div className="w-16 shrink-0 border-r border-border px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Time
            </div>
            {DAYS.map((day) => (
              <div
                key={day}
                className={cn(
                  "flex-1 border-r border-border px-2 py-2 text-center text-xs font-semibold last:border-r-0",
                  day === today ? "bg-primary-soft text-primary" : "text-foreground",
                )}
              >
                {day}
                {day === today && (
                  <span className="ml-1 text-[9px] font-bold uppercase">Today</span>
                )}
              </div>
            ))}
          </div>

          {/* The grid body: one row per period, one column per day. */}
          <div
            className="relative grid"
            style={{
              gridTemplateColumns: `4rem repeat(${DAYS.length}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${PERIODS.length}, ${ROW_HEIGHT}px)`,
            }}
          >
            {/* The time axis */}
            {axis.map((row, index) => (
              <div
                key={`axis-${row.period}`}
                className="border-b border-r border-border px-1.5 py-1 text-center text-[9px] leading-tight text-muted-foreground"
                style={{ gridColumn: 1, gridRow: index + 1 }}
              >
                <span className="block font-semibold">P{row.period}</span>
                <span className="block">{format12(row.start)}</span>
              </div>
            ))}

            {/* The class blocks. A merged block spans its periods. */}
            {DAYS.map((day, dayIndex) => {
              const column = dayIndex + 2;
              const dayBlocks = routine.blocks.filter((b) => b.day === day);

              return (
                <div
                  key={day}
                  className={cn(
                    "border-b border-r border-border last:border-r-0",
                    day === today && "bg-primary-soft/30",
                  )}
                  style={{
                    gridColumn: column,
                    gridRow: `1 / ${PERIODS.length + 1}`,
                    // A subgrid so the blocks inside line up with the rows.
                    display: "grid",
                    gridTemplateRows: "subgrid",
                    gridTemplateColumns: "subgrid",
                  }}
                >
                  {dayBlocks.map((block) => {
                    const resolved = resolveBlock(routine, block);
                    const isRunning =
                      mounted &&
                      nowMinute !== null &&
                      day === today &&
                      nowMinute >= resolved.startMinute &&
                      nowMinute < resolved.endMinute;
                    const startRow = PERIODS.indexOf(block.startPeriod) + 1;
                    const rowSpan = block.endPeriod - block.startPeriod + 1;

                    return (
                      <button
                        key={`${block.day}-${block.startPeriod}-${block.subjectCode}`}
                        type="button"
                        onClick={() => onSelectBlock?.(block)}
                        // The visible text of this button is the acronym and
                        // the code — with no space between them, because they
                        // are two adjacent elements — plus the room when the
                        // subject takes a single period.
                        //
                        // The accessible name has to contain that visible
                        // text exactly. An `aria-label` that spells it
                        // differently, or that leaves it out, is the
                        // `label-content-name-mismatch` axe rule. The extra
                        // context goes after the visible words.
                        aria-label={
                          rowSpan === 1
                            ? `${resolved.subject.acronym}${resolved.subject.code} ${block.room}, ${resolved.subject.name}, ${resolved.time12}`
                            : `${resolved.subject.acronym}${resolved.subject.code}, ${resolved.subject.name}, room ${block.room}, ${resolved.time12}`
                        }
                        className={cn(
                          "m-0.5 flex flex-col items-start justify-start overflow-hidden rounded-lg px-1.5 py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          isRunning
                            ? "bg-emerald text-emerald-foreground"
                            : "bg-primary-soft hover:bg-primary-soft/70",
                          !onSelectBlock && "cursor-default",
                        )}
                        style={{
                          gridColumn: 1,
                          gridRow: `${startRow} / span ${rowSpan}`,
                        }}
                      >
                        <span
                          className={cn(
                            "w-full truncate text-[10px] font-bold leading-tight",
                            isRunning ? "text-emerald-foreground" : "text-primary",
                          )}
                        >
                          {resolved.subject.acronym}
                        </span>
                        <span
                          className={cn(
                            "w-full truncate font-mono text-[9px] leading-tight",
                            isRunning ? "text-emerald-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {resolved.subject.code}
                        </span>
                        {rowSpan === 1 && (
                          <span
                            className={cn(
                              "mt-0.5 flex items-center gap-0.5 truncate text-[9px] font-semibold leading-tight",
                              isRunning ? "text-emerald-foreground/90" : "text-emerald",
                            )}
                          >
                            <DoorOpen className="size-2.5 shrink-0" /> {block.room}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* The now-line, drawn across every day column. */}
            {showNowLine && (
              <div
                className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                style={{ top: `${minutesToPercent(nowMinute)}%` }}
                aria-hidden="true"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-destructive" />
                <span className="h-0.5 flex-1 bg-destructive" />
                <span className="ml-1 shrink-0 rounded-full bg-destructive px-1.5 py-0.5 text-[9px] font-bold text-destructive-foreground">
                  now
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
