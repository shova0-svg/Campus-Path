import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Info, ShieldCheck, Smartphone } from "lucide-react";
import { AccountMeta, AccountSection } from "@/components/sohoj/AccountSection";
import { AccountShell } from "@/components/sohoj/AccountShell";
import { usePreferences } from "@/hooks/use-preferences";
import { Logo } from "@/components/brand/Logo";

export const Route = createFileRoute("/settings/about")({
  head: () => ({ meta: [{ title: "About — Campus Path" }] }),
  component: AboutPage,
});

const APP_VERSION = "1.0.0";

function AboutPage() {
  const { t } = usePreferences();

  return (
    <AccountShell title={t("aboutTitle")}>
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
        <Logo variant="icon" size={40} />
        <div className="min-w-0">
          <p className="font-display truncate text-sm font-semibold">Campus Path</p>
          <p className="truncate text-[11px] text-muted-foreground">
            ক্যাম্পাস পাথ · {t("version")} {APP_VERSION}
          </p>
        </div>
      </div>

      <AccountSection title={t("about")}>
        <AccountMeta label={t("version")} value={APP_VERSION} />
        <AccountMeta label={t("installApp")} value={t("installHint")} />
      </AccountSection>

      <AccountSection title={t("dataAndPrivacy")}>
        <AccountMeta
          label={t("dataAndPrivacySubtitle")}
          value={<span className="text-xs text-muted-foreground">—</span>}
        />
        <a
          href="/privacy"
          className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/60"
        >
          <span className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
              <ShieldCheck className="size-4" />
            </span>
            {t("privacyPolicy")}
          </span>
          <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
        </a>
        <a
          href="/terms"
          className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/60"
        >
          <span className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
              <Info className="size-4" />
            </span>
            {t("termsOfUse")}
          </span>
          <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
        </a>
      </AccountSection>

      <p className="flex items-center justify-center gap-1.5 px-1 text-center text-[10px] text-muted-foreground">
        <Smartphone className="size-3" />
        {t("language")}: {t("appLanguage")}
      </p>
    </AccountShell>
  );
}
