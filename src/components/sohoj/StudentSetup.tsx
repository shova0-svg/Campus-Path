import { safeGet } from "@/lib/storage";
import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { INSTITUTES } from "@/lib/campus-data";
import { DEPARTMENT_OPTIONS, departmentEnglish } from "@/lib/teachers";
import { parseShift, parseStudent, STUDENT_KEY, type StudentProfile } from "@/lib/student";

interface Props {
  onLogin: (profile: StudentProfile) => void;
  onEnablePush?: () => void | Promise<void>;
}

export function StudentSetup({ onLogin, onEnablePush }: Props) {
  const { user, displayName } = useAuth();
  const { t } = usePreferences();
  const [name, setName] = useState(displayName ?? "");
  const [instituteId, setInstituteId] = useState(INSTITUTES[0]?.id ?? "rpi");
  const [department, setDepartment] = useState(DEPARTMENT_OPTIONS[1]?.english ?? "");
  const [semester, setSemester] = useState("1");
  const [shift, setShift] = useState("1");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const existing = parseStudent(safeGet(STUDENT_KEY));
    if (existing) {
      setName(existing.name);
      setInstituteId(existing.instituteId);
      setDepartment(departmentEnglish(existing.department));
      setSemester(String(existing.semester));
      setShift(String(parseShift(existing.shift)));
      setSaved(true);
    }
  }, []);

  function save() {
    onLogin({
      email: user?.email ?? "",
      name: name.trim() || displayName || "",
      instituteId,
      department,
      semester: Number(semester) || 1,
      shift,
    });
    setSaved(true);
  }

  return (
    <section className="animate-rise space-y-4 rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
          <BookOpen className="size-6" />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold">{t("classProfile")}</h1>
          <p className="truncate text-[11px] text-muted-foreground">
            {user?.email ?? t("signInFirst")} · {displayName ?? ""}
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("classProfileIntro")}</p>

      <div>
        <label className="text-[11px] font-semibold text-muted-foreground">
          {t("displayName")}
        </label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("displayName")}
          className="mt-1 h-10 rounded-xl"
        />
      </div>
      <div>
        <label className="text-[11px] font-semibold text-muted-foreground">
          {t("polytechnic")}
        </label>
        <Select value={instituteId} onValueChange={setInstituteId}>
          <SelectTrigger className="mt-1 h-10 rounded-xl" aria-label="Student institute">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {INSTITUTES.filter((i) => i.type === "government").map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-[11px] font-semibold text-muted-foreground">{t("department")}</label>
        <Select value={department} onValueChange={setDepartment}>
          <SelectTrigger className="mt-1 h-10 rounded-xl" aria-label="Student department">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEPARTMENT_OPTIONS.map((d) => (
              <SelectItem key={d.key} value={d.english}>
                {d.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] font-semibold text-muted-foreground">{t("semester")}</label>
          <Select value={semester} onValueChange={setSemester}>
            <SelectTrigger className="mt-1 h-10 rounded-xl" aria-label="Student semester">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 4, 5, 6].map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-[11px] font-semibold text-muted-foreground">{t("shift")}</label>
          <Select value={shift} onValueChange={setShift}>
            <SelectTrigger className="mt-1 h-10 rounded-xl" aria-label="Student shift">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                { value: "1", label: t("firstShift") },
                { value: "2", label: t("secondShift") },
              ].map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Button variant="emerald" className="w-full" onClick={save}>
        {saved ? <CheckCircle2 className="size-4" /> : null}
        {saved ? t("updateProfile") : t("saveProfile")}
      </Button>
    </section>
  );
}
