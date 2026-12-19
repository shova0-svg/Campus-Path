import { useEffect, useState } from "react";
import {
  Bell,
  CalendarClock,
  Info,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AccountMeta, AccountRow, AccountSection } from "@/components/sohoj/AccountSection";
import { AccountNav } from "@/components/sohoj/AccountNav";
import { LanguageToggle } from "@/components/sohoj/LanguageToggle";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { useCrRole } from "@/hooks/use-cr-role";
import { avatarUrl } from "@/lib/avatar";
import { INSTITUTES } from "@/lib/campus-data";
import { DEPARTMENT_OPTIONS, departmentEnglish } from "@/lib/teachers";
import { openFeedback } from "@/lib/feedback";
import { parseShift, parseStudent, STUDENT_KEY, type StudentProfile } from "@/lib/student";
import { safeGet } from "@/lib/storage";

/** A short, readable label for the signed-in student. */
function initials(name: string, email: string): string {
  const source = name.trim() || email.split("@")[0] || "?";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts[1]?.[0] ?? "";
  if (first && second) return (first + second).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function instituteName(id: string): string {
  return INSTITUTES.find((i) => i.id === id)?.name ?? id;
}

export function AccountCenter({ page = "student" }: { page?: string }) {
  const { user, displayName, signOut } = useAuth();
  const { t, language } = usePreferences();
  const { isCr: isCrUser } = useCrRole();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [avatar, setAvatar] = useState<string>("");
  const [phone, setPhone] = useState<string>("");

  useEffect(() => {
    const cached = parseStudent(safeGet(STUDENT_KEY));
    setProfile(cached);
  }, []);

  // The display name and avatar live in `profiles`; load them for the header.
  // The user id, not the user object, so a re-created identity object cannot
  // re-trigger the load.
  const userId = user?.id ?? "";
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void import("@/lib/repo/account").then(({ loadAccountProfile }) =>
      loadAccountProfile(userId).then((row) => {
        if (!active) return;
        setAvatar(row.avatarPath);
        setPhone(row.phone);
      }),
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const email = user?.email ?? "";
  const name = displayName ?? profile?.name ?? "";
  const avatarSrc = avatarUrl(avatar);

  return (
    <div className="space-y-5">
      {/* Header: avatar, identity and the language switch. */}
      <header className="flex items-start gap-3">
        <Avatar className="size-16 shrink-0 border border-border">
          {avatarSrc ? <AvatarImage src={avatarSrc} alt="" /> : null}
          <AvatarFallback className="bg-primary-soft text-base font-semibold text-primary">
            {initials(name, email)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-lg font-semibold">
            {name || t("notSignedIn")}
          </h1>
          <p className="truncate text-[11px] text-muted-foreground">{email}</p>
          {isCrUser ? (
            <span className="mt-1 inline-block rounded-full bg-emerald-soft px-2 py-0.5 text-[10px] font-semibold text-emerald">
              CR
            </span>
          ) : null}
        </div>
        {/* The shell's top bar already carries a language toggle from a laptop
            up, so this one would be the second on the same screen. */}
        <LanguageToggle showLabel={false} variant="ghost" className="lg:hidden" />
      </header>

      {/* Identity facts. */}
      <AccountSection title={t("yourAccount")}>
        <AccountMeta label={t("signedInAs")} value={email || t("notSignedIn")} />
        {profile ? (
          <AccountMeta label={t("polytechnic")} value={instituteName(profile.instituteId)} />
        ) : null}
        {profile?.department ? (
          <AccountMeta
            label={t("department")}
            value={`${departmentEnglish(profile.department)} · ${t("semester")} ${profile.semester}`}
          />
        ) : null}
        {profile ? (
          <AccountMeta
            label={t("shift")}
            value={parseShift(profile.shift) === 2 ? t("secondShift") : t("firstShift")}
          />
        ) : null}
        {phone ? <AccountMeta label={t("phone")} value={phone} /> : null}
      </AccountSection>

      {/* Account actions. */}
      <AccountSection>
        {/* The phone list. */}
        <div className="lg:hidden">
          <AccountRow
            icon={<Pencil className="size-4" />}
            label={t("editProfile")}
            hint={t("displayNameHint")}
            to="/settings/profile"
          />
          <AccountRow
            icon={<CalendarClock className="size-4" />}
            label={t("classInfo")}
            hint={profile ? instituteName(profile.instituteId) : t("classNotSet")}
            to="/settings/class"
          />
          <AccountRow
            icon={<Bell className="size-4" />}
            label={t("notifications")}
            hint={t("notificationPrefsSubtitle")}
            to="/settings/notifications"
          />
          <AccountRow
            icon={<Moon className="size-4" />}
            label={t("appearance")}
            hint={t("appearanceSubtitle")}
            to="/settings/appearance"
          />
        </div>
        {/* On a laptop the same rows sit in a sidebar beside the open panel, so
            the phone list and the desktop list stay in step. The card's own
            padding would make the list a tall, mostly empty box here — the
            rows already carry their own. */}
        <div className="hidden p-2 lg:block">
          <AccountNav />
        </div>
      </AccountSection>

      {/* Support and about. */}
      <AccountSection>
        <AccountRow
          icon={<MessageSquare className="size-4" />}
          label={t("sendFeedback")}
          hint={t("sendFeedbackHint")}
          onClick={() => openFeedback({ page })}
        />
        <AccountRow
          icon={<Info className="size-4" />}
          label={t("about")}
          hint={t("aboutSubtitle")}
          to="/settings/about"
        />
      </AccountSection>

      {/* Sign out. */}
      <div className="space-y-2 pt-1">
        <Button
          variant="outline"
          className="w-full gap-2 text-destructive hover:text-destructive lg:w-auto"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4" /> {t("signOut")}
        </Button>
        <p className="text-center text-[10px] text-muted-foreground lg:text-left">
          {language === "bn" ? "অ্যাকাউন্ট সেন্টার" : "Account Center"} · Campus Path
        </p>
      </div>
    </div>
  );
}
