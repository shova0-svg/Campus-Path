import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  ExternalLink,
  Flag,
  Mail,
  Phone,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/shell/ResponsiveSheet";
import { Input } from "@/components/ui/input";
import {
  groupTeachers,
  phoneHref,
  searchTeachers,
  allTeachers,
  TEACHER_SOURCE,
  TEACHERS,
  teacherId,
  type Teacher,
  type TeacherStore,
} from "@/lib/teachers";
import { teachersResource } from "@/lib/resources";
import { openFeedback } from "@/lib/feedback";
import { scheduleByTeacherId } from "@/lib/routine-teachers";
import { format12 } from "@/lib/routine";
import type { TeacherSchedule } from "@/lib/routine-teachers";
import { cn } from "@/lib/utils";

interface Props {
  instituteName: string;
}

/** The full weekday names, for the schedule list. */
const DAY_NAMES: Record<string, string> = {
  Sun: "Sunday",
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
};

/**
 * The Teachers directory (DESIGN.md §11.4).
 *
 * A phone gets the search field, the filter chips and a single column of
 * cards. A laptop and wider get a search + filter sidebar on the left and the
 * results in a three-column grid on the right; tapping a teacher opens a side
 * sheet with their contact details and their weekly schedule.
 */
export function TeacherDirectory({ instituteName }: Props) {
  // Start empty so SSR and the first client render match; fill from cache after mount.
  const [store, setStore] = useState<TeacherStore>({});
  const [query, setQuery] = useState("");
  const [activeDepartment, setActiveDepartment] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () =>
      setStore(
        teachersResource.get().reduce<TeacherStore>((acc, t) => {
          const id = t.instituteId ?? "rpi";
          (acc[id] ??= []).push(t);
          return acc;
        }, {}),
      );
    refresh();
    return teachersResource.subscribe(refresh);
  }, []);

  const teachers = useMemo(() => allTeachers(store), [store]);
  const directory = useMemo(
    () => [...new Map([...TEACHERS, ...teachers].map((t) => [teacherId(t), t])).values()],
    [teachers],
  );
  const schedules = useMemo(() => scheduleByTeacherId(directory), [directory]);
  const allGroups = useMemo(() => groupTeachers(teachers), [teachers]);
  const results = useMemo(() => searchTeachers(teachers, query), [teachers, query]);
  const groups = useMemo(() => groupTeachers(results), [results]);
  const shown = activeDepartment ? groups.filter((g) => g.key === activeDepartment) : groups;

  // The teacher whose detail side sheet is open.
  const selected = useMemo(
    () => directory.find((t) => teacherId(t) === selectedId) ?? null,
    [directory, selectedId],
  );

  function clearFilters() {
    setQuery("");
    setActiveDepartment(null);
  }

  const filterPanel = (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveDepartment(null);
          }}
          placeholder="নাম, পদবি, ইমেইল বা রুম খুঁজুন…"
          aria-label="Search teachers"
          className="h-11 rounded-xl pl-10"
        />
      </div>

      <div>
        <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          বিভাগ / Department
        </p>
        <ul className="mt-2 space-y-1">
          <li>
            <FilterButton
              active={!activeDepartment}
              onClick={() => setActiveDepartment(null)}
              label="সব / All"
              count={results.length}
            />
          </li>
          {allGroups.map((g) => (
            <li key={g.key}>
              <FilterButton
                active={activeDepartment === g.key}
                onClick={() => setActiveDepartment(g.key)}
                label={g.key.replace(/-/g, " ")}
                count={g.teachers.length}
              />
            </li>
          ))}
        </ul>
      </div>

      {(query || activeDepartment) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={clearFilters}
          className="w-full text-muted-foreground"
        >
          <X /> ফিল্টার মুছুন / Clear filters
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild className="-ml-2 min-h-11 text-muted-foreground">
          <Link to="/">
            <ArrowLeft /> Back to home
          </Link>
        </Button>
        <Button variant="ghost" size="sm" asChild className="min-h-11">
          <a href={TEACHER_SOURCE} target="_blank" rel="noopener noreferrer">
            Source <ExternalLink className="size-3.5" />
          </a>
        </Button>
      </div>

      <section className="animate-rise overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="bg-hero px-5 py-5 text-primary-foreground">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald">
            <UserRound className="size-3.5" /> Faculty directory
          </p>
          <h1 className="mt-1 font-display text-xl font-semibold">শিক্ষকবৃন্দ</h1>
          <p className="mt-1 text-xs text-primary-foreground/75">
            {instituteName} · {teachers.length} teachers · {allGroups.length} departments
          </p>
        </div>

        {/* On a phone the search and the filters stack above the results. */}
        <div className="p-4 lg:hidden">{filterPanel}</div>
      </section>

      {/* The desktop layout: the filter sidebar on the left, the results on
          the right. The sidebar is sticky so it stays in reach while the
          results scroll. */}
      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-4 rounded-3xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
            {filterPanel}
          </div>
        </aside>

        <div>
          {shown.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              কোনো শিক্ষক পাওয়া যায়নি।
            </p>
          ) : (
            <div className="space-y-5">
              {shown.map((group) => (
                <section key={group.key} className="space-y-2">
                  <div className="flex items-center gap-2 px-1">
                    <Building2 className="size-3.5 text-primary" />
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {group.label}
                    </h2>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                      {group.teachers.length}
                    </span>
                  </div>
                  <ul className="grid-cols-1 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {group.teachers.map((teacher) => (
                      <TeacherCard
                        key={teacherId(teacher)}
                        teacher={teacher}
                        schedule={schedules.get(teacherId(teacher))}
                        onOpen={() => setSelectedId(teacherId(teacher))}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* The teacher detail. On a phone it is a full-height bottom sheet; on a
          laptop it docks to the right edge. */}
      <ResponsiveSheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected ? selected.name : ""}
        sheetWidth="sm:max-w-md"
      >
        {selected && (
          <TeacherDetail teacher={selected} schedule={schedules.get(teacherId(selected))} />
        )}
      </ResponsiveSheet>
    </div>
  );
}

/** One department filter button in the sidebar. */
function FilterButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-semibold transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <span className="truncate capitalize">{label}</span>
      <span
        className={cn(
          "shrink-0 rounded-full px-1.5 py-0.5 text-[10px]",
          active ? "bg-primary-foreground/20" : "bg-muted",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function TeacherCard({
  teacher,
  schedule,
  onOpen,
}: {
  teacher: Teacher;
  schedule?: (TeacherSchedule & { routineName: string }) | undefined;
  onOpen: () => void;
}) {
  return (
    <li className="animate-rise relative flex gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-[var(--shadow-card)]">
      {teacher.photo ? (
        <img
          src={teacher.photo}
          alt={teacher.name}
          loading="lazy"
          className="pointer-events-none size-16 shrink-0 rounded-xl bg-muted object-cover"
        />
      ) : (
        <span className="pointer-events-none grid size-16 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <UserRound className="size-6" />
        </span>
      )}
      <div className="relative z-10 min-w-0 flex-1 pointer-events-none">
        <p className="text-sm font-semibold leading-tight">{teacher.name}</p>
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{teacher.designation}</p>
        <div className="mt-2 flex flex-wrap gap-1.5 pointer-events-auto">
          {teacher.mobile && (
            <a
              href={phoneHref(teacher.mobile)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-soft px-3 text-[10px] font-semibold text-emerald"
            >
              <Phone className="size-3.5" /> {teacher.mobile}
            </a>
          )}
          {teacher.email && (
            <a
              href={`mailto:${teacher.email}`}
              className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-primary-soft px-3 text-[10px] font-semibold text-primary"
            >
              <Mail className="size-3.5 shrink-0" />
              <span className="truncate">{teacher.email}</span>
            </a>
          )}
          {teacher.room && (
            <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-muted px-3 text-[10px] font-semibold text-muted-foreground">
              Room {teacher.room}
            </span>
          )}
        </div>
      </div>

      {/* The whole card opens the detail sheet, so the whole card is the
          target rather than one small button. The overlay sits under the
          visible controls, which stay above it.

          It is not in the tab order: the card already has a visible
          "বিস্তারিত" button that opens the same sheet, and the overlay's
          focus ring would be drawn underneath the card content, where the
          keyboard user cannot see it. */}
      <button
        type="button"
        onClick={onOpen}
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 z-0 rounded-2xl"
      />
      <div className="relative z-10 flex shrink-0 flex-col items-end gap-1 self-start">
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-primary-soft px-2.5 py-2 text-[10px] font-bold text-primary"
        >
          <CalendarClock className="size-3.5" />
          {schedule ? "ক্লাস" : "বিস্তারিত"}
        </button>
        <button
          type="button"
          aria-label={`Report wrong info about ${teacher.name}`}
          onClick={() =>
            openFeedback({
              category: "wrong_routine",
              message: `Teacher ${teacher.name} — `,
              page: "teachers",
            })
          }
          className="flex size-11 items-center justify-center rounded-lg text-muted-foreground/50 hover:bg-destructive/10 hover:text-destructive"
        >
          <Flag className="size-3.5" />
        </button>
      </div>
    </li>
  );
}

/** The teacher detail shown inside the side sheet. */
function TeacherDetail({
  teacher,
  schedule,
}: {
  teacher: Teacher;
  schedule?: (TeacherSchedule & { routineName: string }) | undefined;
}) {
  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-start gap-3">
        {teacher.photo ? (
          <img
            src={teacher.photo}
            alt={teacher.name}
            className="size-20 shrink-0 rounded-xl bg-muted object-cover"
          />
        ) : (
          <span className="grid size-20 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <UserRound className="size-8" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight">{teacher.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">{teacher.designation}</p>
          {teacher.room && (
            <p className="mt-1.5 text-xs font-semibold text-primary">Room {teacher.room}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {teacher.mobile && (
          <a
            href={phoneHref(teacher.mobile)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-soft px-3 text-xs font-semibold text-emerald"
          >
            <Phone className="size-4" /> {teacher.mobile}
          </a>
        )}
        {teacher.email && (
          <a
            href={`mailto:${teacher.email}`}
            className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-xl bg-primary-soft px-3 text-xs font-semibold text-primary"
          >
            <Mail className="size-4 shrink-0" />
            <span className="truncate">{teacher.email}</span>
          </a>
        )}
      </div>

      {schedule?.now && (
        <p className="rounded-xl bg-emerald-soft px-3 py-2 text-xs font-bold text-emerald">
          Now in room {schedule.now.room} / এখন {schedule.now.room} রুমে · {schedule.now.subject}
        </p>
      )}
      {schedule?.next && !schedule.now && (
        <p className="rounded-xl bg-primary-soft px-3 py-2 text-xs font-semibold text-primary">
          Next class / পরের ক্লাস: {schedule.next.subject} · Room {schedule.next.room} ·{" "}
          {format12(schedule.next.startMinute)}
        </p>
      )}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          সাপ্তাহিক রুটিন / Weekly schedule
        </h3>
        {schedule && schedule.classes.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {schedule.classes.map((c, i) => (
              <li key={i} className="rounded-xl bg-muted/60 px-2.5 py-2 text-[11px]">
                <span className="font-semibold">{c.subject}</span>
                <span className="ml-1.5 rounded-full bg-card px-1.5 text-[9px] text-muted-foreground">
                  Sem {c.semester} · {c.acronym}
                </span>
                <span className="mt-0.5 block text-muted-foreground">
                  {DAY_NAMES[c.day] ?? c.day} · P{c.period}
                  {c.endPeriod > c.period ? `-${c.endPeriod}` : ""} · {c.time12} · Room {c.room}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            কোনো রুটিন পাওয়া যায়নি / No routine found for this teacher.
          </p>
        )}
      </div>

      <Button
        variant="outline"
        className="w-full"
        onClick={() =>
          openFeedback({
            category: "wrong_routine",
            message: `Teacher ${teacher.name} — `,
            page: "teachers",
          })
        }
      >
        <Flag className="size-4" /> ভুল তথ্য জানান / Report wrong info
      </Button>
    </div>
  );
}
