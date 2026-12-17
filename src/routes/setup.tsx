import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpen, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageFrame } from "@/components/shell/PageFrame";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { INSTITUTES } from "@/lib/campus-data";
import { DEPARTMENT_OPTIONS, departmentEnglish } from "@/lib/teachers";
import { parseShift, parseStudent, STUDENT_KEY, type StudentProfile } from "@/lib/student";
import { loadStudentProfile, saveStudentProfile } from "@/lib/repo/student";
import { safeGet, safeSet } from "@/lib/storage";
import { logError, logInfo } from "@/lib/app-log";

export const Route = createFileRoute("/setup")({
  head: () => ({
    meta: [
      { title: "Set up your class — Campus Path" },
      {
        name: "description",
        content: "Tell Campus Path which polytechnic, department and semester you are in.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SetupPage,
});

/**
 * The class-setup screen for a newly signed-in user.
 *
 * A new account starts with no class details. Until it has some, the routine
 * and the journey cannot be computed, so the app asks for them once, here,
 * and saves them before letting the user into the dashboard.
 *
 * This is deliberately its own route rather than a mode of the account page:
 * a new Google user is sent straight here, and the dashboard must not open
 * on a half-finished account.
 */
function SetupPage() {
  const navigate = useNavigate();
  const { user, displayName, loading: authLoading } = useAuth();
  const { t } = usePreferences();

  const [name, setName] = useState("");
  const [instituteId, setInstituteId] = useState("");
  const [department, setDepartment] = useState("");
  const [semester, setSemester] = useState("1");
  const [shift, setShift] = useState("1");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);

  // Load whatever is already known: the local cache first, then the server.
  useEffect(() => {
    let active = true;
    const cached = parseStudent(safeGet(STUDENT_KEY));
    if (cached) {
      setName(cached.name);
      setInstituteId(cached.instituteId);
      setDepartment(departmentEnglish(cached.department));
      setSemester(String(cached.semester));
      setShift(String(parseShift(cached.shift)));
    }
    if (!user?.id) {
      setChecking(false);
      return;
    }
    void loadStudentProfile(user.id).then((remote) => {
      if (!active || !remote) return;
      // The name lives in the account profile, not the class profile, so it
      // comes from the auth context below. `student_profiles` has no name
      // column, so the class row can only say which class the student is in.
      setInstituteId((prev) => prev || remote.instituteId);
      setDepartment((prev) => prev || departmentEnglish(remote.department));
      setSemester((prev) => (prev === "1" ? String(remote.semester) : prev));
      setShift((prev) => (prev === "1" ? String(parseShift(remote.shift)) : prev));
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // The Google profile carries the name, so the form starts filled in for a
  // new Google user instead of asking them to type what they just typed.
  useEffect(() => {
    if (!displayName) return;
    setName((prev) => prev || displayName);
  }, [displayName]);

  // The institute list is static, so it is safe to default once it is known.
  useEffect(() => {
    if (!instituteId) setInstituteId(INSTITUTES[0]?.id ?? "rpi");
  }, [instituteId]);

  // A signed-out visitor has nothing to set up.
  useEffect(() => {
    if (authLoading) return;
    if (!user) void navigate({ to: "/auth", replace: true });
  }, [authLoading, user, navigate]);

  // An account that already has a full profile does not need this screen.
  // The check waits for the server copy, so a returning user is not asked
  // again, and a new user is always asked.
  //
  // The name comes from the account profile, not from the class profile:
  // `student_profiles` has no name column, so the class row can only say
  // which class the student is in.
  //
  // The check runs once the user and the display name are both known. The
  // display name is read from `profiles` after the session is applied, so it
  // can arrive a moment after the user does; waiting for it avoids sending a
  // returning user back to setup on a race.
  const checkedUser = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    if (!displayName) return;
    if (checkedUser.current === user.id) return;
    checkedUser.current = user.id;
    void loadStudentProfile(user.id).then((remote) => {
      setChecking(false);
      if (remote && remote.department) {
        void navigate({ to: "/", replace: true });
      }
    });
  }, [user?.id, navigate, displayName]);

  async function handleSave() {
    if (!user) return;
    if (!name.trim()) {
      toast.error(t("displayName"));
      return;
    }
    if (!department) {
      toast.error(t("department"));
      return;
    }
    setSaving(true);
    try {
      const profile: StudentProfile = {
        email: user.email ?? "",
        name: name.trim(),
        instituteId,
        department,
        semester: Number(semester) || 1,
        shift,
      };
      safeSet(STUDENT_KEY, JSON.stringify(profile));
      await saveStudentProfile(user.id, profile, false);
      logInfo("class profile saved", { instituteId, department, semester, shift });
      void navigate({ to: "/", replace: true });
    } catch (error) {
      logError("could not save class profile", error);
      toast.error("Could not save your class details. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const ready = Boolean(instituteId && department);

  return (
    <PageFrame>
      <div className="mx-auto w-full max-w-md">
        <section className="animate-rise space-y-5 rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
              <BookOpen className="size-6" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold">{t("classProfile")}</h1>
              <p className="truncate text-[11px] text-muted-foreground">
                {user?.email ?? t("signInFirst")}
                {displayName ? ` · ${displayName}` : ""}
              </p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">{t("classProfileIntro")}</p>

          <div className="space-y-1.5">
            <Label htmlFor="setup-name">{t("displayName")}</Label>
            <Input
              id="setup-name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("displayName")}
              className="h-12 min-h-12 rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="setup-institute">{t("polytechnic")}</Label>
            <Select value={instituteId} onValueChange={setInstituteId}>
              <SelectTrigger id="setup-institute" className="h-12 min-h-12 rounded-xl">
                <SelectValue placeholder={t("polytechnic")} />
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
            <Label htmlFor="setup-department">{t("department")}</Label>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger id="setup-department" className="h-12 min-h-12 rounded-xl">
                <SelectValue placeholder={t("department")} />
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
              <Label htmlFor="setup-semester">{t("semester")}</Label>
              <Select value={semester} onValueChange={setSemester}>
                <SelectTrigger id="setup-semester" className="h-12 min-h-12 rounded-xl">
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
              <Label htmlFor="setup-shift">{t("shift")}</Label>
              <Select value={shift} onValueChange={setShift}>
                <SelectTrigger id="setup-shift" className="h-12 min-h-12 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">{t("firstShift")}</SelectItem>
                  <SelectItem value="2">{t("secondShift")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button
            variant="emerald"
            className="h-12 min-h-12 w-full rounded-full"
            onClick={() => void handleSave()}
            disabled={saving || !ready}
          >
            {saving ? <Loader2 className="animate-spin" /> : <CheckCircle2 className="size-4" />}
            {t("saveProfile")}
          </Button>
        </section>
      </div>
    </PageFrame>
  );
}
