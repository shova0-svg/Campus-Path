import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bell, BellRing, Mail, Volume2 } from "lucide-react";
import { AccountShell, SettingsCard, SwitchRow } from "@/components/sohoj/AccountShell";
import { usePreferences } from "@/hooks/use-preferences";
import { LAST_PUSH_KEY, setSoundEnabled, soundEnabled } from "@/lib/notify-sound";
import { safeGet } from "@/lib/storage";

export const Route = createFileRoute("/settings/notifications")({
  head: () => ({ meta: [{ title: "Notifications — Campus Path" }] }),
  component: NotificationSettingsPage,
});

function NotificationSettingsPage() {
  const { t, settings, updateSettings } = usePreferences();
  const [soundOn, setSoundOn] = useState(soundEnabled);
  const [lastPush, setLastPush] = useState("");

  useEffect(() => {
    setSoundOn(settings.notificationSound);
  }, [settings.notificationSound]);

  useEffect(() => {
    try {
      const raw = safeGet(LAST_PUSH_KEY);
      if (raw) setLastPush(new Date(raw).toLocaleString());
    } catch {
      /* ignore */
    }
  }, []);

  async function toggleSound(value: boolean) {
    setSoundOn(value);
    setSoundEnabled(value);
    await updateSettings({ notificationSound: value }).catch(() => {});
  }

  async function togglePush(value: boolean) {
    await updateSettings({ pushReminders: value }).catch(() => {});
  }

  async function toggleMarketing(value: boolean) {
    await updateSettings({ marketingEmails: value }).catch(() => {});
  }

  return (
    <AccountShell title={t("notificationsTitle")} subtitle={t("notificationsIntro")}>
      <SettingsCard>
        <SwitchRow
          icon={<Bell className="size-4" />}
          label={t("pushReminders")}
          hint={t("pushRemindersHint")}
          checked={settings.pushReminders}
          onCheckedChange={(value) => void togglePush(value)}
        />
        <div className="border-t border-border pt-4">
          <SwitchRow
            icon={<Volume2 className="size-4" />}
            label={t("notificationSound")}
            hint={t("notificationSoundHint")}
            checked={soundOn}
            onCheckedChange={(value) => void toggleSound(value)}
          />
        </div>
        <div className="border-t border-border pt-4">
          <SwitchRow
            icon={<Mail className="size-4" />}
            label={t("marketingEmails")}
            hint={t("marketingEmailsHint")}
            checked={settings.marketingEmails}
            onCheckedChange={(value) => void toggleMarketing(value)}
          />
        </div>
      </SettingsCard>

      <p className="px-1 text-[11px] text-muted-foreground">{t("soundNote")}</p>

      {lastPush ? (
        <SettingsCard>
          <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <BellRing className="size-3.5" /> {t("lastPush")}: {lastPush}
          </p>
        </SettingsCard>
      ) : null}
    </AccountShell>
  );
}
