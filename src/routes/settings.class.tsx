import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AccountShell, SettingsCard, SwitchRow } from "@/components/sohoj/AccountShell";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { INSTITUTES } from "@/lib/campus-data";
import { DEPARTMENT_OPTIONS, departmentEnglish } from "@/lib/teachers";
import { parseShift, parseStudent, STUDENT_KEY } from "@/lib/student";
import { saveStudentProfile } from "@/lib/repo/student";
import { safeGet, safeSet } from "@/lib/storage";
import { toast } from "sonner";

export const Route = createFileRoute("/settings/class")({
  head: () => ({ meta: [{ title: "Class info — Campus Path" }] }),
  component: ClassSettingsPage,
});

function ClassSettingsPage() {
  const { user } = useAuth();
  const { t } = usePreferences();

  const [instituteId, setInstituteId] = useState(INSTITUTES[0]?.id ?? "rpi");
  const [department, setDepartment] = useState(DEPARTMENT_OPTIONS[1]?.english ?? "");
  const [semester, setSemester] = useState("1");
  const [shift, setShift] = useState("1");
  const [reminders, setReminders] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const cached = parseStudent(safeGet(STUDENT_KEY));
    if (!cached) return;
    setInstituteId(cached.instituteId);
    setDepartment(departmentEnglish(cached.department));
    setSemester(String(cached.semester));
    setShift(String(parseShift(cached.shift)));
  }, []);

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    try {
      const email = user.email ?? "";
      const cached = parseStudent(safeGet(STUDENT_KEY));
      const next = {
        email,
        name: cached?.name ?? "",
        instituteId,
        department,
        semester: Number(semester) || 1,
        shift,
      };
      safeSet(STUDENT_KEY, JSON.stringify(next));
      await saveStudentProfile(user.id, next, reminders);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      toast.success(t("classSaved"));
    } catch {
      toast.error("Could not save class info");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AccountShell title={t("classInfoTitle")} subtitle={t("classInfoIntro")}>
      <SettingsCard>
        <div className="space-y-1.5">
          <label htmlFor="class-institute" className="text-xs font-semibold">
            {t("polytechnic")}
          </label>
          <Select value={instituteId} onValueChange={setInstituteId}>
            <SelectTrigger id="class-institute" className="h-11 rounded-xl">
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

        <div className="space-y-1.5">
          <label htmlFor="class-department" className="text-xs font-semibold">
            {t("department")}
          </label>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger id="class-department" className="h-11 rounded-xl">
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

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="class-semester" className="text-xs font-semibold">
              {t("semester")}
            </label>
            <Select value={semester} onValueChange={setSemester}>
              <SelectTrigger id="class-semester" className="h-11 rounded-xl">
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
          <div className="space-y-1.5">
            <label htmlFor="class-shift" className="text-xs font-semibold">
              {t("shift")}
            </label>
            <Select value={shift} onValueChange={setShift}>
              <SelectTrigger id="class-shift" className="h-11 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">{t("firstShift")}</SelectItem>
                <SelectItem value="2">{t("secondShift")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard>
        <SwitchRow
          icon={<Bell className="size-4" />}
          label={t("reminderEnabled")}
          hint={t("reminderEnabledHint")}
          checked={reminders}
          onCheckedChange={setReminders}
        />
      </SettingsCard>

      <Button
        variant="emerald"
        className="w-full gap-2"
        onClick={() => void handleSave()}
        disabled={saving}
      >
        {saved ? <Check className="size-4" /> : null}
        {saving ? t("saving") : saved ? t("saved") : t("save")}
      </Button>
    </AccountShell>
  );
}
