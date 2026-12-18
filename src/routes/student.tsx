import { safeGet, safeSet, safeRemove } from "@/lib/storage";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageFrame } from "@/components/shell/PageFrame";
import { JourneyPanel } from "@/components/shell/JourneyPanel";
import { StudentSetup } from "@/components/sohoj/StudentSetup";
import { AccountCenter } from "@/components/sohoj/AccountCenter";
import { buildingsResource } from "@/lib/resources";
import type { StoredBuilding } from "@/lib/repo/buildings";
import { loadStudentProfile, saveStudentProfile } from "@/lib/repo/student";
import { nextClassJourney, parseStudent, STUDENT_KEY, type StudentProfile } from "@/lib/student";
import {
  disableNotifications,
  enableNotifications,
  needsHomeScreenHint,
  notificationsEnabled,
  scheduleJourneyReminders,
} from "@/lib/notify";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { openFeedback } from "@/lib/feedback";
import { logEvent } from "@/lib/analytics";
import { InstallHint } from "@/components/sohoj/Onboarding";

export const Route = createFileRoute("/student")({
  head: () => ({
    meta: [
      { title: "Account — Campus Path" },
      { name: "description", content: "Your Campus Path account, class and preferences." },
    ],
  }),
  component: StudentPage,
});

function StudentPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { t } = usePreferences();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [allBuildings, setAllBuildings] = useState<StoredBuilding[]>([]);

  useEffect(() => {
    if (!authLoading && !user) {
      void navigate({ to: "/auth", replace: true });
      return;
    }
    const cached = parseStudent(safeGet(STUDENT_KEY));
    setProfile(cached);
    if (user?.id && !cached) {
      void loadStudentProfile(user.id).then((remote) => {
        if (remote) {
          const merged = { ...remote, email: user.email ?? remote.email };
          setProfile(merged);
          safeSet(STUDENT_KEY, JSON.stringify(merged));
        }
      });
    }
    buildingsResource.refresh();
  }, []);

  useEffect(() => {
    setAllBuildings(buildingsResource.get());
    return buildingsResource.subscribe(setAllBuildings);
  }, []);

  const buildings = useMemo(() => {
    const grouped: Record<string, StoredBuilding[]> = {};
    for (const b of allBuildings) (grouped[b.instituteId] ??= []).push(b);
    return grouped;
  }, [allBuildings]);

  const journey = useMemo(
    () =>
      profile ? nextClassJourney(profile, new Date(), buildings[profile.instituteId] ?? []) : null,
    [profile, buildings],
  );

  useEffect(() => {
    if (!journey) return;
    logEvent("journey_view");
    if (!notificationsEnabled()) return;
    return scheduleJourneyReminders(journey);
  }, [journey]);

  const [remindersOn, setRemindersOn] = useState(false);
  useEffect(() => setRemindersOn(notificationsEnabled()), []);
  const iosHint = needsHomeScreenHint();

  async function handleTogglePush() {
    if (remindersOn) {
      await disableNotifications();
      setRemindersOn(false);
      if (user?.id) void saveStudentProfile(user.id, profile!, false).catch(() => {});
      toast(t("off"));
      return;
    }
    const ok = await enableNotifications();
    setRemindersOn(ok);
    toast(ok ? t("on") : "Notification permission denied", {
      description: ok
        ? "Class close thakleo push jay — app band thakleo chalbe"
        : "Browser setting-e allow koro / iOS-e PWA home screen-e add koro",
    });
    if (ok && user?.id && profile) void saveStudentProfile(user.id, profile, true).catch(() => {});
    if (ok) logEvent("reminder_enabled");
  }

  function login(next: StudentProfile) {
    setProfile(next);
    safeSet(STUDENT_KEY, JSON.stringify(next));
    if (user?.id) void saveStudentProfile(user.id, next, notificationsEnabled()).catch(() => {});
  }

  return (
    <PageFrame>
      {/* One column on a phone and tablet. From a laptop up the account sits in
          a narrow rail on the left and the class journey takes the rest, so
          neither the identity rows nor the walking route stretch across the
          whole 1280px container. */}
      <div className="w-full space-y-5 lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
        {/* Account Center: identity, grouped settings links, sign out. */}
        <AccountCenter />

        {/* Today's class — the reason most people open this page. */}
        {profile ? (
          <section className="space-y-3">
            <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t("yourClass")}
            </h2>
            {journey ? (
              <>
                <JourneyPanel journey={journey} buildings={buildings[profile.instituteId] ?? []} />
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-muted-foreground lg:w-auto"
                  onClick={() =>
                    openFeedback({
                      category: "wrong_routine",
                      message: "Routine / class info is wrong — ",
                      page: "student",
                    })
                  }
                >
                  <Flag /> {t("reportWrongInfo")}
                </Button>
              </>
            ) : (
              <p className="rounded-3xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                এই সেমিস্টারের রুটিন এখনো যোগ করা হয়নি / Routine for this semester is not added yet.
              </p>
            )}

            <Button
              variant={remindersOn ? "emerald" : "outline"}
              className="w-full lg:w-auto"
              onClick={() => void handleTogglePush()}
            >
              <Bell className="size-4" />{" "}
              {remindersOn ? `${t("reminderEnabled")} — ${t("on")}` : t("reminderEnabled")}
            </Button>
            {iosHint ? (
              <p className="text-center font-bangla text-[11px] text-muted-foreground lg:text-left">
                iPhone-e push-er jonno app-ta Home Screen-e add koro (Share → Add to Home Screen)।
              </p>
            ) : null}
            <InstallHint />
          </section>
        ) : (
          /* No class info yet: ask for it first — everything else depends on it. */
          <StudentSetup onLogin={login} onEnablePush={handleTogglePush} />
        )}

        {/* Escape hatch for changing class details without leaving the page. A
            phone has no other way to reach the form; from a laptop up the
            settings list beside it already opens the same screen. */}
        {profile ? (
          <details className="rounded-2xl border border-border bg-card shadow-[var(--shadow-card)] lg:hidden">
            <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-muted-foreground">
              {t("editProfile")}
            </summary>
            <div className="border-t border-border p-4">
              <StudentSetup onLogin={login} onEnablePush={handleTogglePush} />
            </div>
          </details>
        ) : null}
      </div>
    </PageFrame>
  );
}
