import { Link } from "@tanstack/react-router";
import { DoorOpen, Users } from "lucide-react";
import type { RoutineEntry } from "@/lib/routine";

interface Props {
  /** The classes running on campus right now. */
  live: RoutineEntry[];
  /** Link target for the "Right now" screen. */
  moreHref?: string;
}

/**
 * The live-campus list on Home (DESIGN.md §11.1).
 *
 * A compact list of the classes that are running across campus right now, so
 * a student can tell whether the place they are heading to is busy.
 */
export function LiveCampusList({ live, moreHref = "/right-now" }: Props) {
  if (live.length === 0) {
    return (
      <section className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Users className="size-4 text-emerald" /> এখন ক্যাম্পাসে / Live on campus
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          এখন কোনো ক্লাস চলছে না / No classes are running right now.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Users className="size-4 text-emerald" /> এখন ক্যাম্পাসে / Live on campus
        </h2>
        <span className="shrink-0 rounded-full bg-emerald-soft px-2.5 py-1 text-[10px] font-bold text-emerald">
          {live.length} live
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {live.slice(0, 6).map((e) => (
          <li key={e.id} className="flex items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-soft text-emerald">
              <DoorOpen className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">{e.subject}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                Room {e.room} · {e.teacher}
              </span>
            </span>
            <span className="shrink-0 text-[10px] font-semibold text-muted-foreground">
              {e.time}
            </span>
          </li>
        ))}
      </ul>

      {live.length > 6 && (
        <Link
          to={moreHref}
          className="mt-3 block text-[11px] font-semibold text-primary hover:underline"
        >
          + {live.length - 6} more classes running
        </Link>
      )}
    </section>
  );
}
