import { createFileRoute } from "@tanstack/react-router";
import { AccountShell } from "@/components/sohoj/AccountShell";
import { AccountCenter } from "@/components/sohoj/AccountCenter";
import { usePreferences } from "@/hooks/use-preferences";

export const Route = createFileRoute("/settings/")({
  head: () => ({ meta: [{ title: "Settings — Campus Path" }] }),
  component: SettingsPage,
});

/**
 * The Settings screen itself.
 *
 * `/settings` is the sidebar's Settings destination, and it used to render
 * nothing: the layout route had no index child, so clicking Settings opened a
 * blank page. This is the account content the Profile tab already shows — the
 * settings rows live in `AccountCenter`, which is reused here as-is.
 */
function SettingsPage() {
  const { t } = usePreferences();
  return (
    <AccountShell title={t("settings")} subtitle={t("accountCentreSubtitle")}>
      <AccountCenter page="settings" />
    </AccountShell>
  );
}
