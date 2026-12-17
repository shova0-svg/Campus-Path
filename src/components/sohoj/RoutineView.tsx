import { safeGet } from "@/lib/storage";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Clock3,
  DoorOpen,
  GraduationCap,
  Mail,
  Phone,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { RoutineWeekGrid } from "@/components/shell/RoutineWeekGrid";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  blocksForDay,
  DAYS,
  dhakaNow,
  PERIOD_TIMES,
  PERIODS,
  resolveBlock,
  type Block,
  type Day,
  type Period,
  type Routine,
  type Shift,
  type Subject,
} from "@/lib/routine";
import {
  NO_ROUTINE_MESSAGE,
  readRoutineView,
  routineForSelection,
  SELECTABLE_SEMESTERS,
  SELECTABLE_SHIFTS,
  ROUTINE_VIEW_KEY,
  writeRoutineView,
  type RoutineViewSelection,
} from "@/lib/routine-view";
import { defaultRoutineDay, resolveRoutineDay, type Day as RoutineDay } from "@/lib/routine-day";
import { resolveTeacher } from "@/lib/routine-teachers";
import { phoneHref, TEACHERS, type Teacher } from "@/lib/teachers";
import { INSTITUTES } from "@/lib/campus-data";
import { cn } from "@/lib/utils";
import {
  countdownText,
  endsAtLabel,
  remainingLabel,
  routineCountdown,
  type CountdownState,
} from "@/lib/routine-countdown";
import { useNow } from "@/hooks/use-now";

interface Props {
  profileSemester?: number | null;
  profileShift?: number;
  /** Test hook: start on a given selection without touching storage. */
  initialSemester?: number;
  initialShift?: number;
  instituteId?: string;
  isSuper?: boolean;
  teachers?: Teacher[];
  onSelectRoom?: (room: string) => void;
  /**
   * The day to show, from the URL (`?day=Sun`). The screen is controlled: the
   * caller owns the selection so it can live in the URL.
   */
  selectedDay?: RoutineDay;
  /** Called when the student picks another day. */
  onSelectDay?: (day: RoutineDay) => void;
}

const DAY_LABEL: Record<Day, string> = {
  Sun: "Sunday / রবি",
  Mon: "Monday / সোম",
  Tue: "Tuesday / মঙ্গল",
  Wed: "Wednesday / বুধ",
  Thu: "Thursday / বৃহস্পতি",
};

function ordinal(n: number): string {
  const suffix = n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th";
  return `${n}${suffix}`;
}

function blockAt(routine: Routine, day: Day, period: Period): Block | undefined {
  return routine.blocks.find(
    (b) => b.day === day && b.startPeriod <= period && period <= b.endPeriod,
  );
}

function cellValue(value: number | null): string {
  return value == null ? "-" : String(value);
}

function SubjectTable({ subjects }: { subjects: Subject[] }) {
  const heads = [
    "S.N",
    "Code",
    "Subject",
    "Teacher",
    "Acronym",
    "T",
    "P",
    "C",
    "Theory cont.",
    "Theory final",
    "Practical cont.",
    "Practical final",
    "Total",
  ];
  return (
    <div className="overflow-x-auto px-4 pb-4">
      <table className="w-full min-w-[900px] border-collapse text-left text-[11px]">
        <thead>
          <tr className="bg-muted/60 text-muted-foreground">
            {heads.map((h) => (
              <th
                key={h}
                className="whitespace-nowrap border-b border-r border-border px-2 py-2 font-semibold"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {subjects.map((s, i) => (
            <tr key={s.code} className="border-b border-border/60">
              {[
                String(i + 1),
                s.code,
                s.name,
                s.teacher,
                s.acronym,
                cellValue(s.T),
                cellValue(s.P),
                cellValue(s.C),
                cellValue(s.theoryContinuous),
                cellValue(s.theoryFinal),
                cellValue(s.practicalContinuous),
                cellValue(s.practicalFinal),
                String(s.total),
              ].map((value, j) => (
                <td
                  key={j}
                  className={cn("whitespace-nowrap px-2 py-2", j === 2 ? "font-semibold" : "")}
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function nowMinutes(now: Date): number {
  return dhakaNow(now).minute;
}

/** The actual routine screen — dropdown selects which routine is passed in. */
function RoutineBody({
  routine,
  teachers,
  onSelectRoom,
  selectedDay,
  onSelectDay,
}: {
  routine: Routine;
  teachers: Teacher[];
  onSelectRoom?: (room: string) => void;
  /** The day to show. `null` means the screen picks it itself. */
  selectedDay?: RoutineDay;
  /** Called when the student picks another day. */
  onSelectDay?: (day: RoutineDay) => void;
}) {
  // The day the screen shows. When the caller owns the selection (the URL
  // does), `selectedDay` wins; otherwise the screen keeps it locally.
  const [localDay, setLocalDay] = useState<RoutineDay>(() => defaultRoutineDay());
  const isControlled = selectedDay !== undefined;
  const activeDay = isControlled ? selectedDay : localDay;
  const [weekOpen, setWeekOpen] = useState(false);
  const [subjectsOpen, setSubjectsOpen] = useState(false);
  const [teacherInfo, setTeacherInfo] = useState<Teacher | null>(null);

  // One shared clock for the whole screen. It re-reads Date.now() on every
  // tick, so it never drifts after the tab was hidden, and it wakes up exactly
  // at the next Dhaka midnight.
  //
  // A one-second tick keeps the countdown live; the shared clock always
  // re-reads Date.now(), so it never drifts after the tab was hidden.
  const tick = useNow(1000);

  // The day can change while the screen is open (Dhaka midnight).
  //
  // The effect watches the Dhaka DAY, not the clock tick. A one-second tick
  // used to reset the selection back to today on every second, which is what
  // made tapping another day snap straight back. Comparing the day key means
  // only a real calendar rollover moves the selection.
  const todayKey = dhakaNow(tick).day ?? "Sun";
  useEffect(() => {
    if (isControlled) return;
    setLocalDay(todayKey);
  }, [todayKey, isControlled]);

  // When the caller owns the selection, a new day in the URL is the new
  // selection. This is a plain derived value, so it needs no effect.
  const setActiveDay = (day: RoutineDay) => {
    if (onSelectDay) onSelectDay(day);
    if (!isControlled) setLocalDay(day);
  };

  const now = tick;
  const isTodayTab = activeDay === dhakaNow(tick).day;
  const countdown = useMemo(
    () => (isTodayTab ? routineCountdown(routine, tick) : null),
    [isTodayTab, routine, tick],
  );

  const isWeekend = dhakaNow(now).day === null;
  const today = dhakaNow(now).day;
  const todayBlocks = activeDay === today ? blocksForDay(routine, activeDay) : [];
  const currentBlock = todayBlocks.find(
    (b) => nowMinutes(now) >= b.startMinute && nowMinutes(now) <= b.endMinute,
  );
  const nextBlock = todayBlocks.find(
    (b) => b.startMinute >= (currentBlock?.endMinute ?? nowMinutes(now)),
  );
  const classStart = new Date(`${routine.classStart}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <>
      <section className="animate-rise overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="bg-hero px-5 py-5 text-primary-foreground">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald">
            <CalendarDays className="size-3.5" /> Class routine / ক্লাস রুটিন
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold leading-tight">
            Computer Science &amp; Technology
          </h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-primary-foreground/80">
            <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
              {ordinal(routine.semester)} Semester ({routine.shift === 1 ? "1st" : "2nd"} Shift /{" "}
              {routine.shift === 1 ? "১ম" : "২য়"})
            </span>
            <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
              Class Start: {classStart}
            </span>
            <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
              Class Load: {routine.classLoad}
            </span>
            <span className="rounded-full bg-emerald/20 px-2.5 py-1 font-semibold text-emerald">
              Today: {today ?? (isWeekend ? "Weekend" : "—")}
            </span>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-border px-4 py-3 [scrollbar-width:none]">
          {DAYS.map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setActiveDay(day)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
                day === activeDay
                  ? "bg-primary text-primary-foreground shadow-[var(--shadow-card)]"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {day}
            </button>
          ))}
        </div>

        {isWeekend && (
          <p className="font-bangla border-b border-border bg-muted/50 px-4 py-2 text-center text-xs text-muted-foreground">
            আজ ক্লাস নেই / No classes today — showing Sunday
          </p>
        )}

        {countdown && <RoutineStatusStrip countdown={countdown} />}

        {/* The day list is the phone layout. On a laptop and wider the week
          grid below replaces it, because one column of seven periods leaves
          most of a wide screen empty. */}
        <div className="space-y-2 p-4 lg:hidden">
          {PERIODS.map((period) => {
            const block = blockAt(routine, activeDay, period);
            if (!block) {
              return (
                <div
                  key={`free-${period}`}
                  className="flex items-center gap-3 rounded-2xl border border-dashed border-border bg-muted/30 px-3.5 py-2.5"
                >
                  <span className="w-14 shrink-0 text-center text-xs font-semibold text-muted-foreground">
                    P{period}
                  </span>
                  <span className="font-bangla text-xs text-muted-foreground">
                    Free / কোনো ক্লাস নেই · {PERIOD_TIMES[routine.shift][period]}
                  </span>
                </div>
              );
            }
            if (block.startPeriod !== period) return null;

            const resolved = resolveBlock(routine, block);
            const matched = resolveTeacher(
              resolved.subject.teacher,
              resolved.subject.teacherPhone ?? "",
              teachers,
            );
            const isNow = currentBlock?.block === block;
            const isNext = nextBlock?.block === block;
            return (
              <div
                key={`${block.day}-${block.startPeriod}`}
                className={cn(
                  "animate-rise rounded-2xl border p-3 shadow-[var(--shadow-card)]",
                  isNow ? "border-emerald bg-emerald-soft/40" : "border-border bg-card",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-primary">
                    <Clock3 className="size-3.5" />
                    {block.startPeriod === block.endPeriod
                      ? `Period ${block.startPeriod}`
                      : `Period ${block.startPeriod}-${block.endPeriod}`}
                    <span className="font-normal text-muted-foreground">| {resolved.time12}</span>
                  </div>
                  {isNow && (
                    <span className="rounded-full bg-emerald px-2 py-0.5 text-[10px] font-bold text-emerald-foreground">
                      Now
                    </span>
                  )}
                  {isNext && !isNow && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                      Next
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-start gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-[10px] font-bold text-primary-foreground">
                    {resolved.subject.acronym}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{resolved.subject.name}</p>
                    {matched ? (
                      <button
                        type="button"
                        onClick={() => setTeacherInfo(matched)}
                        className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground underline-offset-2 hover:underline"
                      >
                        <UserRound className="size-3 shrink-0" /> {resolved.subject.teacher}
                      </button>
                    ) : (
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <UserRound className="size-3 shrink-0" /> {resolved.subject.teacher}
                        {resolved.subject.teacherPhone && (
                          <a
                            href={`tel:${resolved.subject.teacherPhone.replace(/^0/, "+880")}`}
                            className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary"
                          >
                            <Phone className="size-3" /> from routine / রুটিন থেকে
                          </a>
                        )}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {resolved.subject.code}
                      </span>
                      {block.room && (
                        <button
                          type="button"
                          onClick={() => onSelectRoom?.(block.room)}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-soft px-2 py-0.5 text-[10px] font-bold text-emerald"
                        >
                          <DoorOpen className="size-3" /> {block.room}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {countdown && isNow && countdown.current?.block === block && (
                  <CountdownRow countdown={countdown} />
                )}
                {countdown && isNext && !isNow && countdown.next?.block === block && (
                  <p className="mt-2 text-[11px] font-semibold text-primary">
                    {countdownText(countdown.startsInMs, "starts")}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* The phone's collapsible week table. The desktop week grid renders
          outside this card, below it. */}
        <details className="group border-t border-border lg:hidden" open={weekOpen}>
          <summary
            className="flex cursor-pointer items-center justify-between px-4 py-3 text-xs font-semibold text-primary"
            onClick={(e) => {
              e.preventDefault();
              setWeekOpen((v) => !v);
            }}
          >
            Full week / পুরো সপ্তাহ
            <ChevronDown className={cn("size-4 transition-transform", weekOpen && "rotate-180")} />
          </summary>
          <div className="overflow-x-auto px-4 pb-3">
            <table className="w-full min-w-[600px] border-collapse text-center text-[11px]">
              <thead>
                <tr className="bg-muted/60 text-muted-foreground">
                  <th className="sticky left-0 z-10 w-12 border-b border-r border-border bg-muted/60 px-1 py-2 font-semibold">
                    Day
                  </th>
                  {PERIODS.map((p) => (
                    <th
                      key={p}
                      className="border-b border-r border-border px-1 py-1.5 font-semibold"
                    >
                      {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day) => (
                  <tr key={day}>
                    <th className="sticky left-0 z-10 border-b border-r border-border bg-card px-1 py-1.5 text-left text-[10px] font-semibold">
                      {day}
                    </th>
                    {PERIODS.map((p) => {
                      const block = blockAt(routine, day, p);
                      if (!block)
                        return (
                          <td
                            key={p}
                            className="border-b border-r border-border py-1.5 text-muted-foreground/40"
                          >
                            X
                          </td>
                        );
                      if (block.startPeriod !== p)
                        return (
                          <td
                            key={p}
                            className="border-b border-r border-border bg-primary-soft/40"
                          />
                        );
                      const s = resolveBlock(routine, block).subject;
                      return (
                        <td
                          key={p}
                          colSpan={block.endPeriod - block.startPeriod + 1}
                          className="border-b border-r border-border p-1 align-top"
                        >
                          <div className="rounded-lg bg-primary-soft px-1 py-1 text-left">
                            <span className="block truncate font-bold text-primary">
                              {s.acronym}
                            </span>
                            <span className="block truncate font-mono text-[9px] text-muted-foreground">
                              {s.code}
                            </span>
                            <span className="mt-0.5 flex items-center gap-0.5 truncate text-[9px] font-semibold text-emerald">
                              <DoorOpen className="size-2.5 shrink-0" /> {block.room}
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <details className="group border-t border-border" open={subjectsOpen}>
          <summary
            className="flex cursor-pointer items-center justify-between px-4 py-3 text-xs font-semibold text-primary"
            onClick={(e) => {
              e.preventDefault();
              setSubjectsOpen((v) => !v);
            }}
          >
            <span className="flex items-center gap-1.5">
              <GraduationCap className="size-3.5" /> Subjects ({routine.subjects.length})
            </span>
            <ChevronDown
              className={cn("size-4 transition-transform", subjectsOpen && "rotate-180")}
            />
          </summary>
          <SubjectTable subjects={routine.subjects} />
        </details>

        <div className="flex items-center gap-1.5 border-t border-border bg-muted/30 px-4 py-2.5 text-[10px] text-muted-foreground">
          <Clock3 className="size-3" /> Period times 1st shift · Asia/Dhaka (UTC+6) · tap a room or
          teacher for details
        </div>

        <Dialog open={teacherInfo !== null} onOpenChange={(o) => !o && setTeacherInfo(null)}>
          <DialogContent className="max-w-sm rounded-3xl">
            <DialogHeader className="text-left">
              <DialogTitle>{teacherInfo?.name}</DialogTitle>
              <DialogDescription className="font-bangla">
                {teacherInfo?.designation || "Teacher"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 text-xs">
              {teacherInfo?.mobile && (
                <a
                  href={phoneHref(teacherInfo.mobile)}
                  className="flex items-center gap-2 rounded-xl bg-emerald-soft px-3 py-2 font-semibold text-emerald"
                >
                  <Phone className="size-3.5" /> {teacherInfo.mobile}
                </a>
              )}
              {teacherInfo?.email && (
                <a
                  href={`mailto:${teacherInfo.email}`}
                  className="flex items-center gap-2 rounded-xl bg-primary-soft px-3 py-2 font-semibold text-primary"
                >
                  <Mail className="size-3.5" /> {teacherInfo.email}
                </a>
              )}
              {teacherInfo?.room && (
                <p className="text-muted-foreground">Room {teacherInfo.room}</p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </section>

      {/* The desktop week grid (DESIGN.md §11.2). The day list above stays for
          phones, where seven columns would be unreadable. */}
      <div className="hidden lg:block">
        <RoutineWeekGrid
          routine={routine}
          nowMinute={nowMinutes(now)}
          today={dhakaNow(now).day}
          onSelectBlock={(block) => {
            const resolved = resolveBlock(routine, block);
            setActiveDay(block.day);
            setTeacherInfo(
              resolveTeacher(
                resolved.subject.teacher,
                resolved.subject.teacherPhone ?? "",
                teachers,
              ) ?? null,
            );
          }}
        />
      </div>
    </>
  );
}

/** Dropdown + selected routine. Never mutates the student profile. */
export function RoutineView({
  profileSemester = null,
  profileShift = 1,
  initialSemester,
  initialShift,
  instituteId = "rpi",
  isSuper = false,
  teachers = TEACHERS,
  onSelectRoom,
  selectedDay,
  onSelectDay,
}: Props) {
  const [selection, setSelection] = useState<RoutineViewSelection>(() => {
    if (initialSemester !== undefined) {
      return {
        institute: instituteId,
        department: "cst",
        semester: initialSemester,
        shift: (initialShift ?? profileShift) as Shift,
      };
    }
    return readRoutineView(
      typeof window === "undefined" ? null : safeGet(ROUTINE_VIEW_KEY),
      profileSemester,
      profileShift as Shift,
    );
  });

  const update = (patch: Partial<RoutineViewSelection>) => {
    const next = { ...selection, ...patch };
    setSelection(next);
    writeRoutineView(next);
  };

  const routine = routineForSelection(selection);
  const instituteName =
    INSTITUTES.find((i) => i.id === instituteId)?.name ?? "Rajshahi Govt. Polytechnic Institute";

  return (
    <div className="space-y-3">
      <section className="animate-rise rounded-3xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
        <p className="text-xs font-semibold">Routine dekhun / রুটিন দেখুন</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Select value={instituteId} disabled={!isSuper}>
            <SelectTrigger
              className="h-10 rounded-xl [&>span]:truncate"
              aria-label="Routine polytechnic"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={instituteId}>{instituteName}</SelectItem>
            </SelectContent>
          </Select>
          <Select value="cst">
            <SelectTrigger
              className="h-10 rounded-xl [&>span]:truncate"
              aria-label="Routine department"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cst">Computer Science &amp; Technology</SelectItem>
              {["Civil Technology", "Mechanical Technology", "Electrical Technology"].map((d) => (
                <SelectItem key={d} value={d} disabled>
                  Coming soon / শীঘ্রই আসছে
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={String(selection.semester)}
            onValueChange={(v) => update({ semester: Number(v) })}
          >
            <SelectTrigger
              className="h-10 rounded-xl [&>span]:truncate"
              aria-label="Routine semester"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SELECTABLE_SEMESTERS.map((s) => (
                <SelectItem key={s} value={String(s)} disabled={s === 2 || s === 5}>
                  {ordinal(s)} Semester
                  {s === 2 || s === 5 ? " — Coming soon / শীঘ্রই আসছে" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={String(selection.shift)}
            onValueChange={(v) => update({ shift: Number(v) as Shift })}
          >
            <SelectTrigger className="h-10 rounded-xl [&>span]:truncate" aria-label="Routine shift">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SELECTABLE_SHIFTS.map((sh) => (
                <SelectItem key={sh} value={String(sh)}>
                  {sh === 1 ? "1st shift / ১ম শিফট" : "2nd shift / ২য় শিফট"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {profileSemester && (
          <p className="mt-2 truncate text-[11px] font-medium text-muted-foreground">
            My / আমার: {ordinal(profileSemester)} Semester · {profileShift === 1 ? "1st" : "2nd"}{" "}
            shift
          </p>
        )}
        {profileSemester &&
          (selection.semester !== profileSemester || selection.shift !== profileShift) && (
            <button
              type="button"
              onClick={() =>
                update({
                  semester: profileSemester,
                  shift: profileShift as Shift,
                  institute: instituteId,
                  department: "cst",
                })
              }
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-[11px] font-semibold text-primary"
            >
              <RotateCcw className="size-3.5" /> My routine / আমার রুটিন
            </button>
          )}
      </section>

      {routine ? (
        <RoutineBody
          routine={routine}
          teachers={teachers}
          {...(onSelectRoom ? { onSelectRoom } : {})}
          {...(selectedDay ? { selectedDay } : {})}
          {...(onSelectDay ? { onSelectDay } : {})}
        />
      ) : (
        <p className="rounded-3xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground font-bangla">
          {NO_ROUTINE_MESSAGE}
        </p>
      )}
    </div>
  );
}

/**
 * The live countdown on the running class card: the remaining time, a thin
 * progress bar and the end time.
 */
function CountdownRow({ countdown }: { countdown: CountdownState }) {
  const { primary } = remainingLabel(countdown.endsInMs);
  const urgent = countdown.endsInMs < 5 * 60_000;
  const veryUrgent = countdown.endsInMs < 60_000;
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p
          className={cn(
            "text-[11px] font-bold",
            veryUrgent ? "text-destructive" : urgent ? "text-amber-600" : "text-emerald",
          )}
        >
          {countdownText(countdown.endsInMs, "ends")}
        </p>
        {countdown.current && (
          <span className="shrink-0 text-[10px] text-muted-foreground">
            {endsAtLabel(countdown.current)}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Class progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(countdown.progress * 100)}
        className="h-1 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
            urgent ? "bg-destructive" : "bg-emerald",
          )}
          style={{ width: `${Math.round(countdown.progress * 100)}%` }}
        />
      </div>
      <span className="sr-only">{primary}</span>
    </div>
  );
}

/**
 * The summary strip at the top of today's view: what is happening right now
 * and what comes next.
 */
function RoutineStatusStrip({ countdown }: { countdown: CountdownState }) {
  if (countdown.kind === "no-classes") {
    return (
      <div className="border-b border-border bg-muted/50 px-4 py-2.5 text-center">
        <p className="font-bangla text-xs font-semibold text-muted-foreground">
          আজ ক্লাস নেই / No classes today
        </p>
      </div>
    );
  }

  if (countdown.kind === "after-last") {
    return (
      <div className="border-b border-border bg-muted/50 px-4 py-2.5 text-center">
        <p className="font-bangla text-xs font-semibold text-muted-foreground">
          আজকের ক্লাস শেষ / Today's classes are over
        </p>
      </div>
    );
  }

  if (countdown.kind === "running" && countdown.current) {
    return (
      <div className="border-b border-border bg-emerald-soft/40 px-4 py-2.5">
        <p className="text-xs font-semibold text-emerald">
          {countdown.current.subject.name} · {countdown.current.block.room}
        </p>
        <p className="mt-0.5 text-[11px] font-bold text-emerald">
          {countdownText(countdown.endsInMs, "ends")}
        </p>
      </div>
    );
  }

  if (countdown.next) {
    const beforeFirst = countdown.kind === "before-first";
    return (
      <div className="border-b border-border bg-muted/50 px-4 py-2.5">
        <p className="font-bangla text-xs font-semibold text-muted-foreground">
          {beforeFirst
            ? "এখন কোনো ক্লাস নেই / No class right now"
            : "এখন কোনো ক্লাস নেই / Free period right now"}
        </p>
        <p className="mt-0.5 text-[11px] font-semibold text-primary">
          {beforeFirst ? "প্রথম ক্লাস শুরু হতে" : "পরের ক্লাস"} {countdown.next.subject.name} (
          {countdown.next.block.room}) — {countdownText(countdown.startsInMs, "starts")}
        </p>
      </div>
    );
  }

  return null;
}
