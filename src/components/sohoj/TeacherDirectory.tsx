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
  SearchX,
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
  /** Seeds the search field, so a global-search hit lands on a filtered list. */
  initialQuery?: string;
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
export function TeacherDirectory({ instituteName, initialQuery = "" }: Props) {
  // Start empty so SSR and the first client render match; fill from cache after mount.
  const [store, setStore] = useState<TeacherStore>({});
  const [query, setQuery] = useState(initialQuery);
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

  // The sidebar lists every department whatever the query is, so each row's
  // count has to come from the filtered results — otherwise typing shrinks
  // "All" while every department still claims its full roll.
  const matchCounts = useMemo(
    () => new Map(groups.map((group) => [group.key, group.teachers.length])),
    [groups],
  );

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
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveDepartment(null);
          }}
          placeholder="নাম, পদবি, ইমেইল বা রুম খুঁজুন…"
          aria-label="Search teachers"
          // `sm:h-11` too: the Input's own `sm:h-10` is a variant, so `cn`
          // keeps it and it would otherwise shrink the field on a laptop.
          className={cn("h-11 rounded-xl pl-10 sm:h-11", query && "pr-10")}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div>
        <p className="px-1 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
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
                // The same Bangla label the results are grouped under, so the
                // filter and the heading it selects read as one thing.
                label={g.label}
                count={matchCounts.get(g.key) ?? 0}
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
            <div className="rounded-3xl border border-dashed border-border bg-card px-6 py-12 text-center">
              <SearchX className="mx-auto size-6 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold">কোনো শিক্ষক পাওয়া যায়নি।</p>
              <p className="mt-1 text-xs text-muted-foreground">
                অন্য নাম বা বিভাগ দিয়ে আবার চেষ্টা করুন।
              </p>
              {query || activeDepartment ? (
                <Button variant="soft" size="sm" onClick={clearFilters} className="mt-4">
                  <X /> ফিল্টার মুছুন / Clear filters
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-5">
              {shown.map((group) => (
                <section key={group.key} className="space-y-2">
                  <div className="flex items-center gap-2 px-1">
                    <Building2 className="size-3.5 text-primary" aria-hidden="true" />
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {group.label}
                    </h2>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-2xs text-muted-foreground">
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

/**
 * The one live fact a card can carry: where the teacher is now, or where they
 * are next. Most teachers have no routine at all, so this is optional.
 */
function liveLine(schedule: TeacherSchedule): string | null {
  if (schedule.now) return `এখন Room ${schedule.now.room} · ${schedule.now.subject}`;
  if (schedule.next) {
    return `পরের ক্লাস · Room ${schedule.next.room} · ${format12(schedule.next.startMinute)}`;
  }
  return null;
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
  const live = schedule ? liveLine(schedule) : null;

  return (
    // Flat, not shadowed: the hero is the one element on this page that
    // carries a shadow, so a grid of 130 cards does not compete with it.
    <li className="relative flex flex-col rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-border-strong">
      <div className="flex items-start gap-3">
        {teacher.photo ? (
          <img
            src={teacher.photo}
            alt=""
            loading="lazy"
            className="size-14 shrink-0 rounded-xl bg-muted object-cover"
          />
        ) : (
          <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <UserRound className="size-6" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-snug">{teacher.name}</h3>
          <p className="mt-0.5 line-clamp-2 text-2xs leading-snug text-muted-foreground">
            {teacher.designation}
          </p>
        </div>
        {/* Reporting a wrong entry is rare, so it stays out of the card's
            action row and takes a quiet corner. It still needs to sit above
            the detail button's stretched hit area. */}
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
          className="relative z-10 -mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive lg:size-9"
        >
          <Flag className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {live ? (
        <p
          className={cn(
            "mt-3 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-2xs font-semibold",
            schedule?.now ? "bg-emerald-soft text-emerald" : "bg-primary-soft text-primary",
          )}
        >
          <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{live}</span>
        </p>
      ) : null}

      {/* Pinned to the bottom so the action row sits on the same line across
          a row of cards however long each name and designation is. */}
      <div className="mt-auto flex flex-col gap-2 pt-3">
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
          {/* `relative z-10` lifts the real links above the button's stretched
              hit area below, so a tap on a number calls and a tap anywhere
              else on the card opens the teacher. */}
          {teacher.mobile && (
            <a
              href={phoneHref(teacher.mobile)}
              className="relative z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-soft px-3 text-2xs font-semibold text-emerald transition-colors hover:bg-emerald hover:text-emerald-foreground lg:min-h-9"
            >
              <Phone className="size-3.5 shrink-0" aria-hidden="true" /> {teacher.mobile}
            </a>
          )}
          {teacher.email && (
            <a
              href={`mailto:${teacher.email}`}
              className="relative z-10 inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-primary-soft px-3 text-2xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground lg:min-h-9"
            >
              <Mail className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{teacher.email}</span>
            </a>
          )}
          {teacher.room && (
            <span className="inline-flex min-h-11 items-center rounded-full bg-muted px-3 text-2xs font-semibold text-muted-foreground lg:min-h-9">
              রুম {teacher.room}
            </span>
          )}
        </div>

        {/* The one focusable control on the card. Its `after` stretches the hit
            area over the whole card for the mouse, while the focus ring stays
            on the visible button where a keyboard user can see it — the old
            separate `aria-hidden` overlay did the opposite. */}
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primary-soft px-3 text-2xs font-bold text-primary transition-colors hover:bg-primary hover:text-primary-foreground after:absolute after:inset-0 after:rounded-2xl lg:min-h-9"
        >
          <CalendarClock className="size-3.5" aria-hidden="true" />
          {schedule ? "ক্লাস ও রুটিন দেখুন" : "বিস্তারিত দেখুন"}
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
